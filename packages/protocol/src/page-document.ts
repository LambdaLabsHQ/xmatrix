import {
  canSerializeTopLevelBlocksIndependently as mbtCanSerializeTopLevelBlocksIndependently,
  computePageSourceTextSpans,
  pageDocBlockAtIndex,
  pageDocBlockKey,
  pageDocBuildWordHunkChangesJson,
  pageDocDropAllUnprotectedEscapes,
  pageDocDropPlainEscapes,
  pageDocIsMarkupEscapeAt,
  pageDocIsOffsetProtected,
  pageDocLineRunsFlat,
  pageDocMergeWordHunksFlat,
  pageDocOriginalOffsets,
  pageDocPreprocessUnescapeLines,
  pageDocProtectedInlineSpansFlat,
  pageDocRemovedTextFromTokens,
  pageDocRunAllowsLocal,
  pageDocSpanStarts,
  pageDocTrimCommonStringSpan,
  planPageDocHunksFlat,
  planPreserveLiveEmptyParagraphs,
} from "#mbt/page_presence_contracts";
import { trimAsciiSpacesEnd, trimTrailingNewlines } from "@xmatrix/core-mbt";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { decodeString } from "micromark-util-decode-string";
import { diffIndices } from "node-diff3";
import { Fragment, Schema, type Mark, type Node as DocNode } from "prosemirror-model";
import { markdownToPageJson } from "./page-document-ast.js";
import { pageBlocks } from "./page-markdown.js";

export * from "./document-passage.js";
export * from "./page-blame.js";
export * from "./page-doc-diff.js";

/**
 * Only the page session and the page editor load this module (the
 * `@xmatrix/protocol/page-document` export): the document model stays out
 * of every other client's startup.
 */

/**
 * A page as a structured document (docs/design/pages-live-document.md §4.1).
 * People type markdown into it; Agents, revisions and git keep markdown. The schema
 * holds exactly what GFM markdown carries, and anything else in a page's
 * markdown is kept verbatim in a `markdown` node, so markdown → document →
 * markdown loses nothing. Converting a page once yields its canonical
 * markdown, and converting canonical markdown is the identity.
 */
export const pageSchema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
    heading: {
      group: "block", content: "inline*", defining: true, attrs: { level: { default: 1 } },
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
    blockquote: { group: "block", content: "block+", defining: true, parseDOM: [{ tag: "blockquote" }],
      toDOM: () => ["blockquote", 0] },
    code_block: {
      group: "block", content: "text*", marks: "", code: true, defining: true,
      attrs: { language: { default: "" } },
      parseDOM: [{ tag: "pre", preserveWhitespace: "full" }],
      toDOM: (node) => ["pre", { "data-language": node.attrs.language || null }, ["code", 0]],
    },
    horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
    bullet_list: {
      group: "block", content: "list_item+", attrs: { tight: { default: true } },
      parseDOM: [{ tag: "ul" }], toDOM: () => ["ul", 0],
    },
    ordered_list: {
      group: "block", content: "list_item+", attrs: { order: { default: 1 }, tight: { default: true } },
      parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ order: Number((dom as HTMLElement).getAttribute("start") ?? 1) }) }],
      toDOM: (node) => ["ol", node.attrs.order === 1 ? {} : { start: node.attrs.order }, 0],
    },
    list_item: {
      content: "paragraph block*", defining: true,
      /** null for a plain item; true or false for a task list item. */
      attrs: { checked: { default: null } },
      parseDOM: [{ tag: "li" }],
      toDOM: (node) => ["li", node.attrs.checked === null ? {} : { "data-checked": String(node.attrs.checked) }, 0],
    },
    table: {
      group: "block", content: "table_row+", isolating: true, tableRole: "table",
      parseDOM: [{ tag: "table" }], toDOM: () => ["table", ["tbody", 0]],
    },
    table_row: { content: "(table_header | table_cell)+", tableRole: "row", parseDOM: [{ tag: "tr" }],
      toDOM: () => ["tr", 0] },
    table_header: {
      content: "inline*", isolating: true, tableRole: "header_cell", attrs: cellAttrs(),
      parseDOM: [{ tag: "th" }], toDOM: (node) => ["th", cellDom(node), 0],
    },
    table_cell: {
      content: "inline*", isolating: true, tableRole: "cell", attrs: cellAttrs(),
      parseDOM: [{ tag: "td" }], toDOM: (node) => ["td", cellDom(node), 0],
    },
    /** Markdown the schema does not model (HTML, footnotes, …), kept verbatim. */
    markdown: {
      group: "block", content: "text*", marks: "", code: true, defining: true,
      parseDOM: [{ tag: "pre[data-markdown]", preserveWhitespace: "full" }],
      toDOM: () => ["pre", { "data-markdown": "" }, 0],
    },
    text: { group: "inline" },
    image: {
      group: "inline", inline: true, draggable: true,
      attrs: { src: {}, alt: { default: "" }, title: { default: null } },
      parseDOM: [{ tag: "img[src]", getAttrs: (dom) => {
        const src = (dom as HTMLElement).getAttribute("src") ?? "";
        // A file on someone's machine is no image a page can show: images reach a page by being pasted into it.
        if (/^(?:file|blob):/iu.test(src)) return false;
        return { src, alt: (dom as HTMLElement).getAttribute("alt") ?? "", title: (dom as HTMLElement).getAttribute("title") };
      } }],
      toDOM: (node) => ["img", { src: node.attrs.src, alt: node.attrs.alt, title: node.attrs.title }],
    },
    hard_break: {
      group: "inline",
      inline: true,
      selectable: false,
      parseDOM: [{
        tag: "br",
        // Ignore a lone browser-inserted trailing `<br>` at the very end of a
        // textblock (e.g. Chromium `SelectAll + insertText` next to a
        // `contentEditable=false` decoration widget). Genuine `Shift+Enter`
        // hard breaks inside ProseMirror always precede text or
        // `<br class="ProseMirror-trailingBreak">`.
        getAttrs: (dom) => ((dom as HTMLElement).nextSibling ? null : false),
      }],
      toDOM: () => ["br"],
    },
    /** Inline markdown the schema does not model (inline HTML, footnote references), kept verbatim. */
    markdown_inline: {
      group: "inline", inline: true, atom: true, attrs: { source: {} },
      parseDOM: [{ tag: "code[data-markdown]", getAttrs: (dom) => ({ source: (dom as HTMLElement).textContent ?? "" }) }],
      toDOM: (node) => ["code", { "data-markdown": "" }, node.attrs.source],
    },
  },
  marks: {
    link: {
      attrs: { href: {}, title: { default: null } }, inclusive: false,
      parseDOM: [{ tag: "a[href]", getAttrs: (dom) => ({ href: (dom as HTMLElement).getAttribute("href"),
        title: (dom as HTMLElement).getAttribute("title") }) }],
      toDOM: (mark) => ["a", { href: mark.attrs.href, title: mark.attrs.title, rel: "noreferrer" }, 0],
    },
    strong: { parseDOM: [{ tag: "strong" }, { tag: "b" }], toDOM: () => ["strong", 0] },
    em: { parseDOM: [{ tag: "em" }, { tag: "i" }], toDOM: () => ["em", 0] },
    strike: { parseDOM: [{ tag: "s" }, { tag: "del" }], toDOM: () => ["s", 0] },
    code: { parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
  },
});

