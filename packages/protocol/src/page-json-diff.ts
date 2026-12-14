import {
  pageDiffAlignBudgetOk,
  pageDiffBlockWordsOk,
  pageDiffShouldBridgeKept,
  pageDiffWordShareMeetsHalf,
} from "@xmatrix/core-mbt";
import { diffIndices } from "node-diff3";
import {
  markdownToPageJson,
  type PageDocumentJsonNode,
  type PageDocumentMarkSpec,
} from "./page-document-ast.js";
import { leadTopic, pageBlocks, pageEditWindow, topicsAlike } from "./page-markdown.js";

export interface PageDiffMarkSpec {
  readonly type: PageDocumentMarkSpec["type"] | "inserted" | "deleted";
  readonly attrs?: Record<string, unknown>;
}

export interface PageDiffJsonNode {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly content?: PageDiffJsonNode[];
  readonly text?: string;
  readonly marks?: PageDiffMarkSpec[];
  /** Space inserted solely to separate adjacent old and new words in History. */
  readonly diffSeparator?: boolean;
}

/** A stretch of the page that changed, by the section it is in. */
export interface PageDocDiffSection {
  /** The heading it is under, as it reads now; empty before the first heading. */
  title: string;
  /** The first changed top-level block of that section, by its place in the document. */
  index: number;
}

export interface PageJsonDiff {
  /** Merged `pageSchema` + diff-marked JSON document (`type: "doc"`). */
  doc: PageDiffJsonNode;
  /** Where it changed, in page order; empty when the two versions read the same. */
  sections: PageDocDiffSection[];
}

/**
 * One changed unit extracted for compact rich-text diff cards (Flow Memory windows & edit cards),
 * preserving full `pageSchema` structure (bold, inline code, links, lists, headings, tables,
 * blockquotes, code blocks) rather than flattening to plain text.
 */
export interface PageRichDiffEntry {
  /** Section heading slug (`""` before the first heading), aligned with `pageBlocks()`. */
  readonly blockId: string;
  /** Section heading title (`""` before the first heading). */
  readonly section: string;
  /** Visual classification for the diff row. */
  readonly kind: "added" | "changed" | "removed";
  /** `type: "doc"` JSON wrapper holding the rich-text node(s) to render directly. */
  readonly doc: PageDiffJsonNode;
  /**
   * Present when a block or list item was heavily rewritten: `doc` holds the clean new rich-text
   * block while `replacedDoc` holds the old rich-text block folded behind a disclosure toggle.
   */
  readonly replacedDoc?: PageDiffJsonNode;
  /** Reader-facing plain text of `doc` (used for fold previews and live-slice focus matching). */
  readonly plainText: string;
  /** Reader-facing plain text of `replacedDoc` (used for `替换原段（N 字）` character count). */
  readonly replacedPlainText?: string;
}

type MutableJson = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: MutableJson[];
  text?: string;
  marks?: PageDiffMarkSpec[];
  diffSeparator?: boolean;
};

/** Blocks whose words are compared, and may be marked one by one. */
const WORDED = new Set(["paragraph", "heading", "table_cell", "table_header"]);
const CELLS = new Set(["table_cell", "table_header"]);
const TEXTBLOCKS = new Set(["paragraph", "heading", "code_block", "table_cell", "table_header", "markdown"]);
const LEAVES = new Set(["text", "image", "hard_break", "horizontal_rule", "markdown_inline"]);
const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}\p{M}_]+|\s+|\S/gu;
/** A block keeps its words marked one by one while at least this share of the shorter version stayed. */
const KEPT_SHARE = 0.5;
const REWRITE_MIN_REMOVED_CHARS = 40;

const keys = new WeakMap<PageDocumentJsonNode, string>();
function keyOf(node: PageDocumentJsonNode): string {
  let key = keys.get(node);
  if (key === undefined) {
    key = JSON.stringify(node);
    keys.set(node, key);
  }
  return key;
}

function cloneJson(node: PageDocumentJsonNode | PageDiffJsonNode): MutableJson {
  const out: MutableJson = { type: node.type };
  if (node.attrs) out.attrs = { ...node.attrs };
  if (node.text !== undefined) out.text = node.text;
  if (node.marks) {
    out.marks = node.marks.map((mark) => (mark.attrs ? { type: mark.type, attrs: { ...mark.attrs } } : { type: mark.type }));
  }
  if (node.content) out.content = node.content.map(cloneJson);
  return out;
}

