import type { Node as DocNode } from "prosemirror-model";
import type { InlineCommentRange } from "./channel-inline-comment.js";
import { createCommentTransform } from "./comment-anchor-reanchor.js";
import { markdownToPageDocSources } from "./page-document.js";
import type { DocumentPassage } from "./pages.js";
import { sha256Hex } from "./hex.js";

export type TreePassage = Extract<DocumentPassage, { kind: "tree" }>;
type Source = ReturnType<typeof markdownToPageDocSources>;

/** Operations address tree positions. Snapshot comparison records the
 * positions separately, so changing containers leaves inline order intact. */
function documentText(doc: DocNode, slots?: number[]): string {
  const parts: string[] = [];
  let cursor = 0;
  doc.descendants((node, pos) => {
    if (!node.isInline) return true;
    if (slots) for (let i = 0; i < node.nodeSize; i++) slots.push(pos + i);
    else parts.push("\n".repeat(pos - cursor));
    parts.push(node.text ?? "\uFFFC");
    cursor = pos + node.nodeSize;
    return false;
  });
  return parts.join("");
}

/** Bind an in-flight editor selection to a tree, even across equivalent source rewrites. */
export function passageBasis(doc: DocNode): Promise<string> {
  return sha256Hex(documentText(doc));
}

export function sourceRangeOfPassage({ sources, ends }: Source, from: number, to: number): InlineCommentRange | null {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to >= sources.length) return null;
  while (from < to && sources[from]! < 0) from++;
  while (to > from && ends[to - 1]! < 0) to--;
  if (from >= to) return null;
  const start = sources[from]!;
  const end = ends[to - 1]!;
  return end > start ? { start, end } : null;
}

export function passageOfSourceRange({ sources, ends }: Source, { start, end }: InlineCommentRange): TreePassage | null {
  if (end <= start || start < 0) return null;
  const from = sources.findIndex(offset => offset >= start && offset < end);
  if (from < 0 || ends[from]! > end) return null;
  let to = from + 1;
  for (let pos = to; pos < sources.length && sources[pos]! < end; pos++) {
    if (sources[pos]! >= start && ends[pos]! <= end) to = pos + 1;
  }
  return { kind: "tree", from, to };
}

/** Admit a positional edit sequence only when replay constructs the exact
 * next tree text. Markdown syntax never counts as inserted visible text. */
export function editorOperationTransform(before: Source, after: Source,
  edits: readonly { from: number; to: number; insert: string }[]) {
  if (!edits.length) return undefined;
  const original = documentText(before.doc);
  const target = documentText(after.doc);
  const ordered = edits.slice().sort((a, b) => a.from - b.from);
  let at = 0;
  const parts: string[] = [];
  for (const edit of ordered) {
    if (edit.from < at || edit.to < edit.from || edit.to > original.length) return undefined;
    parts.push(original.slice(at, edit.from), edit.insert);
    at = edit.to;
  }
  parts.push(original.slice(at));
  if (parts.join("") !== target) return undefined;
  const transform = createCommentTransform(original, target,
    ordered.map(edit => ({ start: edit.from, delLen: edit.to - edit.from, insLen: edit.insert.length })));
  return (range: InlineCommentRange) => {
    const old = passageOfSourceRange(before, range);
    if (!old) return undefined;
    const result = transform({ start: old.from, end: old.to });
    if (!result.range) return null;
    const { start: from, end: to } = result.range;
    return sourceRangeOfPassage(after, from, to);
  };
}

/** A unique splice can retain a sibling or replace exactly one token.
 * Overlapping equal edges allow several locations for the same edit.
 * For a wider rewrite, lost copies veto an otherwise plausible transfer. */
function ambiguousSpans(before: string, after: string) {
  const n = Math.min(before.length, after.length);
  let left = 0, right = 0;
  while (left < n && before[left] === after[left]) left++;
  while (right < n && before.at(-1 - right) === after.at(-1 - right)) right++;
  return (start: number, end: number) => {
    if (before === after) return false;
    if (left + right >= n) return left + right > n && start < left + before.length - n && end > n - right;
    const value = before.slice(start, end);
    if (before.slice(left, before.length - right) === value || before.indexOf(value) === before.lastIndexOf(value)) return false;
    const count = (text: string) => {
      let total = 0;
      for (let i = text.indexOf(value); i >= 0; i = text.indexOf(value, i + 1)) total++;
      return total;
    };
    const remaining = count(after);
    return remaining > 0 && remaining < count(before);
  };
}

/** One revision transform serves drafts, imported snapshots and retired
 * Yjs containers. A spelling can veto a transfer, never choose its target. */
export function documentPassageTransform(previous: string | Source, next: string | Source) {
  const before = typeof previous === "string" ? markdownToPageDocSources(previous) : previous;
  const after = typeof next === "string" ? markdownToPageDocSources(next) : next;
  const oldSlots: number[] = [], slots: number[] = [];
  const a = documentText(before.doc, oldSlots), b = documentText(after.doc, slots);
  const move = createCommentTransform(a, b), ambiguous = ambiguousSpans(a, b);
  return (range: InlineCommentRange, saved?: DocumentPassage) => {
    if (saved?.kind === "detached") return null;
    const original = saved ?? passageOfSourceRange(before, range);
    if (!original) return undefined;
    const start = oldSlots.indexOf(original.from), end = oldSlots.indexOf(original.to - 1, start) + 1;
    if (start < 0 || end <= start) return undefined;
    if (ambiguous(start, end)) return null;
    const result = move({ start, end });
    if (!result.range) return null;
    const from = slots[result.range.start], last = slots[result.range.end - 1];
    if (from === undefined || last === undefined) return null;
    const to = last + 1, projected = sourceRangeOfPassage(after, from, to);
    if (!projected) return null;
    const passage: TreePassage = { kind: "tree", from, to };
    return { passage, range: projected, text: after.doc.textBetween(from, to, " ", " ").trim(),
      originalText: before.doc.textBetween(original.from, original.to, " ", " ").trim(),
      preserved: result.status === "preserved" && a.slice(start, end) === b.slice(result.range.start, result.range.end) };
  };
}