function cellAttrs() {
  // colspan/rowspan/colwidth are what table editing expects; markdown tables never span.
  return { align: { default: null }, colspan: { default: 1 }, rowspan: { default: 1 }, colwidth: { default: null } };
}

function cellDom(node: DocNode): Record<string, string> {
  return node.attrs.align ? { style: `text-align: ${node.attrs.align}` } : {};
}

/** The parser consumes LF. Map its boundaries back to the original UTF-16 input. */
function originalOffsets(markdown: string) {
  if (!markdown.includes("\r\n")) return (offset: number) => offset;
  const offsets = pageDocOriginalOffsets(markdown);
  return (offset: number) => offsets[offset] ?? -1;
}

const SOURCE_CHAR_REF_RE = /&(?:#(?:[xX][0-9a-fA-F]{1,6}|\d{1,7})|[a-zA-Z0-9]{1,31});/gu;

/**
 * Each inline position owns a half-open span in the original Markdown.
 * A decoded character reference or an inline atom can cover several units.
 * Structural positions have no source (-1). The same map drives blame and
 * both directions of editor comment selections.
 */
export function markdownToPageDocSources(markdown: string) {
  const original = originalOffsets(markdown);
  const spans: number[] = [];
  const json = markdownToPageJson(markdown, {
    onSourceAtom(node) {
      const from = node.position?.start?.offset ?? 0;
      spans.push(from, node.position?.end?.offset ?? from);
    },
    onSourceText(source, node, text, fenced) {
      const start = node.position?.start?.offset ?? 0;
      const end = node.position?.end?.offset ?? start;
      let refMapJson = "{}";
      if (node.type === "text") {
        const slice = source.slice(start, end);
        if (slice.includes("&")) {
          const refMap: Record<string, string> = {};
          for (const m of slice.matchAll(SOURCE_CHAR_REF_RE)) {
            const raw = m[0]!;
            if (!(raw in refMap)) refMap[raw] = decodeString(raw);
          }
          refMapJson = JSON.stringify(refMap);
        }
      }
      const computed = computePageSourceTextSpans(source, node.type, start, end, text, fenced, refMapJson);
      for (let i = 0; i < computed.length; i += 1) spans.push(computed[i]!);
    },
  });
  const doc = pageSchema.nodeFromJSON(json);
  const sources = new Int32Array(doc.content.size + 1).fill(-1);
  const ends = new Int32Array(sources.length).fill(-1);
  let next = 0;
  doc.descendants((node, pos) => {
    if (node.isInline) {
      for (let at = pos; at < pos + node.nodeSize && next < spans.length; at++) {
        sources[at] = original(spans[next++]!);
        ends[at] = original(spans[next++]!);
      }
    }
    return true;
  });
  return { doc, sources, ends };
}

/** The document a page's markdown describes. */
export function markdownToPageDoc(markdown: string): DocNode {
  return pageSchema.nodeFromJSON(markdownToPageJson(markdown));
}

function isEmptyParagraphNode(node: DocNode): boolean {
  return node.type === pageSchema.nodes.paragraph && node.content.size === 0;
}

/**
 * Markdown cannot represent empty paragraphs (`<p></p>`), so projecting edited
 * Markdown back into a live ProseMirror/Yjs document strips blank lines a human
 * opened with Enter while waiting to type or dictate.
 */
export function preserveLiveEmptyParagraphs(before: DocNode, target: DocNode): DocNode {
  let beforeHasContent = false;
  let beforeHasEmpty = false;
  for (let i = 0; i < before.childCount; i += 1) {
    if (isEmptyParagraphNode(before.child(i))) beforeHasEmpty = true;
    else beforeHasContent = true;
  }
  if (!beforeHasContent || !beforeHasEmpty) return target;

  let targetHasContent = false;
  for (let i = 0; i < target.childCount; i += 1) {
    if (!isEmptyParagraphNode(target.child(i))) {
      targetHasContent = true;
      break;
    }
  }
  if (!targetHasContent) return target;

  const beforeEmpty: boolean[] = [];
  const beforeKeys: string[] = [];
  for (let i = 0; i < before.childCount; i += 1) {
    const child = before.child(i);
    const empty = isEmptyParagraphNode(child);
    beforeEmpty.push(empty);
    beforeKeys.push(empty ? "" : docBlockKey(child));
  }
  const targetEmpty: boolean[] = [];
  const targetKeys: string[] = [];
  for (let i = 0; i < target.childCount; i += 1) {
    const child = target.child(i);
    const empty = isEmptyParagraphNode(child);
    targetEmpty.push(empty);
    targetKeys.push(empty ? "" : docBlockKey(child));
  }
  const plan = planPreserveLiveEmptyParagraphs(beforeEmpty, targetEmpty, beforeKeys, targetKeys);
  const children: DocNode[] = [];
  for (let i = 0; i < plan.length; i += 1) {
    const op = plan[i]!;
    if (op >= 0) children.push(target.child(op));
    else if (op === -1_000_000_000) children.push(pageSchema.nodes.paragraph!.create());
    else children.push(before.child(-op - 1));
  }
  const result = pageSchema.topNodeType.create(target.attrs, Fragment.fromArray(children));
  return result.eq(target) ? target : result;
}

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  depth?: number;
  ordered?: boolean | null;
  start?: number | null;
  spread?: boolean | null;
  checked?: boolean | null;
  lang?: string | null;
  meta?: string | null;
  url?: string;
  title?: string | null;
  alt?: string | null;
  align?: Array<"left" | "right" | "center" | null> | null;
}

