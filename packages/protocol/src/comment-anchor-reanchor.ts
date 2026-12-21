import { commentAnchorTransformEdit, commentPickNearestOccurrence } from "@xmatrix/core-mbt";
import { diffIndices } from "node-diff3";
import { sanitizeInlineCommentQuote, type InlineCommentRange } from "./channel-inline-comment.js";

export interface TextEditHunk {
  /** UTF-16 offset in `previousBody` where the edit begins. */
  readonly start: number;
  /** Number of UTF-16 code units deleted from `previousBody`. */
  readonly delLen: number;
  /** Number of UTF-16 code units inserted into `nextBody`. */
  readonly insLen: number;
}

export type CommentAnchorReanchorStatus = "preserved" | "updated" | "deleted" | "unmatched";

export interface CommentAnchorReanchorResult {
  readonly status: CommentAnchorReanchorStatus;
  readonly range?: InlineCommentRange;
  readonly quote?: string;
  readonly changed: boolean;
}

const MAX_DIFF_LINES = 2_000;
const MAX_DIFF_TOKENS = 2_000;
const MAX_INLINE_TOKEN_CHARS = 4_000;

function commonPrefixSuffixLengths(a: string, b: string): { readonly prefix: number; readonly suffix: number } {
  const minLen = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < minLen && a.charCodeAt(prefix) === b.charCodeAt(prefix)) {
    prefix += 1;
  }
  const maxSuffix = minLen - prefix;
  let suffix = 0;
  while (
    suffix < maxSuffix
    && a.charCodeAt(a.length - 1 - suffix) === b.charCodeAt(b.length - 1 - suffix)
  ) {
    suffix += 1;
  }
  return { prefix, suffix };
}

function splitLinesKeepingNewline(text: string): { readonly parts: string[]; readonly offsets: number[] } {
  const parts: string[] = [];
  const offsets: number[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      parts.push(text.slice(start, i + 1));
      offsets.push(start);
      start = i + 1;
    }
  }
  if (start < text.length) {
    parts.push(text.slice(start));
    offsets.push(start);
  }
  offsets.push(text.length);
  return { parts, offsets };
}

const TOKEN_SPLIT_RE = /([A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_])/gu;

function splitInlineTokens(text: string): { readonly parts: string[]; readonly offsets: number[] } {
  const parts: string[] = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const match of text.matchAll(TOKEN_SPLIT_RE)) {
    const token = match[0];
    parts.push(token);
    offsets.push(offset);
    offset += token.length;
  }
  offsets.push(offset);
  return { parts, offsets };
}

function forEachDiffSlice(
  oldSeq: { readonly parts: string[]; readonly offsets: readonly number[] },
  newSeq: { readonly parts: string[]; readonly offsets: readonly number[] },
  oldText: string,
  newText: string,
  visit: (oldStart: number, oldSlice: string, newSlice: string) => void,
): void {
  for (const hunk of diffIndices(oldSeq.parts, newSeq.parts)) {
    const oStart = oldSeq.offsets[hunk.buffer1[0]] ?? oldText.length;
    const oEnd = oldSeq.offsets[hunk.buffer1[0] + hunk.buffer1[1]] ?? oldText.length;
    const nStart = newSeq.offsets[hunk.buffer2[0]] ?? newText.length;
    const nEnd = newSeq.offsets[hunk.buffer2[0] + hunk.buffer2[1]] ?? newText.length;
    visit(oStart, oldText.slice(oStart, oEnd), newText.slice(nStart, nEnd));
  }
}

