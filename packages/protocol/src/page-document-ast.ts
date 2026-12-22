import {
  canBuildPlainParagraphFast as mbtCanBuildPlainParagraphFast,
  extractParagraphExcerptFromMd,
  mdTreeToPageAst,
  normalizeCursorAnchorExcerpt as mbtNormalizeCursorAnchorExcerpt,
  normalizeLineEndings,
  type RawMdNode,
  type RawPageJsonNode,
  type RawPageMark,
} from "#mbt/markdown_ast";
import { parseMarkdown } from "./markdown.js";

/**
 * Pure `pageSchema`-compatible Markdown -> JSON AST converter.
 * Backed by `#mbt/markdown_ast` with zero ProseMirror runtime imports.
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

const EMPTY_RAW_MD_CHILDREN: RawMdNode[] = [];
const EMPTY_STRINGS: string[] = [];

function toRawMdNode(node: MdNodeLike, origNodes: MdNodeLike[] | null): RawMdNode {
  let origIdx = -1;
  if (origNodes !== null) {
    origIdx = origNodes.length;
    origNodes.push(node);
  }
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  const hasPos = typeof start === "number" && typeof end === "number";
  const rawMath = node.data?.hProperties?.["data-math-raw"];
  return {
    node_type: node.type,
    value: node.value ?? "",
    children: node.children && node.children.length > 0
      ? node.children.map((child) => toRawMdNode(child, origNodes))
      : EMPTY_RAW_MD_CHILDREN,
    depth: node.depth ?? 1,
    ordered: Boolean(node.ordered),
    start: node.start ?? 1,
    spread: Boolean(node.spread),
    checked_state: node.checked === true ? 2 : node.checked === false ? 1 : 0,
    lang: node.lang ?? "",
    meta: node.meta ?? "",
    url: node.url ?? "",
    title: typeof node.title === "string" ? node.title : undefined,
    alt: node.alt ?? "",
    align: node.align && node.align.length > 0
      ? node.align.map((entry) => entry ?? "")
      : EMPTY_STRINGS,
    identifier: node.identifier ?? "",
    math_raw: typeof rawMath === "string" ? rawMath : undefined,
    has_pos: hasPos,
    pos_start: hasPos ? start : 0,
    pos_end: hasPos ? end : 0,
    orig_idx: origIdx,
  };
}

function toPageMark(raw: RawPageMark): PageDocumentMarkSpec {
  const type = raw.mark_type as PageDocumentMarkSpec["type"];
  return raw.has_attrs
    ? { type, attrs: { href: raw.href, title: raw.title ?? null } }
    : { type };
}

function toPageNode(raw: RawPageJsonNode): PageDocumentJsonNode {
  const out: {
    type: string;
    attrs?: Record<string, unknown>;
    content?: PageDocumentJsonNode[];
    text?: string;
    marks?: PageDocumentMarkSpec[];
    sourceSpan?: PageDocumentSourceSpan;
  } = { type: raw.node_type };

  switch (raw.node_type) {
    case "heading":
      out.attrs = { level: raw.level };
      break;
    case "code_block":
      out.attrs = { language: raw.language };
      break;
    case "ordered_list":
      out.attrs = { order: raw.order, tight: raw.tight };
      break;
    case "bullet_list":
      out.attrs = { tight: raw.tight };
      break;
    case "list_item":
      out.attrs = { checked: raw.checked_state === 2 ? true : raw.checked_state === 1 ? false : null };
      break;
    case "table_header":
    case "table_cell":
      out.attrs = { align: raw.align || null };
      break;
    case "image":
      out.attrs = { src: raw.src, alt: raw.alt, title: raw.title ?? null };
      break;
    case "markdown_inline":
      out.attrs = { source: raw.source };
      break;
    default:
      break;
  }

  if (raw.has_text) out.text = raw.text;
  if (raw.has_content) out.content = raw.content.map(toPageNode);
  if (raw.marks.length > 0) out.marks = raw.marks.map(toPageMark);
  if (raw.has_span) out.sourceSpan = { start: raw.span_start, end: raw.span_end };
  return out;
}

/**
 * Parses Markdown into the canonical `pageSchema` JSON document tree without
 * loading ProseMirror. Consumed directly by Channel Read rendering and wrapped
 * by `markdownToPageDoc` for ProseMirror editing.
 */
export function markdownToPageJson(
  markdown: string,
  options: PageDocumentJsonBuildOptions = {},
): PageDocumentJsonNode {
  const hasCallbacks = Boolean(options.onSourceText || options.onSourceAtom);
  if (!options.includeSourceSpans && !hasCallbacks && mbtCanBuildPlainParagraphFast(markdown)) {
    return {
      type: "doc",
      content: [
        markdown.length > 0
          ? { type: "paragraph", content: [{ type: "text", text: markdown }] }
          : { type: "paragraph" },
      ],
    };
  }
  const normalized = normalizeLineEndings(markdown);
  const root = parseMarkdown(normalized) as unknown as MdNodeLike;
  const origNodes: MdNodeLike[] | null = hasCallbacks ? [] : null;
  const rawRoot = toRawMdNode(root, origNodes);
  const res = mdTreeToPageAst(normalized, rawRoot, Boolean(options.includeSourceSpans), hasCallbacks);
  if (origNodes !== null) {
    for (let i = 0; i < res.source_events.length; i += 1) {
      const ev = res.source_events[i]!;
      const node = origNodes[ev.orig_idx]!;
      if (ev.is_atom) options.onSourceAtom?.(node);
      else options.onSourceText?.(normalized, node, ev.text, ev.fenced);
    }
  }
  return toPageNode(res.doc);
}

/** Normalizes paragraph text into a bounded whitespace-collapsed excerpt for cursor-anchor matching. */
export function normalizeCursorAnchorExcerpt(text: string | null | undefined): string | undefined {
  if (typeof text !== "string") return undefined;
  return mbtNormalizeCursorAnchorExcerpt(text);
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
  const normalized = normalizeLineEndings(markdown);
  const root = parseMarkdown(normalized) as unknown as MdNodeLike;
  const rawRoot = toRawMdNode(root, null);
  const hasOffset = typeof charOffset === "number" && Number.isFinite(charOffset);
  return extractParagraphExcerptFromMd(normalized, rawRoot, hasOffset, hasOffset ? charOffset : 0);
}