function inlineChildren(node: DocNode): MdNode[] {
  // Marks become nested phrasing nodes; neighbours that share an outer mark share its node.
  const out: MdNode[] = [];
  const stack: Array<{ mark: Mark; node: MdNode }> = [];
  const append = (child: MdNode) => (stack.length ? stack[stack.length - 1]!.node.children! : out).push(child);
  const children: Array<{ readonly child: DocNode; readonly marks: readonly Mark[] }> = [];
  node.forEach((child) => {
    const seenMarkTypes = new Set<string>();
    const marks = child.marks.filter((mark) => {
      if (mark.type.name === "code" || seenMarkTypes.has(mark.type.name)) return false;
      seenMarkTypes.add(mark.type.name);
      return true;
    });
    children.push({ child, marks });
  });

  const markRunLength = (startIndex: number, target: Mark): number => {
    let run = 1;
    while (
      startIndex + run < children.length &&
      children[startIndex + run]!.marks.some((candidate) => candidate.eq(target))
    ) {
      run += 1;
    }
    return run;
  };

  for (let index = 0; index < children.length; index += 1) {
    const { child, marks } = children[index]!;
    let keep = 0;
    while (keep < stack.length && marks.some((mark) => mark.eq(stack[keep]!.mark))) {
      keep += 1;
    }
    stack.length = keep;
    const opening = marks
      .filter((mark) => !stack.some((entry) => entry.mark.eq(mark)))
      .map((mark, order) => ({ mark, order, run: markRunLength(index, mark) }))
      .sort((a, b) => (b.run !== a.run ? b.run - a.run : a.order - b.order));
    for (const { mark } of opening) {
      const wrapper: MdNode = mark.type.name === "link"
        ? { type: "link", url: mark.attrs.href as string, title: (mark.attrs.title as string | null) ?? null, children: [] }
        : { type: mark.type.name === "strong" ? "strong" : mark.type.name === "em" ? "emphasis" : "delete", children: [] };
      append(wrapper);
      stack.push({ mark, node: wrapper });
    }
    if (child.isText) {
      const code = child.marks.some((mark) => mark.type.name === "code");
      append(code ? { type: "inlineCode", value: child.text! } : { type: "text", value: child.text! });
    } else if (child.type.name === "hard_break") {
      append({ type: "break" });
    } else if (child.type.name === "image") {
      append({ type: "image", url: child.attrs.src as string, alt: child.attrs.alt as string,
        title: (child.attrs.title as string | null) ?? null });
    } else if (child.type.name === "markdown_inline") {
      append({ type: "html", value: child.attrs.source as string });
    }
  }
  return out;
}