function whole(node: PageDocumentJsonNode, change: "added" | "removed"): MutableJson {
  const json = cloneJson(node);
  json.attrs = { ...json.attrs, change };
  return json;
}

function nodeTextBetween(node: PageDocumentJsonNode | PageDiffJsonNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "markdown_inline") return typeof node.attrs?.source === "string" ? node.attrs.source : "\ufffc";
  if (LEAVES.has(node.type)) return "\ufffc";
  if (!node.content?.length) return "";
  if (TEXTBLOCKS.has(node.type)) {
    let out = "";
    for (const child of node.content) out += nodeTextBetween(child);
    return out;
  }
  const parts: string[] = [];
  for (const child of node.content) {
    const part = nodeTextBetween(child);
    if (part) parts.push(part);
  }
  return parts.join("\n");
}

function nodeTextContent(node: PageDocumentJsonNode | PageDiffJsonNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "markdown_inline") return typeof node.attrs?.source === "string" ? node.attrs.source : "";
  if (node.type === "hard_break") return "\n";
  if (!node.content?.length) return "";
  let out = "";
  for (const child of node.content) out += nodeTextContent(child);
  return out;
}

/** Reader-facing plain text of a diff JSON node, excluding `deleted` spans unless the whole node is removed. */
export function pageDiffNodePlainText(node: PageDiffJsonNode, options?: { readonly includeDeleted?: boolean }): string {
  const includeDeleted = options?.includeDeleted ?? false;
  const walk = (current: PageDiffJsonNode): string => {
    if (current.diffSeparator || (!includeDeleted && (current.attrs?.change === "removed" ||
      current.marks?.some((mark) => mark.type === "deleted")))) return "";
    if (current.type === "text") return current.text ?? "";
    if (current.type === "markdown_inline") return typeof current.attrs?.source === "string" ? current.attrs.source : "";
    if (current.type === "hard_break") return " ";
    if (!current.content?.length) return "";
    if (TEXTBLOCKS.has(current.type)) {
      let out = "";
      for (const child of current.content) out += walk(child);
      return out;
    }
    const parts: string[] = [];
    for (const child of current.content) {
      const part = walk(child).trim();
      if (part) parts.push(part);
    }
    return parts.join("\n");
  };
  return walk(node).trim();
}

const bags = new WeakMap<PageDocumentJsonNode, Map<string, number>>();
function bagOf(node: PageDocumentJsonNode): Map<string, number> {
  let bag = bags.get(node);
  if (!bag) {
    bag = bagOfText(nodeTextBetween(node));
    bags.set(node, bag);
  }
  return bag;
}

function bagOfText(text: string): Map<string, number> {
  const bag = new Map<string, number>();
  for (const match of text.matchAll(WORD)) {
    if (match[0].trim()) bag.set(match[0], (bag.get(match[0]) ?? 0) + 1);
  }
  return bag;
}

function sharedBagCounts(
  x: Map<string, number>,
  y: Map<string, number>,
): { both: number; shared: number; minLen: number } {
  let shared = 0;
  let inA = 0;
  let inB = 0;
  for (const [word, count] of x) {
    inA += count;
    shared += Math.min(count, y.get(word) ?? 0);
  }
  for (const count of y.values()) inB += count;
  return { both: inA + inB ? (2 * shared) / (inA + inB) : 1, shared, minLen: Math.min(inA, inB) };
}

function sharedWords(a: PageDocumentJsonNode, b: PageDocumentJsonNode): { both: number; shared: number; minLen: number } {
  return sharedBagCounts(bagOf(a), bagOf(b));
}

function related(was: PageDocumentJsonNode, is: PageDocumentJsonNode): number {
  if (was.type === is.type && was.type === "table_row") {
    const name = nodeTextContent(was.content?.[0]).trim();
    if (name && name === nodeTextContent(is.content?.[0]).trim()) return 1;
  }
  const shared = sharedWords(was, is);
  if (!pageDiffWordShareMeetsHalf(shared.shared, shared.minLen)) return 0;
  if (was.type === is.type && WORDED.has(was.type)) return mergeWords(was, is)?.alike ?? 0;
  return Math.max(shared.both, Number.EPSILON);
}

