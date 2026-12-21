import { commentAnchorTransformEdit } from "@xmatrix/core-mbt";
import { diffArrays } from "diff";
import { commonAffixLengths } from "./working-presence.js";
import { sanitizeInlineCommentQuote, type InlineCommentRange } from "./channel-inline-comment.js";

export interface TextEditHunk {
  readonly start: number;
  readonly delLen: number;
  readonly insLen: number;
  readonly uncertain?: boolean;
}

export type CommentAnchorReanchorStatus = "preserved" | "updated" | "deleted" | "unmatched";
export interface CommentAnchorReanchorResult {
  readonly status: CommentAnchorReanchorStatus;
  readonly range?: InlineCommentRange;
  readonly quote?: string;
  readonly changed: boolean;
}

// Limit edit distance, not document length. Unchanged runs can be long
// even when only two words changed. Refine large unbroken tokens by code point.
const levels: ((text: string) => string[])[] = [
  text => text.match(/[^\n]*\n|[^\n]+$/gu) ?? [],
  text => text.match(/[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_]/gu) ?? [],
  text => Array.from(text),
];

export function diffTextEditHunks(previous: string, next: string): TextEditHunk[] {
  const edits: TextEditHunk[] = [];
  function visit(base: number, a: string, b: string, level: number) {
    if (a === b) return;
    const tokenize = level === 2 && Math.min(a.length, b.length) <= 80 ? undefined : levels[level];
    if (tokenize && a && b) {
      const changes = diffArrays(tokenize(a), tokenize(b), { maxEditLength: 512 });
      if (changes) {
        for (let i = 0; i < changes.length; i++) {
          const change = changes[i]!;
          const text = change.value.join("");
          if (change.added) visit(base, "", text, level + 1);
          if (change.removed) {
            const inserted = changes[i + 1]?.added ? changes[++i]!.value.join("") : "";
            visit(base, text, inserted, level + 1);
          }
          if (!change.added) base += text.length;
        }
        return;
      }
    }
    const { prefix, suffix } = commonAffixLengths(a, b);
    const delLen = a.length - prefix - suffix, insLen = b.length - prefix - suffix;
    edits.push({ start: base + prefix, delLen, insLen, ...(tokenize && delLen && insLen ? { uncertain: true } : {}) });
  }
  visit(0, previous, next, 0);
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
    for (const { start: at, delLen, insLen, uncertain } of edits) {
      if (uncertain && start < at + delta + delLen && end > at + delta) return { status: "deleted", changed: true };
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