/**
 * Leading and trailing spaces of a line of text mean nothing in markdown
 * (the serializer would otherwise spell them as `&#x20;`): a space typed at
 * the end of a paragraph is not part of what the page says.
 */
function trimmed(children: MdNode[]): MdNode[] {
  const out = [...children];
  // A trailing hard break at the end of a paragraph or heading has no following
  // line in CommonMark and would serialize as a literal trailing backslash.
  while (out.length > 0 && out.at(-1)?.type === "break") out.pop();
  const first = out[0];
  const last = out.at(-1);
  if (first?.type === "text") first.value = first.value!.replace(/^[ \t]+/u, "");
  if (last?.type === "text") last.value = trimAsciiSpacesEnd(last.value!);
  return out.filter((child) => child.type !== "text" || child.value);
}

function mdBlocks(node: DocNode): MdNode[] {
  const out: MdNode[] = [];
  node.forEach((child) => {
    const block = mdBlock(child);
    if (block) out.push(block);
  });
  return out;
}

function mdBlock(node: DocNode): MdNode | null {
  switch (node.type.name) {
    case "paragraph": return { type: "paragraph", children: trimmed(inlineChildren(node)) };
    case "heading": return { type: "heading", depth: node.attrs.level as number, children: trimmed(inlineChildren(node)) };
    case "horizontal_rule": return { type: "thematicBreak" };
    case "blockquote": return { type: "blockquote", children: mdBlocks(node) };
    case "code_block": {
      const [lang, ...meta] = String(node.attrs.language ?? "").split(" ");
      return { type: "code", lang: lang || null, meta: meta.join(" ") || null, value: node.textContent };
    }
    case "markdown": return { type: "html", value: node.textContent };
    case "bullet_list":
    case "ordered_list": {
      const tight = node.attrs.tight as boolean;
      const children: MdNode[] = [];
      node.forEach((item) => children.push({ type: "listItem", spread: !tight,
        checked: (item.attrs.checked as boolean | null) ?? null, children: mdBlocks(item) }));
      return node.type.name === "ordered_list"
        ? { type: "list", ordered: true, start: node.attrs.order as number, spread: !tight, children }
        : { type: "list", ordered: false, spread: !tight, children };
    }
    case "table": {
      const rows: MdNode[] = [];
      const align: Array<"left" | "right" | "center" | null> = [];
      node.forEach((row, _offset, rowIndex) => {
        const cells: MdNode[] = [];
        row.forEach((cell, _cellOffset, column) => {
          if (rowIndex === 0) align[column] = (cell.attrs.align as "left" | "right" | "center" | null) ?? null;
          cells.push({ type: "tableCell", children: trimmed(inlineChildren(cell)) });
        });
        rows.push({ type: "tableRow", children: cells });
      });
      return { type: "table", align, children: rows };
    }
    default: return null;
  }
}

interface LineRun { start: number; end: number; doc?: DocNode; local?: boolean; spans?: number[] }

function lineRuns(lines: string[]): LineRun[] {
  const flat = pageDocLineRunsFlat(lines);
  const runs: LineRun[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    runs.push({ start: flat[i]!, end: flat[i + 1]! });
  }
  return runs;
}

function tidy(markdown: string, doc: DocNode): string {
  const lines = markdown.split("\n");
  const runs = lineRuns(lines);
  const { lines: quick, hadEscapes } = unescape(lines, runs, null);
  const joined = quick.join("\n");
  if (!hadEscapes || markdownToPageDoc(joined).eq(doc)) return joined;
  const whole = markdown.split("\n");
  return unescape(whole, lineRuns(whole), doc).lines.join("\n");
}

function unescape(rawLines: string[], runs: LineRun[], doc: DocNode | null): { lines: string[]; hadEscapes: boolean } {
  const pre = pageDocPreprocessUnescapeLines(rawLines);
  const lines = pre.lines;
  const escaped = pre.escaped_indices;
  if (escaped.length === 0) return { lines, hadEscapes: false };
  const source = doc ? [...lines] : null;
  if (!doc) {
    for (const run of runs) {
      if (run.end - run.start <= 8 || !pageDocRunAllowsLocal(lines, run.start, run.end)) continue;
      run.local = true;
      run.spans = pageDocSpanStarts(lines, run.start, run.end);
    }
  }
  const same = (index: number, run: LineRun, line: string) => {
    if (source && doc) {
      return markdownToPageDoc([...source.slice(0, index), line, ...source.slice(index + 1)].join("\n")).eq(doc);
    }
    if (run.local && run.spans && pageDocBlockKey(lines[index]!) === pageDocBlockKey(line)) {
      const start = run.spans[index]!;
      let end = index + 1;
      while (end < run.end && run.spans[end] === start) end++;
      if (end - start < run.end - run.start) {
        const localBefore = markdownToPageDoc(lines.slice(start, end).join("\n"));
        const localAfter = markdownToPageDoc([...lines.slice(start, index), line, ...lines.slice(index + 1, end)].join("\n"));
        if (localAfter.eq(localBefore)) return true;
      }
    }
    const before = run.doc ??= markdownToPageDoc(lines.slice(run.start, run.end).join("\n"));
    return markdownToPageDoc([...lines.slice(run.start, index), line, ...lines.slice(index + 1, run.end)].join("\n"))
      .eq(before);
  };
  for (const index of escaped) {
    const run = runs.find((candidate) => candidate.start <= index && index < candidate.end)!;
    const line = pageDocDropPlainEscapes(lines[index]!);
    const bare = pageDocDropAllUnprotectedEscapes(line);
    if (line === bare || same(index, run, bare)) { lines[index] = bare; continue; }
    let current = line;
    for (let at = current.indexOf("\\"); at >= 0; at = current.indexOf("\\", at + 1)) {
      const spans = pageDocProtectedInlineSpansFlat(current);
      if (pageDocIsOffsetProtected(spans, at)) continue;
      if (!pageDocIsMarkupEscapeAt(current, at)) continue;
      const candidate = current.slice(0, at) + current.slice(at + 1);
      if (same(index, run, candidate)) current = candidate;
      else at++;
    }
    lines[index] = current;
  }
  return { lines, hadEscapes: true };
}