function align(
  removed: readonly PageDocumentJsonNode[],
  added: readonly PageDocumentJsonNode[],
): Array<[number, number]> {
  if (!pageDiffAlignBudgetOk(removed.length, added.length)) return [];
  const width = added.length + 1;
  const best = new Float64Array((removed.length + 1) * width);
  const like = new Float64Array(removed.length * added.length);
  for (let i = removed.length - 1; i >= 0; i--) {
    for (let j = added.length - 1; j >= 0; j--) {
      const score = related(removed[i]!, added[j]!);
      like[i * added.length + j] = score;
      best[i * width + j] = Math.max(
        best[(i + 1) * width + j]!,
        best[i * width + j + 1]!,
        score > 0 ? score + best[(i + 1) * width + j + 1]! : 0,
      );
    }
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0, j = 0; i < removed.length && j < added.length;) {
    const score = like[i * added.length + j]!;
    if (score > 0 && best[i * width + j] === score + best[(i + 1) * width + j + 1]!) pairs.push([i++, j++]);
    else if (best[i * width + j] === best[(i + 1) * width + j]) i++;
    else j++;
  }
  return pairs;
}

interface Word { key: string; json: MutableJson; text: string }

function wordsOf(node: PageDocumentJsonNode): Word[] {
  const words: Word[] = [];
  for (const child of node.content ?? []) {
    const json = cloneJson(child);
    if (child.type !== "text") {
      words.push({ key: `\u0001${JSON.stringify(json)}`, json, text: nodeTextContent(child) || "\ufffc" });
      continue;
    }
    const marks = JSON.stringify(json.marks ?? []);
    for (const match of (child.text ?? "").matchAll(WORD)) {
      words.push({ key: `${marks}\u0002${match[0]}`, json: { ...json, text: match[0] }, text: match[0] });
    }
  }
  return words;
}

const inked = (words: readonly Word[]): number => words.reduce((sum, word) => sum + word.text.trim().length, 0);

function marked(word: Word, mark: "inserted" | "deleted"): MutableJson {
  return { ...word.json, marks: [{ type: mark }, ...(word.json.marks ?? [])] };
}

type Span = { kept: Word[] } | { taken: Word[]; put: Word[] };

interface MergedWords { content: MutableJson[]; alike: number }
const mergedWords = new WeakMap<PageDocumentJsonNode, WeakMap<PageDocumentJsonNode, MergedWords | null>>();

function mergeWords(was: PageDocumentJsonNode, is: PageDocumentJsonNode): MergedWords | null {
  let known = mergedWords.get(was);
  if (!known) mergedWords.set(was, known = new WeakMap());
  let merged = known.get(is);
  if (merged === undefined) known.set(is, merged = wordsMerged(was, is));
  return merged;
}

