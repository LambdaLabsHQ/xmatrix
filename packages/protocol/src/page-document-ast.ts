import { parseMarkdown } from "./markdown.js";

/**
 * Pure `pageSchema`-compatible Markdown -> JSON AST converter.
 *
 * Lives below `page-document.ts` with ZERO ProseMirror runtime imports so both
 * Channel Read mode (React) and Channel/Page Edit mode (`markdownToPageDoc`)
 * parse Markdown through the exact same parser (`parseMarkdown`) and the exact
 * same 18-node / 5-mark `pageSchema` document structure.
 */

export interface MdNodeLike {
  readonly type: string;
  readonly value?: string;
  readonly children?: readonly MdNodeLike[];
  readonly depth?: number;
  readonly ordered?: boolean | null;
  readonly start?: number | null;
  readonly spread?: boolean | null;
  readonly checked?: boolean | null;
  readonly lang?: string | null;
  readonly meta?: string | null;
  readonly url?: string;
  readonly title?: string | null;
  readonly alt?: string | null;
  readonly align?: readonly ("left" | "right" | "center" | null)[] | null;
  readonly identifier?: string;
  readonly referenceType?: string;
  readonly data?: { readonly hProperties?: Record<string, unknown> };
  readonly position?: { readonly start?: { readonly offset?: number }; readonly end?: { readonly offset?: number } };
}

export interface PageDocumentSourceSpan {
  readonly start: number;
  readonly end: number;
}

export interface PageDocumentMarkSpec {
  readonly type: "link" | "strong" | "em" | "strike" | "code";
  readonly attrs?: Record<string, unknown>;
}

export interface PageDocumentJsonNode {
  readonly type: string;
  readonly attrs?: Record<string, unknown>;
  readonly content?: PageDocumentJsonNode[];
  readonly text?: string;
  readonly marks?: PageDocumentMarkSpec[];
  /** Present only when `includeSourceSpans: true` is requested. */
  readonly sourceSpan?: PageDocumentSourceSpan;
}

export interface PageDocumentJsonBuildOptions {
  readonly includeSourceSpans?: boolean;
  readonly onSourceText?: (markdown: string, node: MdNodeLike, text: string, fenced: boolean) => void;
  readonly onSourceAtom?: (node: MdNodeLike) => void;
}

function nodeSourceSpan(node: MdNodeLike, include: boolean): { sourceSpan?: PageDocumentSourceSpan } {
  if (!include) return {};
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  return typeof start === "number" && typeof end === "number" && end >= start
    ? { sourceSpan: { start, end } }
    : {};
}

function sourceSlice(markdown: string, node: MdNodeLike): string {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  return typeof start === "number" && typeof end === "number" ? markdown.slice(start, end) : (node.value ?? "");
}

function addMark(marks: readonly PageDocumentMarkSpec[], next: PageDocumentMarkSpec): PageDocumentMarkSpec[] {
  if (marks.some((mark) => mark.type === next.type)) {
    return next.type === "link"
      ? [...marks.filter((mark) => mark.type !== "link"), next]
      : [...marks];
  }
  return [...marks, next];
}

interface AstBuildContext extends Pick<PageDocumentJsonBuildOptions, "onSourceText" | "onSourceAtom"> {
  readonly markdown: string;
  readonly definitions: Map<string, MdNodeLike>;
  readonly includeSpans: boolean;
}