const TO_MARKDOWN_OPTIONS: NonNullable<Parameters<typeof toMarkdown>[1]> = {
  bullet: "-",
  emphasis: "*",
  strong: "*",
  fence: "`",
  rule: "-",
  listItemIndent: "one",
  incrementListMarker: true,
  setext: false,
  extensions: [
    gfmToMarkdown({ tablePipeAlign: false }),
    { unsafe: [{ character: "$", inConstruct: "phrasing" }] },
  ],
};

const pageDocMarkdownCache = new WeakMap<DocNode, string>();
const pageTopBlockTidyCache = new WeakMap<DocNode, string>();

function canSerializeTopLevelBlocksIndependently(doc: DocNode): boolean {
  if (doc.childCount < 2) return false;
  const typeNames: string[] = [];
  for (let i = 0; i < doc.childCount; i += 1) {
    typeNames.push(doc.child(i).type.name);
  }
  return mbtCanSerializeTopLevelBlocksIndependently(typeNames);
}

function serializeTopLevelBlockTidy(child: DocNode): string {
  const cached = pageTopBlockTidyCache.get(child);
  if (cached !== undefined) return cached;
  const block = mdBlock(child);
  if (!block) {
    pageTopBlockTidyCache.set(child, "");
    return "";
  }
  const raw = trimTrailingNewlines(toMarkdown({ type: "root", children: [block] } as never, TO_MARKDOWN_OPTIONS));
  const tidied = raw.trim()
    ? tidy(raw, pageSchema.topNodeType.create(null, Fragment.from(child)))
    : "";
  pageTopBlockTidyCache.set(child, tidied);
  return tidied;
}

/** A page document's canonical markdown. */
export function pageDocToMarkdown(doc: DocNode): string {
  const cached = pageDocMarkdownCache.get(doc);
  if (cached !== undefined) return cached;
  let result: string;
  if (canSerializeTopLevelBlocksIndependently(doc)) {
    const parts: string[] = [];
    for (let i = 0; i < doc.childCount; i += 1) {
      parts.push(serializeTopLevelBlockTidy(doc.child(i)));
    }
    const joined = trimTrailingNewlines(parts.join("\n\n"));
    result = joined.trim() ? `${joined}\n` : "";
  } else {
    const root = { type: "root", children: mdBlocks(doc) };
    const trimmedText = trimTrailingNewlines(toMarkdown(root as never, TO_MARKDOWN_OPTIONS));
    result = trimmedText.trim() ? `${tidy(trimmedText, doc)}\n` : "";
  }
  pageDocMarkdownCache.set(doc, result);
  return result;
}

/** A page's markdown in canonical form, as the editor saves it. */
export function canonicalPageMarkdown(markdown: string): string {
  return pageDocToMarkdown(markdownToPageDoc(markdown));
}

/**
 * Block ids whose section differs between two versions of a page, compared as
 * documents so a change of markdown style is no change. Only a section whose
 * text differs is put in canonical form: the sections a revision left alone,
 * most of a long page, are never parsed. `canonical` may memoize across calls,
 * and the caller may yield in it between expensive parses.
 */
export async function pageChangedDocBlocksAsync(before: string, after: string,
  canonical: (markdown: string) => Promise<string>): Promise<string[]> {
  const changed: string[] = [];
  for (const { id, old, section } of pageDocBlockChanges(before, after)) {
    if (old === undefined || section === undefined || await canonical(old) !== await canonical(section)) changed.push(id);
  }
  return changed;
}

function* pageDocBlockChanges(before: string, after: string):
  Generator<{ id: string; old?: string; section?: string }> {
  const sections = (markdown: string) => new Map(pageBlocks(markdown)
    .map((block) => [block.id, markdown.slice(block.start, block.end)]));
  const a = sections(before);
  const b = sections(after);
  for (const [id, section] of b) {
    const old = a.get(id);
    if (old !== section) yield { id, old, section };
  }
  for (const id of a.keys()) if (!b.has(id)) yield { id };
}

/** A page's sections as its document holds them: top-level headings, with the ids `pageBlocks` gives. */
export interface PageDocBlock { id: string; title: string; depth: number; pos: number }

