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
  const offsets = new Int32Array(markdown.length + 1);
  let next = 0;
  for (let i = 0; i <= markdown.length; i++) {
    offsets[next++] = i;
    if (markdown[i] === "\r" && markdown[i + 1] === "\n") i++;
  }
  return (offset: number) => offsets[offset] ?? -1;
}

/**
 * Each inline position owns a half-open span in the original Markdown.
 * A decoded character reference or an inline atom can cover several units.
 * Structural positions have no source (-1). The same map drives blame and
 * both directions of editor comment selections.
 */
export function markdownToPageDocSources(markdown: string) {
  const original = originalOffsets(markdown);
  const spans: number[] = [];
  const reference = /&(?:#(?:[xX][0-9a-fA-F]{1,6}|\d{1,7})|[a-zA-Z0-9]{1,31});/y;
  const json = markdownToPageJson(markdown, {
    onSourceAtom(node) {
      const from = node.position?.start?.offset ?? 0;
      spans.push(from, node.position?.end?.offset ?? from);
    },
    onSourceText(source, node, text, fenced) {
      let at = node.position?.start?.offset ?? 0;
      const end = node.position?.end?.offset ?? at;
      if (fenced && /^ {0,3}(?:`{3,}|~{3,})/u.test(source.slice(at, end))) at = source.indexOf("\n", at) + 1 || end;
      if (node.type === "inlineCode") {
        while (at < end && source[at] === "`") at++;
        // CommonMark strips one padding space on both sides of nonblank code.
        const last = source.slice(at, end).replace(/`+$/u, "");
        if (last.length === text.length + 2 && /^[ \n]/u.test(last) && /[ \n]$/u.test(last)) at++;
      }
      for (let i = 0; i < text.length; i++) {
        if (node.type === "text" && source[at] === "&") {
          reference.lastIndex = at;
          const raw = reference.exec(source)?.[0];
          if (raw && at + raw.length <= end) {
            const decoded = decodeString(raw);
            if (decoded !== raw && text.startsWith(decoded, i)) {
              for (let unit = 0; unit < decoded.length; unit++) spans.push(at, at + raw.length);
              i += decoded.length - 1;
              at += raw.length;
              continue;
            }
          }
        }
        // Mark delimiters, escapes and continuation prefixes have no glyph.
        while (at < end && source[at] !== text[i]) at++;
        if (at === end) spans.push(-1, -1);
        else {
          spans.push(at, at + 1);
          at++;
        }
      }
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
 * opened with Enter while waiting to type or dictate. Preserves:
 * 1. trailing empty paragraphs whenever both `before` and `target` have non-empty content;
 * 2. leading/interior empty paragraphs sitting inside unchanged prefix/suffix block runs.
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

  let bEnd = before.childCount;
  while (bEnd > 0 && isEmptyParagraphNode(before.child(bEnd - 1))) bEnd -= 1;
  const trailingEmpty = before.childCount - bEnd;

  let tEnd = target.childCount;
  while (tEnd > 0 && isEmptyParagraphNode(target.child(tEnd - 1))) tEnd -= 1;
  const targetTrailingEmpty = target.childCount - tEnd;

  const leading: DocNode[] = [];
  let bStart = 0;
  let tStart = 0;
  while (bStart < bEnd && tStart < tEnd) {
    const bNode = before.child(bStart);
    if (isEmptyParagraphNode(bNode)) {
      if (isEmptyParagraphNode(target.child(tStart))) tStart += 1;
      leading.push(bNode);
      bStart += 1;
      continue;
    }
    if (bNode.eq(target.child(tStart))) {
      leading.push(target.child(tStart));
      bStart += 1;
      tStart += 1;
    } else {
      break;
    }
  }
  while (bStart < bEnd && isEmptyParagraphNode(before.child(bStart))) {
    if (tStart < tEnd && isEmptyParagraphNode(target.child(tStart))) tStart += 1;
    leading.push(before.child(bStart));
    bStart += 1;
  }

  const trailingRev: DocNode[] = [];
  while (bEnd > bStart && tEnd > tStart) {
    const bNode = before.child(bEnd - 1);
    if (isEmptyParagraphNode(bNode)) {
      if (isEmptyParagraphNode(target.child(tEnd - 1))) tEnd -= 1;
      trailingRev.push(bNode);
      bEnd -= 1;
      continue;
    }
    if (bNode.eq(target.child(tEnd - 1))) {
      trailingRev.push(target.child(tEnd - 1));
      bEnd -= 1;
      tEnd -= 1;
    } else {
      break;
    }
  }
  while (bEnd > bStart && isEmptyParagraphNode(before.child(bEnd - 1))) {
    if (tEnd > tStart && isEmptyParagraphNode(target.child(tEnd - 1))) tEnd -= 1;
    trailingRev.push(before.child(bEnd - 1));
    bEnd -= 1;
  }

  const children: DocNode[] = [...leading];
  for (let i = tStart; i < tEnd; i += 1) {
    children.push(target.child(i));
  }
  for (let i = trailingRev.length - 1; i >= 0; i -= 1) {
    children.push(trailingRev[i]!);
  }
  const finalTrailingEmpty = Math.max(trailingEmpty, targetTrailingEmpty);
  for (let i = 0; i < finalTrailingEmpty; i += 1) {
    children.push(pageSchema.nodes.paragraph!.create());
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

const FENCE_LINE = /^\s*(`{3,}|~{3,})/u;
const MATH_FENCE_LINE = /^\s*\$\$\s*$/u;
const SINGLE_LINE_MATH_BLOCK = /^\s*\$\$[^$][\s\S]*\$\$\s*$/u;
const TABLE_DELIMITER = /^(\s*(?:>\s*)*)\|((?:\s*:?-+:?\s*\|)+)\s*$/u;

/**
 * The serializer escapes every character that could ever be markup. Agents
 * and people read this markdown, so an escape stays only on lines where
 * dropping it would change the document, and delimiter rows read `---`.
 *
 * An escape of a character that cannot start markup is dropped without a
 * parse, except inside inline code, where the backslash is text. What remains
 * of a line is tried once inside its own block. A tight list is a single run,
 * so the block is one item rather than the whole page. A run that holds a
 * fence or a link definition, or a line whose block marker would change, is
 * still judged against the whole run. Only a line whose escapes disagree is
 * taken one character at a time. The joined lines are checked once against
 * the document already in hand. A mismatch checks each remaining line against
 * that same document.
 */
function tidy(markdown: string, doc: DocNode): string {
  const lines = markdown.split("\n");
  const runs = lineRuns(lines);
  const { lines: quick, hadEscapes } = unescape(lines, runs, null);
  const joined = quick.join("\n");
  if (!hadEscapes || markdownToPageDoc(joined).eq(doc)) return joined;
  const whole = markdown.split("\n");
  return unescape(whole, lineRuns(whole), doc).lines.join("\n");
}

interface LineRun { start: number; end: number; doc?: DocNode; local?: boolean; spans?: Uint32Array }

/**
 * An escaped character that can begin markdown markup. A backslash stays,
 * including inside a Windows path. Parentheses, periods and the other
 * punctuation below are text wherever they stand, so their escape is dropped
 * without parsing the line.
 */
const MARKUP_ESCAPE = /\\[*_<>`#[\]|\\$-]/u;
const PLAIN_ESCAPED = new Set("!\"%&'()+,./:;=?@^_{}~".split(""));

/** Runs of lines between blank lines outside code/math fences; a fence stays in one run. */
function lineRuns(lines: string[]): LineRun[] {
  const runs: LineRun[] = [];
  let fence: string | null = null;
  let inMathFence = false;
  let start = 0;
  for (let index = 0; index <= lines.length; index++) {
    const line = lines[index];
    const marker = line === undefined || inMathFence ? undefined : FENCE_LINE.exec(line)?.[1];
    if (marker) {
      if (fence === null) fence = marker[0]!;
      else if (marker[0] === fence) fence = null;
    } else if (fence === null && line !== undefined && MATH_FENCE_LINE.test(line)) {
      inMathFence = !inMathFence;
    }
    if (line === undefined || (fence === null && !inMathFence && !line.trim())) {
      if (index > start) runs.push({ start, end: index });
      start = index + 1;
    }
  }
  return runs;
}

/**
 * Returns `[start, end)` ranges of inline code spans and inline math spans on
 * `line` whose internal backslashes are literal content rather than Markdown escapes.
 */
function protectedInlineSpans(line: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let at = 0;
  while (at < line.length) {
    if (line[at] === "\\") {
      at += 2;
      continue;
    }
    if (line[at] === "`") {
      let endTicks = at;
      while (endTicks < line.length && line[endTicks] === "`") endTicks += 1;
      const ticks = line.slice(at, endTicks);
      const close = line.indexOf(ticks, endTicks);
      if (close >= 0) {
        spans.push([at, close + ticks.length]);
        at = close + ticks.length;
        continue;
      }
      at = endTicks;
      continue;
    }
    if (line[at] === "$") {
      const isDouble = line[at + 1] === "$" && line[at + 2] !== "$";
      const delimLen = isDouble ? 2 : 1;
      if (!isDouble && line[at + 1] === "$") {
        while (at < line.length && line[at] === "$") at += 1;
        continue;
      }
      let cursor = at + delimLen;
      let backslashes = 0;
      let foundEnd = -1;
      while (cursor < line.length) {
        if (line[cursor] === "$" && backslashes % 2 === 0) {
          if (isDouble) {
            if (line[cursor + 1] === "$" && line[cursor + 2] !== "$") {
              foundEnd = cursor + 2;
              break;
            }
          } else {
            foundEnd = cursor + 1;
            break;
          }
        }
        backslashes = line[cursor] === "\\" ? backslashes + 1 : 0;
        cursor += 1;
      }
      if (foundEnd > at + delimLen) {
        spans.push([at, foundEnd]);
        at = foundEnd;
        continue;
      }
    }
    at += 1;
  }
  return spans;
}

function isOffsetProtected(spans: readonly [number, number][], offset: number): boolean {
  for (const [start, end] of spans) {
    if (offset >= start && offset < end) return true;
    if (start > offset) break;
  }
  return false;
}

function stripUnprotectedEscapes(line: string, shouldDrop: (character: string) => boolean): string {
  const spans = protectedInlineSpans(line);
  let out = "";
  for (let at = 0; at < line.length; at++) {
    const character = line[at + 1];
    if (!isOffsetProtected(spans, at) && line[at] === "\\" && character && shouldDrop(character)) {
      out += character;
      at++;
      continue;
    }
    out += line[at];
  }
  return out;
}

/**
 * The line with escapes of non-markup characters removed outside inline code and math.
 * Inside code or math the backslash is literal content (`\.`, `\{`, `\;`), so it stays.
 */
function dropPlainEscapes(line: string): string {
  return stripUnprotectedEscapes(line, (ch) => PLAIN_ESCAPED.has(ch));
}

function dropAllUnprotectedEscapes(line: string): string {
  return stripUnprotectedEscapes(line, (ch) => /[!-/:-@[-`{-~]/u.test(ch));
}

/** The block marker a line would be parsed as. Two lines with the same key stay in one block. */
function blockKey(line: string): string {
  const match = /^( {0,3})(#{1,6} |[-*+] |\d{1,9}[.)] |>|`{3,}|~{3,})/u.exec(line);
  if (match) return match[0];
  return line.trim() ? "text" : "blank";
}

/**
 * A run may be judged one block at a time when nothing in it can change a
 * different block: a fence, or a link or footnote definition.
 */
function runAllowsLocal(lines: string[], run: LineRun): boolean {
  for (let index = run.start; index < run.end; index++) {
    const line = lines[index]!;
    if (FENCE_LINE.test(line) || MATH_FENCE_LINE.test(line)) return false;
    if (/^ {0,3}(?:\[[^\]]+\]|\[\^[^\]]+\])\s*:/u.test(line)) return false;
  }
  return true;
}

/** Start index of each line's top-level block. A tight list item is its own block. */
function spanStarts(lines: string[], run: LineRun): Uint32Array {
  const starts = new Uint32Array(run.end);
  const boundary = /^(?:#{1,6} |[-*+] |\d{1,9}[.)] )/u;
  let start = run.start;
  for (let index = run.start; index < run.end; index++) {
    if (index > run.start && boundary.test(lines[index]!)) start = index;
    starts[index] = start;
  }
  return starts;
}

/**
 * Tidies delimiter rows and drops escapes that leave the document unchanged.
 * A line is tried whole first. `doc` judges it against that document;
 * otherwise it is judged inside its own block, falling back to its run.
 */
function unescape(lines: string[], runs: LineRun[], doc: DocNode | null): { lines: string[]; hadEscapes: boolean } {
  let fence: string | null = null;
  let inMathFence = false;
  const escaped: number[] = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const marker = inMathFence ? undefined : FENCE_LINE.exec(line)?.[1];
    if (marker) {
      if (fence === null) fence = marker[0]!;
      else if (marker[0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    if (MATH_FENCE_LINE.test(line)) {
      inMathFence = !inMathFence;
      continue;
    }
    if (inMathFence || SINGLE_LINE_MATH_BLOCK.test(line)) continue;
    const delimiter = TABLE_DELIMITER.exec(line);
    if (delimiter) {
      lines[index] = `${delimiter[1]}|${delimiter[2]!.split("|").slice(0, -1)
        .map((cell) => ` ${cell.trim().replace(/-+/u, "---")} `).join("|")}|`;
    } else if (/\\[!-/:-@[-`{-~]/u.test(line)) {
      escaped.push(index);
    }
  }
  if (escaped.length === 0) return { lines, hadEscapes: false };
  const source = doc ? [...lines] : null;
  if (!doc) {
    for (const run of runs) {
      if (run.end - run.start <= 8 || !runAllowsLocal(lines, run)) continue;
      run.local = true;
      run.spans = spanStarts(lines, run);
    }
  }
  const same = (index: number, run: LineRun, line: string) => {
    if (source && doc) {
      return markdownToPageDoc([...source.slice(0, index), line, ...source.slice(index + 1)].join("\n")).eq(doc);
    }
    if (run.local && run.spans && blockKey(lines[index]!) === blockKey(line)) {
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
    const line = dropPlainEscapes(lines[index]!);
    const bare = dropAllUnprotectedEscapes(line);
    if (line === bare || same(index, run, bare)) { lines[index] = bare; continue; }
    // Some remaining escapes matter: drop the others one at a time outside code/math.
    let current = line;
    for (let at = current.indexOf("\\"); at >= 0; at = current.indexOf("\\", at + 1)) {
      const spans = protectedInlineSpans(current);
      if (isOffsetProtected(spans, at)) continue;
      if (!MARKUP_ESCAPE.test(current.slice(at, at + 2))) continue;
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

function isListNodeType(name: string): boolean {
  return name === "bullet_list" || name === "ordered_list";
}

function canSerializeTopLevelBlocksIndependently(doc: DocNode): boolean {
  if (doc.childCount < 2) return false;
  let prevName = "";
  for (let i = 0; i < doc.childCount; i += 1) {
    const name = doc.child(i).type.name;
    // Raw markdown/html nodes may contain link definitions or comments; consecutive
    // lists or blockquotes use special joiners (`<!-- -->`) in mdast-util-to-markdown.
    if (name === "markdown") return false;
    if (isListNodeType(name) && isListNodeType(prevName)) return false;
    if (name === "blockquote" && prevName === "blockquote") return false;
    prevName = name;
  }
  return true;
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
  if (blocks.length === 0 || pos < blocks[0]!.pos) return "";
  let lo = 0;
  let hi = blocks.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (blocks[mid]!.pos <= pos) lo = mid;
    else hi = mid - 1;
  }
  return blocks[lo]!.id;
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
  return tokens.map((token) => token.text).join("").replace(/\s+/gu, " ");
}

/**
 * Word hunks, with hunks that only spaces keep apart joined into one, so a
 * rewritten phrase reads as one change rather than word, space, word.
 */
function wordHunks(a: readonly DocToken[], b: readonly DocToken[]): Array<{ buffer1: [number, number];
  buffer2: [number, number] }> {
  const minLen = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < minLen && a[prefix]!.key === b[prefix]!.key) prefix += 1;
  if (prefix === a.length && prefix === b.length) return [];
  let suffix = 0;
  while (prefix + suffix < minLen && a[a.length - 1 - suffix]!.key === b[b.length - 1 - suffix]!.key) {
    suffix += 1;
  }
  const aKeys: string[] = [];
  for (let i = prefix; i < a.length - suffix; i += 1) aKeys.push(a[i]!.key);
  const bKeys: string[] = [];
  for (let i = prefix; i < b.length - suffix; i += 1) bKeys.push(b[i]!.key);
  const out: Array<{ buffer1: [number, number]; buffer2: [number, number] }> = [];
  for (const hunk of diffIndices(aKeys, bKeys)) {
    const b1Start = prefix + hunk.buffer1[0];
    const b1Len = hunk.buffer1[1];
    const b2Start = prefix + hunk.buffer2[0];
    const b2Len = hunk.buffer2[1];
    const last = out[out.length - 1];
    const lastEnd = last ? last.buffer2[0] + last.buffer2[1] : 0;
    if (last && b.slice(lastEnd, b2Start).every((token) => !token.separator && !token.text.trim())) {
      last.buffer1 = [last.buffer1[0], b1Start + b1Len - last.buffer1[0]];
      last.buffer2 = [last.buffer2[0], b2Start + b2Len - last.buffer2[0]];
    } else {
      out.push({ buffer1: [b1Start, b1Len], buffer2: [b2Start, b2Len] });
    }
  }
  return out;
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
    const before = changes.length;
    for (const words of wordHunks(a, b)) {
      const [takenStart, takenLength] = words.buffer1;
      const [putStart, putLength] = words.buffer2;
      const put = b.slice(putStart, putStart + putLength).filter((token) => !token.separator);
      // The spaces at a change's edges are not the change.
      while (put.length && !put[0]!.text.trim() && put[0]!.to - put[0]!.from === put[0]!.text.length) put.shift();
      while (put.length && !put[put.length - 1]!.text.trim() &&
        put[put.length - 1]!.to - put[put.length - 1]!.from === put[put.length - 1]!.text.length) put.pop();
      const ranges: Array<{ from: number; to: number; text: string }> = [];
      for (const token of put) {
        const last = ranges[ranges.length - 1];
        if (last && last.to === token.from) { last.to = token.to; last.text += token.text; }
        else ranges.push({ from: token.from, to: token.to, text: token.text });
      }
      const shown = ranges.filter((range) => range.text.trim() || range.to - range.from > range.text.length);
      for (const range of shown) changes.push({ kind: "added", from: range.from, to: range.to, block: false });
      const text = removedText(a.slice(takenStart, takenStart + takenLength));
      // A word that only changed its marks shows as new, not as also taken out.
      if (text.trim() && text.trim() !== removedText(put).trim()) {
        const at = putStart > 0 ? b[putStart - 1]!.to : b[0]!.from;
        // Beside what took its place it reads whole; alone, it keeps the space that parts it from its neighbours.
        changes.push({ kind: "removed", at, text: put.length ? text.trim() : text, block: false });
      }
    }
    // The blocks changed only in kind or place, as a paragraph that became a list item.
    if (changes.length === before) blocks();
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

  const hunks: PageDocHunk[] = [];
  const offer = (taken: typeof now, put: typeof next, at: number) => {
    const last = taken[taken.length - 1];
    const from = taken[0]?.pos ?? at;
    const to = last ? last.pos + last.node.nodeSize : from;
    // Word by word within the run: what is in the document's blocks and not the suggestion's is taken out.
    const changes = pageDocChanges(pageSchema.topNodeType.create(null, put.map((block) => block.node)),
      pageSchema.topNodeType.create(null, taken.map((block) => block.node)))
      .map((change) => change.kind === "added" ? { ...change, from: change.from + from, to: change.to + from }
        : { ...change, at: change.at + from });
    hunks.push({ from, to, content: Fragment.fromArray(put.map((block) => block.node)), changes });
  };
  for (const hunk of diffIndices(now.map((block) => block.key), next.map((block) => block.key))) {
    const [takenStart, takenLength] = hunk.buffer1;
    const [putStart, putLength] = hunk.buffer2;
    const taken = now.slice(takenStart, takenStart + takenLength);
    const put = next.slice(putStart, putStart + putLength);
    const before = takenStart > 0 ? now[takenStart - 1]! : null;
    let at = before ? before.pos + before.node.nodeSize : prefixPos;
    // A run of changed blocks is offered block by block, so each is taken on its own; what one side has
    // more of is offered after them, as one.
    const paired = Math.min(taken.length, put.length);
    for (let index = 0; index < paired; index++) {
      offer(taken.slice(index, index + 1), put.slice(index, index + 1), at);
      at = taken[index]!.pos + taken[index]!.node.nodeSize;
    }
    if (taken.length > paired || put.length > paired) offer(taken.slice(paired), put.slice(paired), at);
    if (hunks.length >= MAX_DOC_HUNKS) break;
  }
  return hunks.slice(0, MAX_DOC_HUNKS);
}