function wordsMerged(was: PageDocumentJsonNode, is: PageDocumentJsonNode): MergedWords | null {
  const a = wordsOf(was);
  const b = wordsOf(is);
  const oldKeys = a.map((word) => word.key);
  const newKeys = b.map((word) => word.key);
  const { prefix, suffix } = pageEditWindow(oldKeys, newKeys);
  const oldMiddle = oldKeys.slice(prefix, oldKeys.length - suffix);
  const newMiddle = newKeys.slice(prefix, newKeys.length - suffix);
  if (!pageDiffBlockWordsOk(oldMiddle.length, newMiddle.length)) return null;
  const spans: Span[] = [];
  let at = 0;
  for (const hunk of diffIndices(oldMiddle, newMiddle)) {
    const [oldStart, takenLength] = hunk.buffer1;
    const [newStart, putLength] = hunk.buffer2;
    const takenStart = prefix + oldStart;
    const putStart = prefix + newStart;
    if (putStart > at) spans.push({ kept: b.slice(at, putStart) });
    spans.push({ taken: a.slice(takenStart, takenStart + takenLength), put: b.slice(putStart, putStart + putLength) });
    at = putStart + putLength;
  }
  if (at < b.length) spans.push({ kept: b.slice(at) });
  const joined: Span[] = [];
  for (let index = 0; index < spans.length; index++) {
    const span = spans[index]!;
    const before = joined[joined.length - 1];
    const after = spans[index + 1];
    if ("kept" in span && before && "taken" in before && after && "taken" in after) {
      const size = inked(span.kept);
      const beside = (change: { taken: Word[]; put: Word[] }) => Math.max(inked(change.taken), inked(change.put));
      if (pageDiffShouldBridgeKept(size, beside(before), beside(after))) {
        before.taken.push(...span.kept, ...after.taken);
        before.put.push(...span.kept, ...after.put);
        index++;
        continue;
      }
    }
    joined.push("kept" in span ? { kept: [...span.kept] } : { taken: [...span.taken], put: [...span.put] });
  }
  const kept = joined.reduce((sum, span) => sum + ("kept" in span ? inked(span.kept) : 0), 0);
  const shorter = Math.min(inked(a), inked(b));
  if (shorter > 0 && kept / shorter < KEPT_SHARE) return null;
  const out: MutableJson[] = [];
  const push = (json: MutableJson) => {
    const last = out[out.length - 1];
    if (
      last &&
      last.type === "text" &&
      json.type === "text" &&
      JSON.stringify(last.marks ?? []) === JSON.stringify(json.marks ?? [])
    ) {
      last.text = `${last.text}${json.text}`;
    } else {
      out.push({ ...json });
    }
  };
  const blank = (word: Word | undefined) => word !== undefined && word.json.type === "text" && !word.text.trim();
  for (const span of joined) {
    if ("kept" in span) {
      for (const word of span.kept) push(word.json);
      continue;
    }
    const { taken, put } = span;
    let from = 0;
    let to = put.length;
    while (from < to && blank(put[from])) from++;
    while (to > from && blank(put[to - 1])) to--;
    for (const word of put.slice(0, from)) push(word.json);
    let start = 0;
    let end = taken.length;
    if (to > from) {
      while (start < end && blank(taken[start])) start++;
      while (end > start && blank(taken[end - 1])) end--;
    }
    const reads = (words: readonly Word[]) => words.map((word) => word.text).join("").trim();
    if (reads(taken) !== reads(put) && end > start) {
      for (const word of taken.slice(start, end)) push(marked(word, "deleted"));
      if (to > from) push({ type: "text", text: " ", diffSeparator: true });
    }
    for (const word of put.slice(from, to)) push(marked(word, "inserted"));
    for (const word of put.slice(to)) push(word.json);
  }
  const all = inked(a) + inked(b);
  return { content: out, alike: all ? Math.max((2 * kept) / all, Number.EPSILON) : 1 };
}

function allMarked(node: PageDocumentJsonNode, mark: "inserted" | "deleted"): MutableJson[] {
  return (node.content ?? []).map((child) => {
    const json = cloneJson(child);
    return { ...json, marks: [{ type: mark }, ...(json.marks ?? [])] };
  });
}

function mergePair(was: PageDocumentJsonNode, is: PageDocumentJsonNode): MutableJson[] {
  const json = cloneJson(is);
  if (was.type !== is.type && !(CELLS.has(was.type) && CELLS.has(is.type))) {
    return [whole(was, "removed"), whole(is, "added")];
  }
  if (WORDED.has(is.type)) {
    const words = was.type === is.type ? mergeWords(was, is) : null;
    if (words) return [{ ...json, attrs: { ...json.attrs, change: "edited" }, content: words.content }];
    if (CELLS.has(is.type)) {
      return [{
        ...json,
        attrs: { ...json.attrs, change: "replaced" },
        content: [...allMarked(was, "deleted"), ...allMarked(is, "inserted")],
      }];
    }
    return [whole(was, "removed"), whole(is, "added")];
  }
  if (is.type === "table_row") {
    const oldCells = was.content ?? [];
    const newCells = is.content ?? [];
    const cells: MutableJson[] = [];
    for (let index = 0; index < Math.max(oldCells.length, newCells.length); index++) {
      const old = oldCells[index];
      const now = newCells[index];
      if (old && now) cells.push(keyOf(old) === keyOf(now) ? cloneJson(now) : mergePair(old, now)[0]!);
      else cells.push(now ? whole(now, "added") : whole(old!, "removed"));
    }
    return [{ ...json, content: cells }];
  }
  if (TEXTBLOCKS.has(is.type) || LEAVES.has(is.type)) {
    return [whole(was, "removed"), whole(is, "added")];
  }
  const mergedContent = mergeChildren(was.content ?? [], is.content ?? []);
  const checkedChanged = is.type === "list_item" && was.attrs?.checked !== is.attrs?.checked;
  return [{
    ...json,
    ...(checkedChanged ? { attrs: { ...json.attrs, change: "edited" } } : {}),
    content: mergedContent,
  }];
}