const headingSlugs = new WeakMap<DocNode, { base: string; title: string } | null>();
const docBlocksCache = new WeakMap<DocNode, readonly PageDocBlock[]>();

function cachedPageDocBlocks(doc: DocNode): readonly PageDocBlock[] {
  const cached = docBlocksCache.get(doc);
  if (cached) return cached;
  const blocks: PageDocBlock[] = [];
  const seen = new Map<string, number>();
  doc.forEach((node, pos) => {
    if (node.type.name !== "heading") return;
    let heading = headingSlugs.get(node);
    if (heading === undefined) {
      // The heading's own markdown line, so its id is the one pageBlocks reads from the page's markdown.
      const block = pageBlocks(pageDocToMarkdown(pageSchema.topNodeType.create(null, node)))[0];
      heading = block?.id ? { base: block.id, title: block.title } : null;
      headingSlugs.set(node, heading);
    }
    if (!heading) return; // An empty heading is no section.
    const count = seen.get(heading.base) ?? 0;
    seen.set(heading.base, count + 1);
    blocks.push({ id: count ? `${heading.base}-${count}` : heading.base, title: heading.title,
      depth: node.attrs.level as number, pos });
  });
  docBlocksCache.set(doc, blocks);
  return blocks;
}

export function pageDocBlocks(doc: DocNode): PageDocBlock[] {
  return cachedPageDocBlocks(doc).slice();
}

/** The section a document position is in, or '' before the first heading. */
export function pageDocBlockAt(doc: DocNode, pos: number): string {
  const blocks = cachedPageDocBlocks(doc);
  const idx = pageDocBlockAtIndex(blocks.map((b) => b.pos), pos);
  return idx >= 0 ? blocks[idx]!.id : "";
}

/**
 * What differs between two documents, in the second one's positions: text and
 * blocks that are new, and what was taken out, at where it was. Text taken out
 * of a line keeps the space that parted it from the words beside it, so it
 * reads as it did drawn back in at `at`. A suggestion's changes are told this
 * way (`pageDocHunks`); two versions of a page are compared by `pageDocDiff`.
 */
export type PageDocChange =
  | { kind: "added"; from: number; to: number; block: boolean }
  | { kind: "removed"; at: number; text: string; block: boolean };

/** At most this many changes are drawn; past it the page has been rewritten, and the first ones say so. */
const MAX_DOC_CHANGES = 300;
/** Word diffs inside one run of changed blocks stay bounded. */
const MAX_WORD_DIFF_TOKENS = 4_000;

interface DocUnit { node: DocNode; pos: number; where: string }
interface DocToken { key: string; text: string; from: number; to: number; separator: boolean }

const docBlockKeys = new WeakMap<DocNode, string>();
function docBlockKey(node: DocNode): string {
  let key = docBlockKeys.get(node);
  if (key === undefined) {
    key = JSON.stringify(node.toJSON());
    docBlockKeys.set(node, key);
  }
  return key;
}

function unitKey(unit: DocUnit): string {
  return `${unit.where}\u0000${docBlockKey(unit.node)}`;
}

/** The document's textblocks and leaf blocks, in order, each tagged by its structural path. */
function docUnits(doc: DocNode): DocUnit[] {
  const units: DocUnit[] = [];
  const walk = (node: DocNode, pos: number, path: string) => {
    node.forEach((child, offset) => {
      const at = pos + offset;
      const where = `${path}/${child.type.name}${child.attrs.level ?? ""}${child.attrs.checked === undefined ? ""
        : `:${String(child.attrs.checked)}`}`;
      if (child.isTextblock || child.isLeaf) {
        units.push({ node: child, pos: at, where });
      } else {
        walk(child, at + 1, where);
      }
    });
  };
  walk(doc, 0, "");
  return units;
}

const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}\p{M}_]+|\s+|\S/gu;

/** A run of blocks as words: each block opens with a separator at its content's start. */
function unitTokens(units: readonly DocUnit[]): DocToken[] {
  const tokens: DocToken[] = [];
  for (const unit of units) {
    const start = unit.node.isLeaf ? unit.pos : unit.pos + 1;
    tokens.push({ key: `\u0000${unit.node.type.name}`, text: "\n", from: start, to: start, separator: true });
    if (unit.node.isLeaf) {
      tokens.push({ key: `\u0001${docBlockKey(unit.node)}`, text: unit.node.textContent || "",
        from: unit.pos, to: unit.pos + unit.node.nodeSize, separator: false });
      continue;
    }
    unit.node.forEach((child, offset) => {
      const at = start + offset;
      if (!child.isText) {
        tokens.push({ key: `\u0001${docBlockKey(child)}`, text: child.textContent,
          from: at, to: at + child.nodeSize, separator: false });
        return;
      }
      const marks = child.marks.map((mark) => `${mark.type.name}${JSON.stringify(mark.attrs)}`).join(",");
      for (const match of child.text!.matchAll(WORD)) {
        tokens.push({ key: `${marks}\u0002${match[0]}`, text: match[0], from: at + match.index!,
          to: at + match.index! + match[0].length, separator: false });
      }
    });
  }
  return tokens;
}