function commonElementPrefixSuffixLengths(
  a: readonly string[],
  b: readonly string[],
): { readonly prefix: number; readonly suffix: number } {
  const minLen = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  const maxSuffix = minLen - prefix;
  let suffix = 0;
  while (
    suffix < maxSuffix
    && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  return { prefix, suffix };
}

function isInlineWordCharCode(code: number): boolean {
  return (
    (code >= 48 && code <= 57) // 0-9
    || (code >= 65 && code <= 90) // A-Z
    || (code >= 97 && code <= 122) // a-z
    || code === 95 // _
  );
}

function diffInlineRegion(
  baseOffset: number,
  oldSlice: string,
  newSlice: string,
  out: TextEditHunk[],
  refineTokens = true,
): void {
  if (oldSlice === newSlice) return;
  if (oldSlice.length === 0 || newSlice.length === 0) {
    out.push({ start: baseOffset, delLen: oldSlice.length, insLen: newSlice.length });
    return;
  }

  let workBase = baseOffset;
  let workOld = oldSlice;
  let workNew = newSlice;

  if (refineTokens && (workOld.length > MAX_INLINE_TOKEN_CHARS || workNew.length > MAX_INLINE_TOKEN_CHARS)) {
    const { prefix: rawPrefix } = commonPrefixSuffixLengths(workOld, workNew);
    let prefix = rawPrefix;
    while (prefix > 0 && isInlineWordCharCode(workOld.charCodeAt(prefix - 1))) {
      prefix -= 1;
    }
    const maxSuffix = Math.min(workOld.length, workNew.length) - prefix;
    let suffix = 0;
    while (
      suffix < maxSuffix
      && workOld.charCodeAt(workOld.length - 1 - suffix) === workNew.charCodeAt(workNew.length - 1 - suffix)
    ) {
      suffix += 1;
    }
    while (suffix > 0 && isInlineWordCharCode(workOld.charCodeAt(workOld.length - suffix))) {
      suffix -= 1;
    }
    workBase += prefix;
    workOld = workOld.slice(prefix, workOld.length - suffix);
    workNew = workNew.slice(prefix, workNew.length - suffix);
    if (workOld.length === 0 || workNew.length === 0) {
      if (workOld.length > 0 || workNew.length > 0) {
        out.push({ start: workBase, delLen: workOld.length, insLen: workNew.length });
      }
      return;
    }
  }

  if (
    refineTokens
    && workOld.length <= MAX_INLINE_TOKEN_CHARS
    && workNew.length <= MAX_INLINE_TOKEN_CHARS
  ) {
    const oldTok = splitInlineTokens(workOld);
    const newTok = splitInlineTokens(workNew);
    const { prefix: tokPrefix, suffix: tokSuffix } = commonElementPrefixSuffixLengths(
      oldTok.parts,
      newTok.parts,
    );
    const oldTrimmed = oldTok.parts.slice(tokPrefix, oldTok.parts.length - tokSuffix);
    const newTrimmed = newTok.parts.slice(tokPrefix, newTok.parts.length - tokSuffix);
    if (oldTrimmed.length === 0 && newTrimmed.length === 0) return;
    const oldStart = oldTok.offsets[tokPrefix] ?? workOld.length;
    const oldEnd = oldTok.offsets[oldTok.parts.length - tokSuffix] ?? workOld.length;
    const newStart = newTok.offsets[tokPrefix] ?? workNew.length;
    const newEnd = newTok.offsets[newTok.parts.length - tokSuffix] ?? workNew.length;
    const midOld = workOld.slice(oldStart, oldEnd);
    const midNew = workNew.slice(newStart, newEnd);
    if (oldTrimmed.length === 0 || newTrimmed.length === 0) {
      out.push({ start: workBase + oldStart, delLen: midOld.length, insLen: midNew.length });
      return;
    }
    if (oldTrimmed.length <= MAX_DIFF_TOKENS && newTrimmed.length <= MAX_DIFF_TOKENS) {
      const subOldTok = {
        parts: oldTrimmed,
        offsets: oldTok.offsets.slice(tokPrefix, oldTok.parts.length - tokSuffix + 1).map((o) => o - oldStart),
      };
      const subNewTok = {
        parts: newTrimmed,
        offsets: newTok.offsets.slice(tokPrefix, newTok.parts.length - tokSuffix + 1).map((o) => o - newStart),
      };
      forEachDiffSlice(subOldTok, subNewTok, midOld, midNew, (oStart, subOld, subNew) => {
        if (subOld.length === 0 || subNew.length === 0) {
          out.push({ start: workBase + oldStart + oStart, delLen: subOld.length, insLen: subNew.length });
          return;
        }
        diffInlineRegion(workBase + oldStart + oStart, subOld, subNew, out, false);
      });
      return;
    }
  }

  const { prefix, suffix } = commonPrefixSuffixLengths(workOld, workNew);
  const midOld = workOld.slice(prefix, workOld.length - suffix);
  const midNew = workNew.slice(prefix, workNew.length - suffix);
  if (midOld.length > 0 || midNew.length > 0) {
    out.push({ start: workBase + prefix, delLen: midOld.length, insLen: midNew.length });
  }
}

/**
 * Computes strictly ordered, disjoint UTF-16 edit hunks transforming
 * `previousBody` into `nextBody`, combining line-level diffing with bounded
 * intra-line token/character refinement.
 */
export function diffTextEditHunks(previousBody: string, nextBody: string): TextEditHunk[] {
  if (previousBody === nextBody) return [];

  const out: TextEditHunk[] = [];
  if (!previousBody.includes("\n") && !nextBody.includes("\n")) {
    diffInlineRegion(0, previousBody, nextBody, out, true);
    return out;
  }

  const oldLines = splitLinesKeepingNewline(previousBody);
  const newLines = splitLinesKeepingNewline(nextBody);
  const { prefix: linePrefix, suffix: lineSuffix } = commonElementPrefixSuffixLengths(
    oldLines.parts,
    newLines.parts,
  );
  const oldTrimmedParts = oldLines.parts.slice(linePrefix, oldLines.parts.length - lineSuffix);
  const newTrimmedParts = newLines.parts.slice(linePrefix, newLines.parts.length - lineSuffix);
  if (oldTrimmedParts.length === 0 && newTrimmedParts.length === 0) return [];

  const oldBaseOffset = oldLines.offsets[linePrefix] ?? previousBody.length;
  const oldEndOffset = oldLines.offsets[oldLines.parts.length - lineSuffix] ?? previousBody.length;
  const newBaseOffset = newLines.offsets[linePrefix] ?? nextBody.length;
  const newEndOffset = newLines.offsets[newLines.parts.length - lineSuffix] ?? nextBody.length;
  const midOld = previousBody.slice(oldBaseOffset, oldEndOffset);
  const midNew = nextBody.slice(newBaseOffset, newEndOffset);

  if (oldTrimmedParts.length === 0 || newTrimmedParts.length === 0) {
    out.push({ start: oldBaseOffset, delLen: midOld.length, insLen: midNew.length });
    return out;
  }

  if (oldTrimmedParts.length > MAX_DIFF_LINES || newTrimmedParts.length > MAX_DIFF_LINES) {
    return [{ start: oldBaseOffset, delLen: midOld.length, insLen: midNew.length }];
  }

  const subOldSeq = {
    parts: oldTrimmedParts,
    offsets: oldLines.offsets.slice(linePrefix, oldLines.parts.length - lineSuffix + 1).map((o) => o - oldBaseOffset),
  };
  const subNewSeq = {
    parts: newTrimmedParts,
    offsets: newLines.offsets.slice(linePrefix, newLines.parts.length - lineSuffix + 1).map((o) => o - newBaseOffset),
  };

  forEachDiffSlice(subOldSeq, subNewSeq, midOld, midNew, (oStart, subOld, subNew) => {
    if (subOld.length === 0 || subNew.length === 0) {
      out.push({ start: oldBaseOffset + oStart, delLen: subOld.length, insLen: subNew.length });
      return;
    }
    diffInlineRegion(oldBaseOffset + oStart, subOld, subNew, out, true);
  });
  return out;
}

function normalizeForQuoteSearch(raw: string, stripMarkdown: boolean): {
  readonly text: string;
  readonly offsets: number[];
} {
  const chars: string[] = [];
  const offsets: number[] = [];
  let inSpace = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (stripMarkdown && (ch === "`" || ch === "*" || ch === "~")) {
      continue;
    }
    if (/\s/u.test(ch)) {
      if (!inSpace && chars.length > 0) {
        chars.push(" ");
        offsets.push(i);
      }
      inSpace = true;
    } else {
      chars.push(ch);
      offsets.push(i);
      inSpace = false;
    }
  }
  while (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    offsets.pop();
  }
  return { text: chars.join(""), offsets };
}