function mergeChildren(
  old: readonly PageDocumentJsonNode[],
  now: readonly PageDocumentJsonNode[],
): MutableJson[] {
  const out: MutableJson[] = [];
  let kept = 0;
  for (const hunk of diffIndices(old.map(keyOf), now.map(keyOf))) {
    const [removedStart, removedLength] = hunk.buffer1;
    const [addedStart, addedLength] = hunk.buffer2;
    for (; kept < addedStart; kept++) out.push(cloneJson(now[kept]!));
    kept = addedStart + addedLength;
    const removed = old.slice(removedStart, removedStart + removedLength);
    const added = now.slice(addedStart, kept);
    let i = 0;
    let j = 0;
    const single = (untilRemoved: number, untilAdded: number) => {
      for (; i < untilRemoved; i++) out.push(whole(removed[i]!, "removed"));
      for (; j < untilAdded; j++) out.push(whole(added[j]!, "added"));
    };
    for (const [was, is] of align(removed, added)) {
      single(was, is);
      out.push(...mergePair(removed[was]!, added[is]!));
      i = was + 1;
      j = is + 1;
    }
    single(removed.length, added.length);
  }
  for (; kept < now.length; kept++) out.push(cloneJson(now[kept]!));
  return out;
}

function nodeHasChange(json: PageDiffJsonNode): boolean {
  if (json.attrs?.change) return true;
  if (json.marks?.some((mark) => mark.type === "inserted" || mark.type === "deleted")) return true;
  return json.content?.some(nodeHasChange) ?? false;
}

/** A heading as it reads now: without what was taken out of it. */
function titleOf(json: PageDiffJsonNode): string {
  if (json.diffSeparator || json.marks?.some((mark) => mark.type === "deleted")) return "";
  return json.text ?? json.content?.map(titleOf).join("") ?? "";
}

/** What changed from `before` to `after`, as one pure `pageSchema`-compatible diff JSON document. */
export function pageJsonDiff(before: PageDocumentJsonNode, after: PageDocumentJsonNode): PageJsonDiff {
  const content = mergeChildren(before.content ?? [], after.content ?? []);
  const sections: PageDocDiffSection[] = [];
  let title = "";
  let told = false;
  content.forEach((block, index) => {
    if (block.type === "heading" && block.attrs?.change !== "removed") {
      title = titleOf(block).trim();
      told = false;
    }
    if (told || !nodeHasChange(block)) return;
    told = true;
    sections.push({ title, index });
  });
  return {
    doc: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] },
    sections,
  };
}

function stripOuterChange(node: PageDiffJsonNode): PageDiffJsonNode {
  if (!node.attrs || !("change" in node.attrs)) return node;
  const { change: _removed, ...rest } = node.attrs;
  return Object.keys(rest).length > 0 ? { ...node, attrs: rest } : { ...node, attrs: undefined };
}

function wrapDoc(nodes: readonly PageDiffJsonNode[]): PageDiffJsonNode {
  return { type: "doc", content: [...nodes] };
}

function wrapList(
  list: PageDiffJsonNode,
  items: readonly PageDiffJsonNode[],
  order?: number,
): PageDiffJsonNode {
  const attrs: Record<string, unknown> = { ...list.attrs };
  delete attrs.change;
  if (list.type === "ordered_list" && typeof order === "number") {
    attrs.order = order;
  }
  return wrapDoc([{ type: list.type, attrs, content: [...items] }]);
}

function shouldPairRewriteNodes(removed: PageDiffJsonNode, added: PageDiffJsonNode): boolean {
  if (removed.type !== added.type) return false;
  const oldText = pageDiffNodePlainText(removed, { includeDeleted: true });
  const newText = pageDiffNodePlainText(added);
  if (!oldText || !newText) return false;
  const oldChars = [...oldText].length;
  const newChars = [...newText].length;
  const oldTopic = leadTopic(oldText);
  const newTopic = leadTopic(newText);
  if (topicsAlike(oldTopic, newTopic)) return true;
  const overlap = sharedBagCounts(bagOfText(oldText), bagOfText(newText));
  if (overlap.minLen >= 6 && overlap.shared / overlap.minLen >= 0.35) return true;
  return oldChars >= REWRITE_MIN_REMOVED_CHARS && newChars >= REWRITE_MIN_REMOVED_CHARS;
}

