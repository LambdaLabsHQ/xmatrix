import { commentAnchorTransformEdit } from "@xmatrix/core-mbt";
import { diffIndices } from "node-diff3";
import { commonAffixLengths } from "./working-presence.js";
import { sanitizeInlineCommentQuote, type InlineCommentRange } from "./channel-inline-comment.js";

export interface TextEditHunk {
  readonly start: number;
  readonly delLen: number;
  readonly insLen: number;
}

export type CommentAnchorReanchorStatus = "preserved" | "updated" | "deleted" | "unmatched";
export interface CommentAnchorReanchorResult {
  readonly status: CommentAnchorReanchorStatus;
  readonly range?: InlineCommentRange;
  readonly quote?: string;
  readonly changed: boolean;
}

// Bound the quadratic alignment independently at each level. Each token owns
// its original UTF-16 start, including whitespace and the final line break.
const levels = [/[^\n]*\n|[^\n]+$/gu, /[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_]/gu];

function tokens(text: string, pattern: RegExp) {
  const parts: string[] = [], offsets: number[] = [];
  for (const match of text.matchAll(pattern)) {
    if (parts.length === 2000) return;
    parts.push(match[0]);
    offsets.push(match.index);
  }
  offsets.push(text.length);
  return { parts, offsets };
}

/** Refine changed lines into words, then trim equal edges of each replacement. */
export function diffTextEditHunks(previousBody: string, nextBody: string): TextEditHunk[] {
  const edits: TextEditHunk[] = [];
  function visit(base: number, a: string, b: string, level: number) {
    if (a === b) return;
    const pattern = levels[level];
    if (pattern && a && b) {
      const left = tokens(a, pattern), right = tokens(b, pattern);
      if (left && right) {
        for (const { buffer1: [i, n], buffer2: [j, m] } of diffIndices(left.parts, right.parts)) {
          const start = left.offsets[i]!;
          visit(base + start, a.slice(start, left.offsets[i + n]), b.slice(right.offsets[j], right.offsets[j + m]), level + 1);
        }
        return;
      }
    }
    const { prefix, suffix } = commonAffixLengths(a, b);
    edits.push({ start: base + prefix, delLen: a.length - prefix - suffix, insLen: b.length - prefix - suffix });
  }
  visit(0, previousBody, nextBody, 0);
  return edits;
}

/** Old, range-less records may be bootstrapped only from a unique original
 * occurrence. Persisted selections and detached threads never use this. */
export function locateQuoteRangeForReanchor(body: string, quote: string): InlineCommentRange | null {
  const text = quote.trim();
  const start = body.indexOf(text);
  return text && start >= 0 && start === body.lastIndexOf(text) ? { start, end: start + text.length } : null;
}

export function reanchorCommentSpan(input: {
  readonly previousBody: string;
  readonly nextBody: string;
  readonly range?: InlineCommentRange;
  readonly quote?: string;
  readonly resolveRangeInBody?: (body: string, quote: string, range?: InlineCommentRange) => InlineCommentRange | null;
}): CommentAnchorReanchorResult {
  const { previousBody, nextBody, range, quote = "" } = input;
  const original = range ?? (input.resolveRangeInBody ?? locateQuoteRangeForReanchor)(previousBody, quote.trim());
  if (!original || !Number.isSafeInteger(original.start) || !Number.isSafeInteger(original.end)
    || original.start < 0 || original.start >= original.end || original.end > previousBody.length) {
    return { status: "unmatched", changed: false };
  }
  const result = createCommentTransform(previousBody, nextBody)(original, quote.trim());
  return range ? result : { ...result, changed: true };
}

export function createCommentTransform(previous: string, next: string,
  edits: readonly TextEditHunk[] = diffTextEditHunks(previous, next)) {
  return (range: InlineCommentRange, quote = ""): CommentAnchorReanchorResult => {
    let { start, end } = range;
    let delta = 0, touched = false;
    for (const { start: at, delLen, insLen } of edits) {
      const step = commentAnchorTransformEdit({
        anchorStart: start, anchorEnd: end, editStart: at + delta, oldLen: previous.length + delta, delLen, insLen,
      });
      if (step.status === "deleted") return { status: "deleted", changed: true };
      touched ||= step.status === "updated";
      delta += insLen - delLen;
      start = step.nextStart;
      end = step.nextEnd;
    }
    if (touched) {
      const replacement = next.slice(start, end);
      const lead = replacement.search(/\S/u);
      if (lead < 0) return { status: "deleted", changed: true };
      start += lead;
      const content = next.slice(start, end);
      const single = !previous.slice(range.start, range.end).includes("\n");
      end = start + (single ? content.split("\n", 1)[0]! : content).trimEnd().length;
    }
    const text = !touched && quote ? quote : sanitizeInlineCommentQuote(next.slice(start, end));
    return { status: touched ? "updated" : "preserved", range: { start, end },
      ...(text ? { quote: text } : {}),
      changed: start !== range.start || end !== range.end || (touched && text !== quote) };
  };
}