function inlinesFrom(
  ctx: AstBuildContext,
  nodes: readonly MdNodeLike[],
  marks: PageDocumentMarkSpec[],
): PageDocumentJsonNode[] {
  const { markdown, includeSpans } = ctx;
  const out: PageDocumentJsonNode[] = [];
  const withMarks = (node: PageDocumentJsonNode): PageDocumentJsonNode => (marks.length ? { ...node, marks } : node);
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        if (node.value) {
          ctx.onSourceText?.(markdown, node, node.value, false);
          out.push(withMarks({ type: "text", text: node.value, ...nodeSourceSpan(node, includeSpans) }));
        }
        break;
      case "strong":
        out.push(...inlinesFrom(ctx, node.children ?? [], addMark(marks, { type: "strong" })));
        break;
      case "emphasis":
        out.push(...inlinesFrom(ctx, node.children ?? [], addMark(marks, { type: "em" })));
        break;
      case "delete":
        out.push(...inlinesFrom(ctx, node.children ?? [], addMark(marks, { type: "strike" })));
        break;
      // A code span's line endings are spaces (CommonMark 6.1).
      case "inlineCode":
        if (node.value) {
          ctx.onSourceText?.(markdown, node, node.value, false);
          out.push({
            type: "text",
            text: node.value.replace(/\n/gu, " "),
            marks: addMark(marks, { type: "code" }),
            ...nodeSourceSpan(node, includeSpans),
          });
        }
        break;
      case "break":
        ctx.onSourceAtom?.(node);
        out.push({ type: "hard_break", ...nodeSourceSpan(node, includeSpans) });
        break;
      case "link":
        out.push(
          ...inlinesFrom(
            ctx,
            node.children ?? [],
            addMark(marks, { type: "link", attrs: { href: node.url ?? "", title: node.title ?? null } }),
          ),
        );
        break;
      case "image":
        ctx.onSourceAtom?.(node);
        out.push(
          withMarks({
            type: "image",
            attrs: { src: node.url ?? "", alt: node.alt ?? "", title: node.title ?? null },
            ...nodeSourceSpan(node, includeSpans),
          }),
        );
        break;
      case "linkReference":
      case "imageReference": {
        const definition = ctx.definitions.get(node.identifier ?? "");
        if (!definition) {
          ctx.onSourceAtom?.(node);
          out.push(
            withMarks({
              type: "markdown_inline",
              attrs: { source: sourceSlice(markdown, node) },
              ...nodeSourceSpan(node, includeSpans),
            }),
          );
        } else if (node.type === "imageReference") {
          ctx.onSourceAtom?.(node);
          out.push(
            withMarks({
              type: "image",
              attrs: { src: definition.url ?? "", alt: node.alt ?? "", title: definition.title ?? null },
              ...nodeSourceSpan(node, includeSpans),
            }),
          );
        } else {
          out.push(
            ...inlinesFrom(
              ctx,
              node.children ?? [],
              addMark(marks, { type: "link", attrs: { href: definition.url ?? "", title: definition.title ?? null } }),
            ),
          );
        }
        break;
      }
      case "inlineMath": {
        ctx.onSourceAtom?.(node);
        const rawMath = typeof node.data?.hProperties?.["data-math-raw"] === "string"
          ? node.data.hProperties["data-math-raw"]
          : sourceSlice(markdown, node);
        out.push(
          withMarks({
            type: "markdown_inline",
            attrs: { source: rawMath },
            ...nodeSourceSpan(node, includeSpans),
          }),
        );
        break;
      }
      default:
        ctx.onSourceAtom?.(node);
        out.push(
          withMarks({
            type: "markdown_inline",
            attrs: { source: sourceSlice(markdown, node) },
            ...nodeSourceSpan(node, includeSpans),
          }),
        );
    }
  }
  return out;
}