function pruneUnchangedNestedLists(node: PageDiffJsonNode): PageDiffJsonNode {
  if (!node.content?.length) return node;
  const nextContent: PageDiffJsonNode[] = [];
  for (const child of node.content) {
    if ((child.type === "bullet_list" || child.type === "ordered_list") && !child.attrs?.change) {
      const changedItems = (child.content ?? [])
        .filter(nodeHasChange)
        .map(pruneUnchangedNestedLists);
      if (changedItems.length > 0) {
        nextContent.push({ ...child, content: changedItems });
      }
      continue;
    }
    nextContent.push(pruneUnchangedNestedLists(child));
  }
  return { ...node, content: nextContent };
}

function pruneUnchangedTableRows(table: PageDiffJsonNode): PageDiffJsonNode {
  const rows = table.content ?? [];
  if (rows.length <= 1) return stripOuterChange(table);
  const kept: PageDiffJsonNode[] = [];
  rows.forEach((row, index) => {
    if (index === 0 || nodeHasChange(row)) kept.push(row);
  });
  return { ...stripOuterChange(table), content: kept };
}

function makeEntry(
  blockId: string,
  section: string,
  kind: "added" | "changed" | "removed",
  doc: PageDiffJsonNode,
  replacedDoc?: PageDiffJsonNode,
): PageRichDiffEntry {
  const plainText = pageDiffNodePlainText(doc, { includeDeleted: kind === "removed" });
  const replacedPlainText = replacedDoc ? pageDiffNodePlainText(replacedDoc, { includeDeleted: true }) : undefined;
  return {
    blockId,
    section,
    kind,
    doc,
    ...(replacedDoc ? { replacedDoc } : {}),
    plainText,
    ...(replacedPlainText !== undefined ? { replacedPlainText } : {}),
  };
}

function extractListEntries(
  list: PageDiffJsonNode,
  blockId: string,
  section: string,
): PageRichDiffEntry[] {
  const listChange = list.attrs?.change;
  if (listChange === "added" || listChange === "removed") {
    const clean = stripOuterChange(list);
    return [makeEntry(blockId, section, listChange, wrapDoc([clean]))];
  }
  const items = list.content ?? [];
  const entries: PageRichDiffEntry[] = [];
  let order = typeof list.attrs?.order === "number" ? list.attrs.order : 1;

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const itemChange = item.attrs?.change;
    const itemOrder = order;
    if (itemChange !== "removed") order += 1;
    if (!nodeHasChange(item)) continue;

    // Adjacent [removed, added] list items inside the same list -> pair heavy rewrites cleanly.
    if (itemChange === "removed") {
      const next = items[i + 1];
      if (next && next.attrs?.change === "added" && shouldPairRewriteNodes(item, next)) {
        const nextOrder = itemOrder;
        order += 1;
        i += 1;
        entries.push(
          makeEntry(
            blockId,
            section,
            "changed",
            wrapList(list, [stripOuterChange(next)], nextOrder),
            wrapList(list, [stripOuterChange(item)], itemOrder),
          ),
        );
        continue;
      }
      entries.push(makeEntry(blockId, section, "removed", wrapList(list, [stripOuterChange(item)], itemOrder)));
      continue;
    }

    if (itemChange === "added") {
      // Group contiguous standalone added list items into one clean list card.
      const batch: PageDiffJsonNode[] = [stripOuterChange(item)];
      while (i + 1 < items.length && items[i + 1]?.attrs?.change === "added") {
        i += 1;
        order += 1;
        batch.push(stripOuterChange(items[i]!));
      }
      entries.push(makeEntry(blockId, section, "added", wrapList(list, batch, itemOrder)));
      continue;
    }

    // Aligned list_item whose inner paragraph was heavily rewritten: content = [removedP, addedP].
    const children = item.content ?? [];
    if (
      children.length === 2 &&
      children[0]?.attrs?.change === "removed" &&
      children[1]?.attrs?.change === "added" &&
      children[0].type === children[1].type
    ) {
      const afterItem: PageDiffJsonNode = { ...stripOuterChange(item), content: [stripOuterChange(children[1])] };
      const beforeItem: PageDiffJsonNode = { ...stripOuterChange(item), content: [stripOuterChange(children[0])] };
      entries.push(
        makeEntry(
          blockId,
          section,
          "changed",
          wrapList(list, [afterItem], itemOrder),
          wrapList(list, [beforeItem], itemOrder),
        ),
      );
      continue;
    }

    entries.push(makeEntry(blockId, section, "changed", wrapList(list, [pruneUnchangedNestedLists(item)], itemOrder)));
  }

  return entries;
}

