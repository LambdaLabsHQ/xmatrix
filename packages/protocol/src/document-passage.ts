import type { Node as DocNode } from "prosemirror-model";
import type { InlineCommentRange } from "./channel-inline-comment.js";
import { createCommentTransform } from "./comment-anchor-reanchor.js";
import { markdownToPageDocSources } from "./page-document.js";
import type { DocumentPassage } from "./pages.js";
import { sha256Hex } from "./hex.js";

export type TreePassage = Extract<DocumentPassage, { kind: "tree" }>;
type Source = ReturnType<typeof markdownToPageDocSources>;

/** Structural slots occupy their own positions. Marks, Markdown delimiters and
 * table padding occupy none. Offsets in this string are ProseMirror positions. */
function documentText(doc: DocNode): string {
  const parts: string[] = [];
  let cursor = 0;
  doc.descendants((node, pos) => {
    if (!node.isInline) return true;
    parts.push("\n".repeat(pos - cursor), node.text ?? "\uFFFC");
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

/** Share parsing and the verified edit sequence across every discussion on
 * this revision. An absent projection is distinct from a deleted passage. */
export function documentPassageTransform(previous: string, next: string) {
  const before = markdownToPageDocSources(previous);
  const after = markdownToPageDocSources(next);
  const transform = createCommentTransform(documentText(before.doc), documentText(after.doc));
  return (range: InlineCommentRange, saved?: DocumentPassage) => {
    if (saved?.kind === "detached") return null;
    const original = saved ?? passageOfSourceRange(before, range);
    if (!original) return undefined;
    const base = sourceRangeOfPassage(before, original.from, original.to);
    if (!base || base.start !== range.start || base.end !== range.end) return undefined;
    const result = transform({ start: original.from, end: original.to });
    if (!result.range) return null;
    const { start: from, end: to } = result.range;
    const projected = sourceRangeOfPassage(after, from, to);
    if (!projected) return null;
    const passage: TreePassage = { kind: "tree", from, to };
    return {
      passage, range: projected, text: after.doc.textBetween(from, to, " ", " ").trim(),
      originalText: before.doc.textBetween(original.from, original.to, " ", " ").trim(),
      preserved: result.status === "preserved",
    };
  };
}

/** A source-only rewrite can erase the only distinction between two equal
 * occurrences. Without item evidence, neither alignment can be preferred. */
export function ambiguousSplice(before: string, after: string, range: InlineCommentRange) {
  if (before.length === after.length) return false;
  const length = Math.min(before.length, after.length);
  let prefix = 0;
  let suffix = 0;
  while (prefix < length && before[prefix] === after[prefix]) prefix++;
  while (suffix < length && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++;
  return prefix + suffix > length && range.start < prefix + Math.max(0, before.length - after.length)
    && range.end > length - suffix;
}

/** A split, join or wrapper can replace a whole XmlText while retaining its
 * content. Index inline runs in document order, without the container slots.
 * Use UTF-16 offsets within runs, so marks and repeated text need no search. */
function inlineContent(doc: DocNode) {
  const runs: { pos: number; offset: number; size: number }[] = [];
  const parts: string[] = [];
  let offset = 0;
  doc.descendants((node, pos) => {
    if (!node.isInline) return true;
    const content = node.text ?? "\uFFFC";
    runs.push({ pos, offset, size: content.length });
    offset += content.length;
    parts.push(content);
    return false;
  });
  function map(point: number, key: "pos" | "offset") {
    let lo = 0;
    let hi = runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const run = runs[mid]!;
      const index = point - run[key];
      if (index < 0) hi = mid;
      else if (index >= run.size) lo = mid + 1;
      else return run[key === "pos" ? "offset" : "pos"] + index;
    }
    return -1;
  }
  return { text: parts.join(""), map };
}

/** A change in multiplicity can veto a transfer after both identity and
 * container were lost. Counts supply no position. Never use a matching
 * substring to choose the destination. */
function lostCopy(before: string, after: string, value: string) {
  if (before === after || !value || before.indexOf(value) === before.lastIndexOf(value)) return false;
  const count = (text: string) => {
    let occurrences = 0;
    for (let i = text.indexOf(value); i >= 0; i = text.indexOf(value, i + 1)) occurrences++;
    return occurrences;
  };
  const remaining = count(after);
  return remaining > 0 && remaining < count(before);
}

/** Transfer only a retained run. The caller also verifies that the target
 * was created by this revision, never a different surviving occurrence. */
export function retainedInlinePassage(before: Source, after: Source) {
  const old = inlineContent(before.doc);
  const next = inlineContent(after.doc);
  const move = createCommentTransform(old.text, next.text);
  return (passage: TreePassage) => {
    const start = old.map(passage.from, "pos");
    const last = old.map(passage.to - 1, "pos");
    if (start < 0 || last < start) return null;
    const range = { start, end: last + 1 };
    const original = old.text.slice(start, last + 1);
    if (ambiguousSplice(old.text, next.text, range) || lostCopy(old.text, next.text, original)) {
      return "ambiguous" as const;
    }
    const result = move(range);
    if (!result.range || result.status !== "preserved") return null;
    const { start: left, end: right } = result.range;
    if (original !== next.text.slice(left, right)) return null;
    const from = next.map(left, "offset");
    const to = next.map(right - 1, "offset") + 1;
    if (from < 0 || to <= from) return null;
    const projected = sourceRangeOfPassage(after, from, to);
    return projected && { range: projected, passage: { kind: "tree" as const, from, to } };
  };
}
