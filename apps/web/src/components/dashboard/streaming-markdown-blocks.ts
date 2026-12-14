/**
 * Splits a live-streaming Markdown reply into finalized top-level blocks and
 * the single active trailing block currently growing at the caret.
 *
 * Completed blocks are immutable while more words append at the end, so the
 * renderer can parse each settled block once and reuse its React elements across
 * animation frames (`O(1)` per frame instead of `O(N)` full-document re-parses).
 */

export interface StreamingMarkdownSplit {
  /** Finalized top-level Markdown blocks preceding the active trailing block. */
  readonly stableBlocks: readonly string[];
  /**
   * UTF-16 start offset of each `stableBlocks[i]` inside the full source body.
   * Mention / cursor mapping must add this base when a chunk is parsed alone
   * (AST offsets are chunk-local, while `sourceBody` stays the full message).
   */
  readonly stableBlockStarts: readonly number[];
  /** The trailing Markdown block currently being written. */
  readonly activeTail: string;
  /** UTF-16 offset in the source body where `activeTail` starts. */
  readonly stableOffset: number;
}

import { isAttributionMarkdownLine } from "../document/attributed-quote-model";

const REFERENCE_DEF_RE = /^[ ]{0,3}\[[^\]]+\]:/m;
const FOOTNOTE_RE = /(?:^|[^\\])\[\^/m;
const FENCE_OPEN_RE = /^[ ]{0,3}(`{3,}|~{3,})(.*)$/;
const LIST_ITEM_RE = /^[ ]{0,3}(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
const BLOCKQUOTE_LINE_RE = /^[ ]{0,3}>/;
const BLANK_LINE_RE = /^[ \t]*$/;
const INDENTED_CONTINUATION_RE = /^(?:[ ]{2,}|\t)/;

interface LineSlice {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

function splitLinesWithOffsets(body: string): LineSlice[] {
  const lines: LineSlice[] = [];
  let start = 0;
  for (let i = 0; i < body.length; i += 1) {
    if (body.charCodeAt(i) === 10 /* \n */) {
      const end = i > start && body.charCodeAt(i - 1) === 13 /* \r */ ? i - 1 : i;
      lines.push({ text: body.slice(start, end), start, end });
      start = i + 1;
    }
  }
  lines.push({ text: body.slice(start), start, end: body.length });
  return lines;
}

export function isClosingFence(line: string, fenceChar: string, fenceLen: number): boolean {
  let i = 0;
  while (i < line.length && i < 3 && line.charCodeAt(i) === 32) i += 1;
  let count = 0;
  while (i + count < line.length && line[i + count] === fenceChar) count += 1;
  if (count < fenceLen) return false;
  for (let j = i + count; j < line.length; j += 1) {
    const ch = line.charCodeAt(j);
    if (ch !== 32 && ch !== 9) return false;
  }
  return true;
}

export function splitStreamingMarkdownBlocks(body: string): StreamingMarkdownSplit {
  if (!body || body.indexOf("\n\n") === -1 && body.indexOf("\r\n\r\n") === -1) {
    return { stableBlocks: [], stableBlockStarts: [], activeTail: body, stableOffset: 0 };
  }
  // Reference link definitions or footnotes can link across blocks; keep single-pass parsing.
  if (REFERENCE_DEF_RE.test(body) || FOOTNOTE_RE.test(body)) {
    return { stableBlocks: [], stableBlockStarts: [], activeTail: body, stableOffset: 0 };
  }

  const lines = splitLinesWithOffsets(body);
  const stableBlocks: string[] = [];
  const stableBlockStarts: number[] = [];
  let blockStartLine = 0;
  let blockStartedAsList = false;
  let blockStartedAsBlockquote = false;
  let blockHasContent = false;
  let fenceChar = "";
  let fenceLen = 0;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const text = line.text;

    if (fenceChar) {
      if (isClosingFence(text, fenceChar, fenceLen)) {
        fenceChar = "";
        fenceLen = 0;
      }
      i += 1;
      continue;
    }

    if (BLANK_LINE_RE.test(text)) {
      if (!blockHasContent) {
        i += 1;
        blockStartLine = i;
        continue;
      }
      // Look ahead past any consecutive blank lines to see if another block has started.
      let next = i + 1;
      while (next < lines.length && BLANK_LINE_RE.test(lines[next]!.text)) next += 1;
      if (next >= lines.length) {
        // Trailing blank lines: keep the current block as activeTail so nothing splits prematurely.
        break;
      }
      const nextText = lines[next]!.text;
      // Keep loose lists intact when a blank line is followed by an indented continuation or list item.
      if (blockStartedAsList && (INDENTED_CONTINUATION_RE.test(nextText) || LIST_ITEM_RE.test(nextText))) {
        i = next;
        continue;
      }
      // Keep attributed blockquotes (`> quote\n\n— [label](href)`) in the same
      // chunk so Read rendering pairs them into one warm-paper quote slip.
      if (blockStartedAsBlockquote && isAttributionMarkdownLine(nextText)) {
        blockStartedAsBlockquote = false;
        i = next;
        continue;
      }
      const blockStart = lines[blockStartLine]!.start;
      const blockSlice = body.slice(blockStart, lines[i - 1]!.end);
      if (blockSlice.trim()) {
        stableBlocks.push(blockSlice);
        stableBlockStarts.push(blockStart);
      }
      blockStartLine = next;
      blockStartedAsList = false;
      blockStartedAsBlockquote = false;
      blockHasContent = false;
      i = next;
      continue;
    }

    if (!blockHasContent) {
      blockHasContent = true;
      blockStartedAsList = LIST_ITEM_RE.test(text);
      blockStartedAsBlockquote = BLOCKQUOTE_LINE_RE.test(text);
    }

    const fenceMatch = FENCE_OPEN_RE.exec(text);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      const info = fenceMatch[2] ?? "";
      // Backtick fences cannot contain backticks in their info string (CommonMark §4.5).
      if (marker[0] === "~" || !info.includes("`")) {
        fenceChar = marker[0]!;
        fenceLen = marker.length;
      }
    }

    i += 1;
  }

  if (stableBlocks.length === 0) {
    return { stableBlocks: [], stableBlockStarts: [], activeTail: body, stableOffset: 0 };
  }
  const stableOffset = lines[blockStartLine]?.start ?? body.length;
  return {
    stableBlocks,
    stableBlockStarts,
    activeTail: body.slice(stableOffset),
    stableOffset,
  };
}