/**
 * Collapses same-section pure moves (identical removed + added blocks) and pairs cross-hunk
 * heavy rewrites within the same section.
 */
function reconcileSectionMoves(entries: readonly PageRichDiffEntry[]): PageRichDiffEntry[] {
  const removedIndices: number[] = [];
  const addedIndices: number[] = [];
  const identical = new Map<string, number[]>();
  const identity = (entry: PageRichDiffEntry) => JSON.stringify([entry.blockId, entry.doc]);
  entries.forEach((entry, index) => {
    if (entry.kind === "removed") removedIndices.push(index);
    if (entry.kind !== "added") return;
    addedIndices.push(index);
    const key = identity(entry);
    const matches = identical.get(key) ?? [];
    matches.push(index);
    identical.set(key, matches);
  });
  const suppressed = new Set<number>();
  for (const index of removedIndices) {
    const matched = identical.get(identity(entries[index]!))?.pop();
    if (matched === undefined) continue;
    suppressed.add(index);
    suppressed.add(matched);
  }

  // Use the same pair budget as structural alignment. Pure moves above cost only a linear pass.
  const rewriteAdded = new Map<number, PageRichDiffEntry>();
  const candidates = addedIndices.filter((index) => !suppressed.has(index));
  const remaining = removedIndices.filter((index) => !suppressed.has(index));
  if (!pageDiffAlignBudgetOk(remaining.length, candidates.length)) {
    return entries.filter((_, index) => !suppressed.has(index));
  }
  for (const i of remaining) {
    const removed = entries[i]!;
    const removedRoot = removed.doc.content?.[0];
    if (!removedRoot) continue;
    let bestIndex = -1;
    let bestScore = 0;
    for (const j of candidates) {
      const added = entries[j]!;
      if (rewriteAdded.has(j) || added.blockId !== removed.blockId) continue;
      const addedRoot = added.doc.content?.[0];
      if (!addedRoot || addedRoot.type !== removedRoot.type) continue;
      const sameTopic = topicsAlike(leadTopic(removed.plainText), leadTopic(added.plainText));
      const overlap = sharedBagCounts(bagOf(removedRoot as PageDocumentJsonNode), bagOf(addedRoot as PageDocumentJsonNode));
      const share = overlap.minLen > 0 ? overlap.shared / overlap.minLen : 0;
      const qualifies = overlap.minLen >= 6 && (share >= 0.5 || (sameTopic && share >= 0.35));
      if (!qualifies) continue;
      const score = share + (sameTopic ? 0.1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = j;
      }
    }
    if (bestIndex >= 0) {
      const added = entries[bestIndex]!;
      suppressed.add(i);
      rewriteAdded.set(
        bestIndex,
        makeEntry(added.blockId, added.section, "changed", added.doc, removed.doc),
      );
    }
  }

  const out: PageRichDiffEntry[] = [];
  entries.forEach((entry, index) => {
    if (suppressed.has(index)) return;
    out.push(rewriteAdded.get(index) ?? entry);
  });
  return out;
}

/**
 * Extracts scannable, section-scoped rich-text diff entries between two Markdown revisions of a page.
 * Preserves full `pageSchema` structure (bold, inline code, links, lists, tables, code blocks,
 * blockquotes, headings) with zero ProseMirror runtime dependency.
 */