function blocksFrom(ctx: AstBuildContext, nodes: readonly MdNodeLike[]): PageDocumentJsonNode[] {
  const { markdown, includeSpans } = ctx;
  const out: PageDocumentJsonNode[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case "paragraph":
        out.push({
          type: "paragraph",
          content: inlinesFrom(ctx, node.children ?? [], []),
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      case "heading":
        out.push({
          type: "heading",
          attrs: { level: node.depth ?? 1 },
          content: inlinesFrom(ctx, node.children ?? [], []),
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      case "thematicBreak":
        out.push({ type: "horizontal_rule", ...nodeSourceSpan(node, includeSpans) });
        break;
      case "blockquote": {
        const content = blocksFrom(ctx, node.children ?? []);
        out.push({
          type: "blockquote",
          content: content.length ? content : [{ type: "paragraph" }],
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      }
      case "code":
        ctx.onSourceText?.(markdown, node, node.value ?? "", true);
        out.push({
          type: "code_block",
          attrs: { language: [node.lang, node.meta].filter(Boolean).join(" ") },
          ...(node.value ? { content: [{ type: "text", text: node.value }] } : {}),
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      case "list": {
        const items = (node.children ?? []).map((item): PageDocumentJsonNode => {
          let content = blocksFrom(ctx, item.children ?? []);
          if (content[0]?.type !== "paragraph") content = [{ type: "paragraph" }, ...content];
          return {
            type: "list_item",
            attrs: { checked: item.checked ?? null },
            content,
            ...nodeSourceSpan(item, includeSpans),
          };
        });
        const tight = !node.spread && !(node.children ?? []).some((item) => item.spread);
        out.push(
          node.ordered
            ? {
                type: "ordered_list",
                attrs: { order: node.start ?? 1, tight },
                content: items,
                ...nodeSourceSpan(node, includeSpans),
              }
            : {
                type: "bullet_list",
                attrs: { tight },
                content: items,
                ...nodeSourceSpan(node, includeSpans),
              },
        );
        break;
      }
      case "table": {
        const align = node.align ?? [];
        // As GFM reads a table: every row has the header's cells; a row's extra cells are ignored.
        const width = node.children?.[0]?.children?.length ?? 0;
        out.push({
          type: "table",
          content: (node.children ?? []).map((row, rowIndex) => ({
            type: "table_row",
            content: Array.from({ length: width }, (_, column) => {
              const cell = row.children?.[column];
              return {
                type: rowIndex === 0 ? "table_header" : "table_cell",
                attrs: { align: align[column] ?? null },
                content: inlinesFrom(ctx, cell?.children ?? [], []),
                ...(cell ? nodeSourceSpan(cell, includeSpans) : {}),
              };
            }),
            ...nodeSourceSpan(row, includeSpans),
          })),
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      }
      case "math": {
        const rawMath = typeof node.data?.hProperties?.["data-math-raw"] === "string"
          ? node.data.hProperties["data-math-raw"]
          : sourceSlice(markdown, node);
        ctx.onSourceText?.(markdown, node, rawMath, false);
        out.push({
          type: "markdown",
          ...(rawMath ? { content: [{ type: "text", text: rawMath }] } : {}),
          ...nodeSourceSpan(node, includeSpans),
        });
        break;
      }
      case "definition":
        break; // References are resolved into their links and images.
      default: {
        const text = sourceSlice(markdown, node);
        ctx.onSourceText?.(markdown, node, text, false);
        out.push({
          type: "markdown",
          ...(text ? { content: [{ type: "text", text }] } : {}),
          ...nodeSourceSpan(node, includeSpans),
        });
      }
    }
  }
  return out;
}

function collectDefinitions(node: MdNodeLike, into: Map<string, MdNodeLike>): Map<string, MdNodeLike> {
  if (node.type === "definition" && node.identifier && !into.has(node.identifier)) into.set(node.identifier, node);
  for (const child of node.children ?? []) collectDefinitions(child, into);
  return into;
}

/**
 * Parses Markdown into the canonical `pageSchema` JSON document tree without
 * loading ProseMirror. Consumed directly by Channel Read rendering and wrapped
 * by `markdownToPageDoc` for ProseMirror editing.
 */
const NON_PLAIN_SINGLE_LINE_CHAR_RE = /[^\p{L}\p{N}\p{M}\p{P}\p{S} ]/u;
const PLAIN_SINGLE_LINE_MARKDOWN_SYNTAX_RE = /[*_`~$[\]!<>&\\|:@]|^(?:[#>\-+=]|\d+[.)](?:\s|$))/u;
const GFM_WWW_AUTOLINK_RE = /www\./iu;

function canBuildPlainParagraphFast(
  markdown: string,
  options: PageDocumentJsonBuildOptions,
): boolean {
  if (options.includeSourceSpans || options.onSourceText || options.onSourceAtom) return false;
  if (markdown.length === 0) return true;
  if (markdown.charCodeAt(0) <= 32 || markdown.charCodeAt(markdown.length - 1) <= 32) return false;
  if (NON_PLAIN_SINGLE_LINE_CHAR_RE.test(markdown)) return false;
  if (PLAIN_SINGLE_LINE_MARKDOWN_SYNTAX_RE.test(markdown)) return false;
  return !GFM_WWW_AUTOLINK_RE.test(markdown);
}

export function markdownToPageJson(
  markdown: string,
  options: PageDocumentJsonBuildOptions = {},
): PageDocumentJsonNode {
  if (canBuildPlainParagraphFast(markdown, options)) {
    return {
      type: "doc",
      content: [
        markdown.length > 0
          ? { type: "paragraph", content: [{ type: "text", text: markdown }] }
          : { type: "paragraph" },
      ],
    };
  }
  const normalized = markdown.replace(/\r\n?/gu, "\n");
  const root = parseMarkdown(normalized) as unknown as MdNodeLike;
  const ctx: AstBuildContext = {
    markdown: normalized,
    definitions: collectDefinitions(root, new Map()),
    includeSpans: Boolean(options.includeSourceSpans),
    onSourceText: options.onSourceText,
    onSourceAtom: options.onSourceAtom,
  };
  const content = blocksFrom(ctx, root.children ?? []);
  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
    ...nodeSourceSpan(root, ctx.includeSpans),
  };
}

const MAX_CURSOR_ANCHOR_EXCERPT_CHARS = 160;

/** Normalizes paragraph text into a bounded whitespace-collapsed excerpt for cursor-anchor matching. */
export function normalizeCursorAnchorExcerpt(text: string | null | undefined): string | undefined {
  if (typeof text !== "string") return undefined;
  const normalized = text.replace(/\s+/gu, " ").trim();
  if (!normalized) return undefined;
  return normalized.length > MAX_CURSOR_ANCHOR_EXCERPT_CHARS
    ? normalized.slice(0, MAX_CURSOR_ANCHOR_EXCERPT_CHARS).trimEnd()
    : normalized;
}

function collectParagraphPlainText(node: PageDocumentJsonNode): string {
  const parts: string[] = [];
  const walk = (item: PageDocumentJsonNode) => {
    if (item.type === "text" && typeof item.text === "string") {
      parts.push(item.text);
      return;
    }
    if (item.type === "hard_break") {
      parts.push(" ");
      return;
    }
    for (const child of item.content ?? []) walk(child);
  };
  walk(node);
  return parts.join("");
}

/**
 * Extracts a bounded normalized excerpt of the `<p>` paragraph containing (or immediately preceding)
 * `charOffset` in Markdown `body`, using the canonical `markdownToPageJson` AST so commit-time
 * Hub anchor capture and Flow Read/Edit rendering agree on paragraph boundaries.
 */
export function extractParagraphExcerptAtOffset(
  markdown: string,
  charOffset?: number,
): string | undefined {
  if (!markdown || !markdown.trim()) return undefined;
  const doc = markdownToPageJson(markdown, { includeSourceSpans: true });
  const paragraphs: Array<{ start: number; end: number; excerpt: string }> = [];
  const visit = (node: PageDocumentJsonNode) => {
    if (node.type === "paragraph") {
      const start = node.sourceSpan?.start;
      const end = node.sourceSpan?.end;
      const excerpt = normalizeCursorAnchorExcerpt(collectParagraphPlainText(node));
      if (typeof start === "number" && typeof end === "number" && excerpt) {
        paragraphs.push({ start, end, excerpt });
      }
      return;
    }
    for (const child of node.content ?? []) visit(child);
  };
  visit(doc);
  if (paragraphs.length === 0) return undefined;
  if (typeof charOffset !== "number" || !Number.isFinite(charOffset)) {
    return paragraphs.at(-1)!.excerpt;
  }
  const offset = Math.max(0, charOffset);
  for (const para of paragraphs) {
    if (offset >= para.start && offset <= para.end) return para.excerpt;
  }
  let preceding: { start: number; end: number; excerpt: string } | undefined;
  for (const para of paragraphs) {
    if (para.start <= offset) preceding = para;
    else break;
  }
  return (preceding ?? paragraphs[0]!).excerpt;
}