/** Text that is not in the document, as it read: runs of space as one, and a space at its edge kept. */
function removedText(tokens: readonly DocToken[]): string {
  return pageDocRemovedTextFromTokens(tokens.map((token) => token.text));
}

function wordHunksFlat(a: readonly DocToken[], b: readonly DocToken[]): number[] {
  const aAll = a.map((t) => t.key);
  const bAll = b.map((t) => t.key);
  const { prefix, suffix } = pageDocTrimCommonStringSpan(aAll, bAll);
  if (prefix === a.length && prefix === b.length) return [];
  const aKeys = aAll.slice(prefix, a.length - suffix);
  const bKeys = bAll.slice(prefix, b.length - suffix);
  const rawFlat: number[] = [];
  for (const hunk of diffIndices(aKeys, bKeys)) {
    rawFlat.push(hunk.buffer1[0], hunk.buffer1[1], hunk.buffer2[0], hunk.buffer2[1]);
  }
  return pageDocMergeWordHunksFlat(
    rawFlat,
    prefix,
    b.map((t) => t.separator),
    b.map((t) => t.text),
  );
}

function trimCommonUnitSpan(old: readonly DocUnit[], now: readonly DocUnit[]): { prefix: number; suffix: number } {
  const minLen = Math.min(old.length, now.length);
  let prefix = 0;
  while (prefix < minLen && old[prefix]!.where === now[prefix]!.where && old[prefix]!.node.eq(now[prefix]!.node)) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    prefix + suffix < minLen
    && old[old.length - 1 - suffix]!.where === now[now.length - 1 - suffix]!.where
    && old[old.length - 1 - suffix]!.node.eq(now[now.length - 1 - suffix]!.node)
  ) {
    suffix += 1;
  }
  return { prefix, suffix };
}

export function pageDocChanges(before: DocNode, after: DocNode): PageDocChange[] {
  if (before === after || before.eq(after)) return [];
  const changes: PageDocChange[] = [];
  const old = docUnits(before);
  const now = docUnits(after);
  const { prefix, suffix } = trimCommonUnitSpan(old, now);
  if (prefix === old.length && prefix === now.length) return [];
  const oldMid = old.slice(prefix, old.length - suffix);
  const nowMid = now.slice(prefix, now.length - suffix);
  const blockGap = (index: number): number => index > 0 ? now[index - 1]!.pos + now[index - 1]!.node.nodeSize
    : now[0]?.pos ?? 0;
  for (const hunk of diffIndices(oldMid.map(unitKey), nowMid.map(unitKey))) {
    const [removedStart, removedLength] = hunk.buffer1;
    const [addedStart, addedLength] = hunk.buffer2;
    const removed = oldMid.slice(removedStart, removedStart + removedLength);
    const added = nowMid.slice(addedStart, addedStart + addedLength);
    if (!added.length) {
      const text = removedText(unitTokens(removed)).trim();
      if (text) changes.push({ kind: "removed", at: blockGap(prefix + addedStart), text, block: true });
      continue;
    }
    const blocks = () => {
      for (const unit of added) changes.push({ kind: "added", from: unit.pos, to: unit.pos + unit.node.nodeSize, block: true });
    };
    if (!removed.length) { blocks(); continue; }
    const a = unitTokens(removed);
    const b = unitTokens(added);
    if (a.length + b.length > MAX_WORD_DIFF_TOKENS) {
      blocks();
      continue;
    }
    const beforeCount = changes.length;
    const mergedFlat = wordHunksFlat(a, b);
    const wordChanges = JSON.parse(
      pageDocBuildWordHunkChangesJson(
        a.map((t) => t.text),
        b.map((t) => t.text),
        b.map((t) => t.from),
        b.map((t) => t.to),
        b.map((t) => t.separator),
        mergedFlat,
      ),
    ) as PageDocChange[];
    for (const c of wordChanges) changes.push(c);
    // The blocks changed only in kind or place, as a paragraph that became a list item.
    if (changes.length === beforeCount) blocks();
  }
  return changes.slice(0, MAX_DOC_CHANGES);
}

/**
 * What is known about each inline position of `before` (`known[pos]`, -1 for nothing), carried to the same
 * text in `after`: blocks that did not change keep it whole, and within the blocks that did, the words that
 * stayed keep it. What `after` added is -1. Lets who wrote what, known for a revision, be read on the page
 * as it is now, with what is being written since.
 */