export function pageRichDiffBlocks(beforeMarkdown: string, afterMarkdown: string): PageRichDiffEntry[] {
  if (beforeMarkdown === afterMarkdown) return [];
  const beforeDoc = markdownToPageJson(beforeMarkdown);
  const afterDoc = markdownToPageJson(afterMarkdown);
  const { doc } = pageJsonDiff(beforeDoc, afterDoc);
  const blocks = doc.content ?? [];

  // Section IDs come from the same Markdown headings as the editable slice. Rendered
  // link labels and deleted words must never generate a different target.
  const headings = pageBlocks(afterMarkdown).filter((block) => block.depth > 0);
  const oldHeadings = pageBlocks(beforeMarkdown).filter((block) => block.depth > 0);
  let nextHeading = 0;
  let oldHeading = 0;
  let blockId = "";
  let section = "";
  const rawEntries: PageRichDiffEntry[] = [];
  let pendingAddedHeading: { readonly blockId: string; readonly section: string; readonly node: PageDiffJsonNode; readonly startCount: number } | null = null;

  const addReplacement = (previous: PageDiffJsonNode, current: PageDiffJsonNode) => {
    rawEntries.push(makeEntry(blockId, section, "changed",
      wrapDoc([stripOuterChange(current)]), wrapDoc([stripOuterChange(previous)])));
  };

  const flushPendingAddedHeading = () => {
    if (!pendingAddedHeading) return;
    if (rawEntries.length === pendingAddedHeading.startCount) {
      // Only emit a newly added heading if its section had no other changed body blocks.
      rawEntries.push(
        makeEntry(
          pendingAddedHeading.blockId,
          pendingAddedHeading.section,
          "added",
          wrapDoc([stripOuterChange(pendingAddedHeading.node)]),
        ),
      );
    }
    pendingAddedHeading = null;
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    const change = block.attrs?.change;

    if (block.type === "heading") {
      const previous = change !== "added" ? oldHeadings[oldHeading++] : undefined;
      flushPendingAddedHeading();
      if (change !== "removed") {
        section = titleOf(block).trim();
        blockId = headings[nextHeading++]?.id ?? "";
        if (change === "edited") {
          rawEntries.push(makeEntry(blockId, section, "changed", wrapDoc([stripOuterChange(block)])));
        } else if (change === "added") {
          pendingAddedHeading = { blockId, section, node: block, startCount: rawEntries.length };
        }
        continue;
      }
      // Removed heading: if followed immediately by an added heading, pair as a heading rewrite.
      const next = blocks[i + 1];
      if (next && next.type === "heading" && next.attrs?.change === "added") {
        section = titleOf(next).trim();
        blockId = headings[nextHeading++]?.id ?? "";
        i += 1;
        addReplacement(block, next);
        continue;
      }
      section = titleOf(block).trim();
      blockId = previous?.id ?? "";
      rawEntries.push(makeEntry(blockId, section, "removed", wrapDoc([stripOuterChange(block)])));
      continue;
    }

    if (!nodeHasChange(block)) continue;

    if (block.type === "bullet_list" || block.type === "ordered_list") {
      // When a heavy rewrite inside a short list pushed total list overlap below 50%,
      // `pageJsonDiff` emits `[removed list, added list]`; diff their items directly so
      // untouched sibling bullets stay omitted and only changed items appear.
      if (change === "removed") {
        const next = blocks[i + 1];
        if (next && next.type === block.type && next.attrs?.change === "added") {
          i += 1;
          const oldItems = (block.content ?? []) as PageDocumentJsonNode[];
          const newItems = (next.content ?? []) as PageDocumentJsonNode[];
          const mergedList: PageDiffJsonNode = {
            ...stripOuterChange(next),
            content: mergeChildren(oldItems, newItems),
          };
          rawEntries.push(...extractListEntries(mergedList, blockId, section));
          continue;
        }
      }
      rawEntries.push(...extractListEntries(block, blockId, section));
      continue;
    }

    if (block.type === "table") {
      if (change === "added" || change === "removed") {
        rawEntries.push(makeEntry(blockId, section, change, wrapDoc([stripOuterChange(block)])));
      } else {
        rawEntries.push(makeEntry(blockId, section, "changed", wrapDoc([pruneUnchangedTableRows(block)])));
      }
      continue;
    }

    if (change === "removed") {
      const next = blocks[i + 1];
      if (next && next.attrs?.change === "added" && shouldPairRewriteNodes(block, next)) {
        i += 1;
        addReplacement(block, next);
        continue;
      }
      rawEntries.push(makeEntry(blockId, section, "removed", wrapDoc([stripOuterChange(block)])));
      continue;
    }

    if (change === "added") {
      rawEntries.push(makeEntry(blockId, section, "added", wrapDoc([stripOuterChange(block)])));
      continue;
    }

    rawEntries.push(makeEntry(blockId, section, "changed", wrapDoc([stripOuterChange(block)])));
  }

  flushPendingAddedHeading();
  return reconcileSectionMoves(rawEntries);
}