function findAllRangesInNormalized(
  normalized: { readonly text: string; readonly offsets: readonly number[] },
  needle: string,
): InlineCommentRange[] {
  if (!needle) return [];
  const out: InlineCommentRange[] = [];
  for (let idx = normalized.text.indexOf(needle); idx >= 0; idx = normalized.text.indexOf(needle, idx + 1)) {
    const start = normalized.offsets[idx];
    const last = normalized.offsets[idx + needle.length - 1];
    if (start !== undefined && last !== undefined && last >= start) {
      out.push({ start, end: last + 1 });
    }
  }
  return out;
}

function pickUniqueOrNearest(
  matches: readonly InlineCommentRange[],
  hintStart?: number,
): InlineCommentRange | null {
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0]!;
  if (hintStart === undefined) return null;
  let best = matches[0]!;
  for (let i = 1; i < matches.length; i += 1) {
    const cand = matches[i]!;
    if (commentPickNearestOccurrence(hintStart, best.start, cand.start)) {
      best = cand;
    }
  }
  return best;
}

/**
 * Locates `quote` inside `body` using exact, whitespace-normalized, or
 * inline-Markdown-stripped search, disambiguating repeats via `hintStart`.
 */
export function locateQuoteRangeForReanchor(
  body: string,
  quote: string,
  hintStart?: number,
): InlineCommentRange | null {
  const cleaned = quote.replace(/…$/u, "").trim();
  if (!cleaned) return null;

  const exactMatches: InlineCommentRange[] = [];
  for (let idx = body.indexOf(cleaned); idx >= 0; idx = body.indexOf(cleaned, idx + 1)) {
    exactMatches.push({ start: idx, end: idx + cleaned.length });
  }
  const exact = pickUniqueOrNearest(exactMatches, hintStart);
  if (exact) return exact;

  const normNeedle = cleaned.replace(/\s+/gu, " ").trim();
  if (normNeedle) {
    const ws = pickUniqueOrNearest(
      findAllRangesInNormalized(normalizeForQuoteSearch(body, false), normNeedle),
      hintStart,
    );
    if (ws) return ws;
  }

  const plainNeedle = cleaned.replace(/[`*~]+/gu, "").replace(/\s+/gu, " ").trim();
  if (plainNeedle) {
    const plain = pickUniqueOrNearest(
      findAllRangesInNormalized(normalizeForQuoteSearch(body, true), plainNeedle),
      hintStart,
    );
    if (plain) return plain;
  }

  return null;
}

function isValidRangeInBody(body: string, range: InlineCommentRange | undefined): range is InlineCommentRange {
  return Boolean(
    range
    && Number.isSafeInteger(range.start)
    && Number.isSafeInteger(range.end)
    && range.start >= 0
    && range.end > range.start
    && range.end <= body.length,
  );
}

function clampSingleLineReplacement(
  body: string,
  start: number,
  end: number,
): InlineCommentRange {
  const slice = body.slice(start, end);
  if (!slice.includes("\n")) return { start, end };
  let lineStart = start;
  while (lineStart < end) {
    const nl = body.indexOf("\n", lineStart);
    const lineEnd = nl === -1 || nl > end ? end : nl;
    if (body.slice(lineStart, lineEnd).trim().length > 0) {
      return { start: lineStart, end: lineEnd };
    }
    lineStart = lineEnd + 1;
  }
  return { start, end };
}

function trimWhitespaceSpan(body: string, start: number, end: number): InlineCommentRange | null {
  let s = start;
  let e = end;
  while (s < e && /\s/u.test(body[s]!)) s += 1;
  while (e > s && /\s/u.test(body[e - 1]!)) e -= 1;
  return e > s ? { start: s, end: e } : null;
}

/**
 * Authoritative pure range re-anchoring shared by Hub (Flow ` ```comment `,
 * `xmatrix.doc_comment.v1`, Memory `page_comments`) and Web live editors.
 *
 * Transforms an anchor span from `previousBody` to `nextBody` through the
 * Z3-proved `commentAnchorTransformEdit` algebra:
 * - Disjoint edits shift offsets while preserving exact quote & length.
 * - Partial deletions, inner insertions, and full/enclosing replacements keep
 *   the comment anchored directly onto the newly edited text span.
 * - Only complete deletion with zero replacement text (or whitespace-only
 *   remnant) degrades to `status: "deleted"`.
 */
export function reanchorCommentSpan(input: {
  readonly previousBody: string;
  readonly nextBody: string;
  readonly range?: InlineCommentRange;
  readonly quote?: string;
  readonly resolveRangeInBody?: (
    body: string,
    quote: string,
    range?: InlineCommentRange,
  ) => InlineCommentRange | null;
}): CommentAnchorReanchorResult {
  const { previousBody, nextBody, range, quote } = input;
  const trimmedQuote = quote?.trim() ?? "";

  let baseRange: InlineCommentRange | null = null;
  if (trimmedQuote && input.resolveRangeInBody) {
    const resolved = input.resolveRangeInBody(previousBody, trimmedQuote, range);
    if (resolved && isValidRangeInBody(previousBody, resolved)) {
      baseRange = resolved;
    }
  }
  if (!baseRange && isValidRangeInBody(previousBody, range)) {
    baseRange = range;
  }
  if (!baseRange && trimmedQuote) {
    baseRange = locateQuoteRangeForReanchor(previousBody, trimmedQuote, range?.start);
  }
  if (!baseRange) {
    return { status: "unmatched", changed: false };
  }

  if (previousBody === nextBody) {
    const unchanged = Boolean(range && range.start === baseRange.start && range.end === baseRange.end);
    return {
      status: "preserved",
      range: baseRange,
      ...(trimmedQuote ? { quote: trimmedQuote } : {}),
      changed: !unchanged,
    };
  }

  return applyCommentHunks(previousBody, nextBody, diffTextEditHunks(previousBody, nextBody), baseRange, range, trimmedQuote);
}

export function createCommentTransform(previousBody: string, nextBody: string,
  hunks: readonly TextEditHunk[] = diffTextEditHunks(previousBody, nextBody)) {
  return (range: InlineCommentRange) => applyCommentHunks(previousBody, nextBody, hunks, range, range, "");
}

function applyCommentHunks(previousBody: string, nextBody: string, hunks: readonly TextEditHunk[],
  baseRange: InlineCommentRange, range: InlineCommentRange | undefined, trimmedQuote: string,
): CommentAnchorReanchorResult {
  if (hunks.length === 0) {
    return {
      status: "preserved",
      range: baseRange,
      ...(trimmedQuote ? { quote: trimmedQuote } : {}),
      changed: false,
    };
  }

  let curStart = baseRange.start;
  let curEnd = baseRange.end;
  let curLen = previousBody.length;
  let offsetDelta = 0;
  let touched = false;

  for (const hunk of hunks) {
    const adjEditStart = hunk.start + offsetDelta;
    const step = commentAnchorTransformEdit({
      anchorStart: curStart,
      anchorEnd: curEnd,
      editStart: adjEditStart,
      delLen: hunk.delLen,
      insLen: hunk.insLen,
      oldLen: curLen,
    });
    curLen = curLen - hunk.delLen + hunk.insLen;
    offsetDelta += hunk.insLen - hunk.delLen;
    if (step.status === "deleted") {
      return { status: "deleted", changed: true };
    }
    if (step.status === "updated") {
      touched = true;
    }
    curStart = step.nextStart;
    curEnd = step.nextEnd;
  }

  if (touched) {
    const origSlice = previousBody.slice(baseRange.start, baseRange.end);
    if (!origSlice.includes("\n")) {
      const clamped = clampSingleLineReplacement(nextBody, curStart, curEnd);
      curStart = clamped.start;
      curEnd = clamped.end;
    }
    const trimmed = trimWhitespaceSpan(nextBody, curStart, curEnd);
    if (!trimmed) {
      return { status: "deleted", changed: true };
    }
    curStart = trimmed.start;
    curEnd = trimmed.end;
  }

  const nextRange: InlineCommentRange = { start: curStart, end: curEnd };
  const nextQuote = touched
    ? sanitizeInlineCommentQuote(nextBody.slice(curStart, curEnd))
    : (trimmedQuote || sanitizeInlineCommentQuote(nextBody.slice(curStart, curEnd)));
  const rangeChanged = !range || range.start !== nextRange.start || range.end !== nextRange.end;
  const quoteChanged = touched && nextQuote !== trimmedQuote;

  return {
    status: touched ? "updated" : "preserved",
    range: nextRange,
    ...(nextQuote ? { quote: nextQuote } : {}),
    changed: rangeChanged || quoteChanged,
  };
}
