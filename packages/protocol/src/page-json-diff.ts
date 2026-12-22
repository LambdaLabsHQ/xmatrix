import {
  pageDiffAlignBudgetOk,
  pageDiffBlockWordsOk,
  pageDiffShouldBridgeKept,
  pageDiffWordShareMeetsHalf,
} from "@xmatrix/core-mbt";
import {
  alignFromScoresMbt,
  diffKeyIndicesMbt,
  extractDiffSectionsJsonMbt,
  extractRichDiffRawJsonMbt,
  finalizeWordMergeJsonMbt,
  finishRichDiffReconcileJsonMbt,
  pageDiffNodePlainTextJsonMbt,
  prepareWordMergeJsonMbt,
  sharedWordsStatsJsonMbt,
} from "#mbt/page_diff_cards";
import {
  markdownToPageJson,
  type PageDocumentJsonNode,
  type PageDocumentMarkSpec,
} from "./page-document-ast.js";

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
 * preserving full `pageSchema` structure rather than flattening to plain text.
 */
export interface PageRichDiffEntry {
  readonly blockId: string;
  readonly section: string;
  readonly kind: "added" | "changed" | "removed";
  readonly doc: PageDiffJsonNode;
  readonly replacedDoc?: PageDiffJsonNode;
  readonly plainText: string;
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

const WORDED = new Set(["paragraph", "heading", "table_cell", "table_header"]);
const CELLS = new Set(["table_cell", "table_header"]);
const TEXTBLOCKS = new Set(["paragraph", "heading", "code_block", "table_cell", "table_header", "markdown"]);
const LEAVES = new Set(["text", "image", "hard_break", "horizontal_rule", "markdown_inline"]);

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

function allMarked(node: PageDocumentJsonNode, mark: "inserted" | "deleted"): MutableJson[] {
  return (node.content ?? []).map((child) => {
    const json = cloneJson(child);
    return { ...json, marks: [{ type: mark }, ...(json.marks ?? [])] };
  });
}

/** Reader-facing plain text of a diff JSON node, excluding `deleted` spans unless the whole node is removed. */
/** @testonly */
export function pageDiffNodePlainText(node: PageDiffJsonNode, options?: { readonly includeDeleted?: boolean }): string {
  return pageDiffNodePlainTextJsonMbt(JSON.stringify(node), options?.includeDeleted ?? false);
}

interface MergedWords { content: MutableJson[]; alike: number }
const mergedWordsCache = new WeakMap<PageDocumentJsonNode, WeakMap<PageDocumentJsonNode, MergedWords | null>>();

function mergeWords(was: PageDocumentJsonNode, is: PageDocumentJsonNode): MergedWords | null {
  let known = mergedWordsCache.get(was);
  if (!known) mergedWordsCache.set(was, known = new WeakMap());
  let merged = known.get(is);
  if (merged !== undefined) return merged;

  const wasJson = keyOf(was);
  const isJson = keyOf(is);
  const prep = prepareWordMergeJsonMbt(wasJson, isJson);
  if (!pageDiffBlockWordsOk(prep.old_middle_len, prep.new_middle_len)) {
    known.set(is, null);
    return null;
  }

  const bridgeIndices: number[] = [];
  const bridgeDecisions: boolean[] = [];
  let prevTakenInk = -1;
  let prevPutInk = -1;
  for (let i = 0; i < prep.span_is_kept.length; i += 1) {
    if (!prep.span_is_kept[i]) {
      prevTakenInk = prep.span_taken_ink[i]!;
      prevPutInk = prep.span_put_ink[i]!;
    } else if (prevTakenInk >= 0 && i + 1 < prep.span_is_kept.length && !prep.span_is_kept[i + 1]) {
      const keptInk = prep.span_kept_ink[i]!;
      const beforeMaxInk = Math.max(prevTakenInk, prevPutInk);
      const afterTakenInk = prep.span_taken_ink[i + 1]!;
      const afterPutInk = prep.span_put_ink[i + 1]!;
      const afterMaxInk = Math.max(afterTakenInk, afterPutInk);
      const bridge = pageDiffShouldBridgeKept(keptInk, beforeMaxInk, afterMaxInk);
      bridgeIndices.push(i);
      bridgeDecisions.push(bridge);
      if (bridge) {
        prevTakenInk += keptInk + afterTakenInk;
        prevPutInk += keptInk + afterPutInk;
        i += 1;
      } else {
        prevTakenInk = -1;
        prevPutInk = -1;
      }
    } else {
      prevTakenInk = -1;
      prevPutInk = -1;
    }
  }

  const finalized = finalizeWordMergeJsonMbt(wasJson, isJson, bridgeIndices, bridgeDecisions);
  merged = finalized
    ? { content: JSON.parse(finalized.content_json) as MutableJson[], alike: finalized.alike }
    : null;
  known.set(is, merged);
  return merged;
}

function related(was: PageDocumentJsonNode, is: PageDocumentJsonNode): number {
  const stats = sharedWordsStatsJsonMbt(keyOf(was), keyOf(is));
  if (stats.is_matching_table_row) return 1;
  if (!pageDiffWordShareMeetsHalf(stats.shared, stats.min_len)) return 0;
  if (stats.same_worded_type) return mergeWords(was, is)?.alike ?? 0;
  return Math.max(stats.both, Number.EPSILON);
}

function align(
  removed: readonly PageDocumentJsonNode[],
  added: readonly PageDocumentJsonNode[],
): Array<[number, number]> {
  if (!pageDiffAlignBudgetOk(removed.length, added.length)) return [];
  const scores: number[] = [];
  for (let i = 0; i < removed.length; i += 1) {
    for (let j = 0; j < added.length; j += 1) {
      scores.push(related(removed[i]!, added[j]!));
    }
  }
  return alignFromScoresMbt(removed.length, added.length, scores).map((p) => [p.removed_index, p.added_index]);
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
    for (let index = 0; index < Math.max(oldCells.length, newCells.length); index += 1) {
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
  for (const hunk of diffKeyIndicesMbt(old.map(keyOf), now.map(keyOf))) {
    for (; kept < hunk.start2; kept += 1) out.push(cloneJson(now[kept]!));
    kept = hunk.start2 + hunk.len2;
    const removed = old.slice(hunk.start1, hunk.start1 + hunk.len1);
    const added = now.slice(hunk.start2, kept);
    let i = 0;
    let j = 0;
    const single = (untilRemoved: number, untilAdded: number) => {
      for (; i < untilRemoved; i += 1) out.push(whole(removed[i]!, "removed"));
      for (; j < untilAdded; j += 1) out.push(whole(added[j]!, "added"));
    };
    for (const [was, is] of align(removed, added)) {
      single(was, is);
      out.push(...mergePair(removed[was]!, added[is]!));
      i = was + 1;
      j = is + 1;
    }
    single(removed.length, added.length);
  }
  for (; kept < now.length; kept += 1) out.push(cloneJson(now[kept]!));
  return out;
}

/** What changed from `before` to `after`, as one pure `pageSchema`-compatible diff JSON document. */
export function pageJsonDiff(before: PageDocumentJsonNode, after: PageDocumentJsonNode): PageJsonDiff {
  const content = mergeChildren(before.content ?? [], after.content ?? []);
  const sections = extractDiffSectionsJsonMbt(JSON.stringify(content)).map((s) => ({
    title: s.title,
    index: s.index,
  }));
  return {
    doc: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] },
    sections,
  };
}

/**
 * Extracts scannable, section-scoped rich-text diff entries between two Markdown revisions of a page.
 * Preserves full `pageSchema` structure with zero ProseMirror runtime dependency.
 */
export function pageRichDiffBlocks(beforeMarkdown: string, afterMarkdown: string): PageRichDiffEntry[] {
  if (beforeMarkdown === afterMarkdown) return [];
  const beforeDoc = markdownToPageJson(beforeMarkdown);
  const afterDoc = markdownToPageJson(afterMarkdown);
  const { doc } = pageJsonDiff(beforeDoc, afterDoc);
  const plan = extractRichDiffRawJsonMbt(JSON.stringify(doc), beforeMarkdown, afterMarkdown);
  const allowPairing = pageDiffAlignBudgetOk(plan.remaining_count, plan.candidate_count);
  const finalJson = finishRichDiffReconcileJsonMbt(plan.plan_json, allowPairing);
  return JSON.parse(finalJson) as PageRichDiffEntry[];
}