export function carryPageDocKnown(before: DocNode, known: Int32Array, after: DocNode): Int32Array {
  const out = new Int32Array(after.content.size + 1).fill(-1);
  const copy = (from: number, to: number, length: number) => {
    for (let at = 0; at < length; at++) out[to + at] = known[from + at] ?? -1;
  };
  const old = docUnits(before);
  const now = docUnits(after);
  let oldUnit = 0;
  let newUnit = 0;
  const keepUnits = (until: number) => {
    for (; oldUnit < until; oldUnit++, newUnit++) copy(old[oldUnit]!.pos, now[newUnit]!.pos, old[oldUnit]!.node.nodeSize);
  };
  const { prefix, suffix } = trimCommonUnitSpan(old, now);
  keepUnits(prefix);
  const oldMid = old.slice(prefix, old.length - suffix);
  const nowMid = now.slice(prefix, now.length - suffix);
  for (const hunk of diffIndices(oldMid.map(unitKey), nowMid.map(unitKey))) {
    keepUnits(prefix + hunk.buffer1[0]);
    const removed = oldMid.slice(hunk.buffer1[0], hunk.buffer1[0] + hunk.buffer1[1]);
    const added = nowMid.slice(hunk.buffer2[0], hunk.buffer2[0] + hunk.buffer2[1]);
    oldUnit = prefix + hunk.buffer1[0] + hunk.buffer1[1];
    newUnit = prefix + hunk.buffer2[0] + hunk.buffer2[1];
    if (!removed.length || !added.length) continue;
    const a = unitTokens(removed);
    const b = unitTokens(added);
    if (a.length + b.length > MAX_WORD_DIFF_TOKENS * 5) continue;
    let oldToken = 0;
    let newToken = 0;
    const keepTokens = (until: number) => {
      for (; oldToken < until; oldToken++, newToken++) copy(a[oldToken]!.from, b[newToken]!.from, a[oldToken]!.to - a[oldToken]!.from);
    };
    for (const words of diffIndices(a.map((token) => token.key), b.map((token) => token.key))) {
      keepTokens(words.buffer1[0]);
      oldToken = words.buffer1[0] + words.buffer1[1];
      newToken = words.buffer2[0] + words.buffer2[1];
    }
    keepTokens(a.length);
  }
  keepUnits(old.length);
  return out;
}

/**
 * A suggestion against the document as it is now, as the changes a person
 * takes or leaves one at a time (pages-live-document.md §4.2). Each replaces a
 * run of whole top-level blocks of the document with the suggested blocks, so
 * taking one is always a well-formed edit, whatever was typed meanwhile.
 * `changes` say what it does word by word, in the document's positions: text it
 * takes out is `added` (in the document, not the suggestion) and text it puts
 * in is `removed` (in the suggestion, not the document).
 */
export interface PageDocHunk {
  from: number;
  to: number;
  content: Fragment;
  changes: PageDocChange[];
}

/** At most this many changes are offered one by one; past it the suggestion is a rewrite. */
const MAX_DOC_HUNKS = 200;

export function pageDocHunks(doc: DocNode, suggested: DocNode): PageDocHunk[] {
  if (doc === suggested || doc.eq(suggested)) return [];
  const docCount = doc.childCount;
  const sugCount = suggested.childCount;
  const minCount = Math.min(docCount, sugCount);
  let prefix = 0;
  let prefixPos = 0;
  while (prefix < minCount && doc.child(prefix).eq(suggested.child(prefix))) {
    prefixPos += doc.child(prefix).nodeSize;
    prefix += 1;
  }
  if (prefix === docCount && prefix === sugCount) return [];
  let suffix = 0;
  while (
    prefix + suffix < minCount
    && doc.child(docCount - 1 - suffix).eq(suggested.child(sugCount - 1 - suffix))
  ) {
    suffix += 1;
  }

  const now: Array<{ node: DocNode; pos: number; key: string }> = [];
  let pos = prefixPos;
  for (let i = prefix; i < docCount - suffix; i += 1) {
    const child = doc.child(i);
    now.push({ node: child, pos, key: docBlockKey(child) });
    pos += child.nodeSize;
  }
  const next: Array<{ node: DocNode; pos: number; key: string }> = [];
  for (let i = prefix; i < sugCount - suffix; i += 1) {
    const child = suggested.child(i);
    next.push({ node: child, pos: 0, key: docBlockKey(child) });
  }

  const rawHunksFlat: number[] = [];
  for (const hunk of diffIndices(now.map((block) => block.key), next.map((block) => block.key))) {
    rawHunksFlat.push(hunk.buffer1[0], hunk.buffer1[1], hunk.buffer2[0], hunk.buffer2[1]);
  }
  const planned = planPageDocHunksFlat(
    rawHunksFlat,
    now.map((b) => b.pos),
    now.map((b) => b.node.nodeSize),
    prefixPos,
    MAX_DOC_HUNKS,
  );
  const hunks: PageDocHunk[] = [];
  for (let i = 0; i + 4 < planned.length; i += 5) {
    const takenStart = planned[i]!;
    const takenLen = planned[i + 1]!;
    const putStart = planned[i + 2]!;
    const putLen = planned[i + 3]!;
    const at = planned[i + 4]!;
    const taken = now.slice(takenStart, takenStart + takenLen);
    const put = next.slice(putStart, putStart + putLen);
    const last = taken[taken.length - 1];
    const from = taken[0]?.pos ?? at;
    const to = last ? last.pos + last.node.nodeSize : from;
    const changes = pageDocChanges(pageSchema.topNodeType.create(null, put.map((block) => block.node)),
      pageSchema.topNodeType.create(null, taken.map((block) => block.node)))
      .map((change) => change.kind === "added" ? { ...change, from: change.from + from, to: change.to + from }
        : { ...change, at: change.at + from });
    hunks.push({ from, to, content: Fragment.fromArray(put.map((block) => block.node)), changes });
  }
  return hunks;
}
