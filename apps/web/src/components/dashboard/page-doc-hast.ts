import {
  GITHUB_FILE_REFERENCE_SCHEME,
  loneMessageReference,
  nornRunBlock,
  parseGitHubFileReference,
  type PageDiffJsonNode,
  type PageDiffMarkSpec,
  type PageDocumentJsonNode,
  type PageDocumentMarkSpec,
  type PageDocumentSourceSpan,
} from "@xmatrix/protocol";
import type { SelectionHastNode, SelectionHastPosition } from "./collaborative-selection";

/** Sentinel link href emitted only by `stabilizeStreamingMarkdownLinks` while a block is streaming. */
export const STREAMING_PENDING_LINK_HREF = "xmatrix-streaming-link:pending";

export interface PageJsonToHastOptions {
  /** Only true when rendering a live-streaming block stabilized by `stabilizeStreamingMarkdownLinks`. */
  readonly allowPendingStreamingLink?: boolean;
}

/** Inline HAST tag emitted for compacted unchanged stretches in rich Memory diffs. */
export const PAGE_DOC_DIFF_ELIDED_TAG = "xmatrix-diff-elided";

type AnyPageJsonNode = PageDocumentJsonNode | PageDiffJsonNode;
type AnyPageMarkSpec = PageDocumentMarkSpec | PageDiffMarkSpec;

/**
 * Pure `pageSchema` JSON AST -> `SelectionHastNode` bridge (zero JSX / zero React
 * runtime imports) shared by Channel Read rendering (`page-doc-react-renderer.tsx`)
 * and Node unit tests (`page-doc-react-renderer.test.cjs`).
 */

const PLACE = /^attachment:([1-9][0-9]*)$/u;
const CONNECTOR_EMBED_URL = /^xmatrix:connector\/[a-z0-9][a-z0-9_-]{0,63}$/iu;
const SAFE_URL_SCHEME = /^(?:https?|ircs?|mailto|xmpp)$/iu;

/**
 * Exhaustive manifest of every `pageSchema` node and mark converted here
 * (verified by closed-world CI gates against `pageSchema.nodes` and `pageSchema.marks`).
 */
const RENDERED_PAGE_SCHEMA_NODES = [
  "blockquote",
  "bullet_list",
  "code_block",
  "doc",
  "hard_break",
  "heading",
  "horizontal_rule",
  "image",
  "list_item",
  "markdown",
  "markdown_inline",
  "ordered_list",
  "paragraph",
  "table",
  "table_cell",
  "table_header",
  "table_row",
  "text",
] as const;

const RENDERED_PAGE_SCHEMA_MARKS = [
  "code",
  "em",
  "link",
  "strike",
  "strong",
] as const;

/** Extracts the 1-based attachment slot index from an `attachment:<n>` image src, or null. */
export function attachmentPlaceFromSrc(src: unknown): number | null {
  if (typeof src !== "string") return null;
  const match = PLACE.exec(src);
  return match ? Number(match[1]) : null;
}

/** Links and images keep the default safety, and a picture keeps its place among the message's attachments. */
export function messageUrlTransform(url: string): string {
  if (PLACE.test(url)) return url;
  if (url.startsWith(GITHUB_FILE_REFERENCE_SCHEME) && parseGitHubFileReference(url)) return url;
  if (CONNECTOR_EMBED_URL.test(url)) return url;
  const colon = url.indexOf(":");
  if (colon < 0) return url;
  const slash = url.indexOf("/");
  const question = url.indexOf("?");
  const hash = url.indexOf("#");
  if (
    (slash >= 0 && slash < colon)
    || (question >= 0 && question < colon)
    || (hash >= 0 && hash < colon)
  ) {
    return url;
  }
  return SAFE_URL_SCHEME.test(url.slice(0, colon)) ? url : "";
}

/**
 * Matches Edit-mode `isAttachmentPictureRowParagraph` (`live-block-node-views.ts`):
 * a `pageSchema` paragraph whose inline children are exclusively `attachment:<n>`
 * images (plus optional whitespace or `hard_break`) renders as a horizontal `.message-picture-row`.
 */
export function isAttachmentPictureRowJson(node: PageDocumentJsonNode): boolean {
  if (node.type !== "paragraph" || !node.content?.length) return false;
  let pictures = 0;
  for (const child of node.content) {
    if (child.type === "image" && attachmentPlaceFromSrc(child.attrs?.src) !== null) {
      pictures += 1;
    } else if (child.type === "hard_break") {
      continue;
    } else if (child.type === "text" && !(child.text ?? "").trim()) {
      continue;
    } else {
      return false;
    }
  }
  return pictures > 0;
}

function toPosition(span: PageDocumentSourceSpan | undefined): SelectionHastPosition | undefined {
  if (!span) return undefined;
  return { start: { offset: span.start }, end: { offset: span.end } };
}

function marksEqual(a: AnyPageMarkSpec, b: AnyPageMarkSpec): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "link") {
    return a.attrs?.href === b.attrs?.href && a.attrs?.title === b.attrs?.title;
  }
  return true;
}

function markToElement(mark: AnyPageMarkSpec, allowPendingStreamingLink = false): SelectionHastNode {
  switch (mark.type) {
    case "inserted":
      return { type: "element", tagName: "ins", properties: {}, children: [] };
    case "deleted":
      return { type: "element", tagName: "del", properties: {}, children: [] };
    case "link": {
      const rawHref = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      if (allowPendingStreamingLink && rawHref === STREAMING_PENDING_LINK_HREF) {
        return {
          type: "element",
          tagName: "a",
          properties: { dataStreamingLink: "pending" },
          children: [],
        };
      }
      const ref = loneMessageReference(rawHref);
      const href = ref?.kind === "page" || ref?.kind === "channel" ? rawHref : messageUrlTransform(rawHref);
      const title = typeof mark.attrs?.title === "string" ? mark.attrs.title : undefined;
      return {
        type: "element",
        tagName: "a",
        properties: { ...(href ? { href } : {}), ...(title ? { title } : {}) },
        children: [],
      };
    }
    case "strong":
      return { type: "element", tagName: "strong", properties: {}, children: [] };
    case "em":
      return { type: "element", tagName: "em", properties: {}, children: [] };
    case "strike":
      return { type: "element", tagName: "s", properties: {}, children: [] };
    case "code":
      return { type: "element", tagName: "code", properties: {}, children: [] };
  }
}

function nodeChangeProp(node: AnyPageJsonNode): Record<string, string> {
  const change = typeof node.attrs?.change === "string" ? node.attrs.change : "";
  return change ? { dataChange: change } : {};
}

function convertInlineNodes(
  nodes: readonly AnyPageJsonNode[] | undefined,
  picturedPlaces: Set<number>,
  inBlockquote = false,
  allowPendingStreamingLink = false,
): SelectionHastNode[] {
  if (!nodes || nodes.length === 0) return [];
  const out: SelectionHastNode[] = [];
  const stack: Array<{ readonly mark: AnyPageMarkSpec; readonly el: SelectionHastNode }> = [];
  const append = (child: SelectionHastNode) => {
    const target = stack.length > 0 ? stack[stack.length - 1]!.el.children! : out;
    target.push(child);
  };

  for (const node of nodes) {
    const allMarks: readonly AnyPageMarkSpec[] = node.marks ?? [];
    const codeMark = allMarks.find((mark) => mark.type === "code");
    const outerMarks = allMarks.filter((mark) => mark.type !== "code");

    let keep = 0;
    while (keep < stack.length && keep < outerMarks.length && marksEqual(stack[keep]!.mark, outerMarks[keep]!)) {
      keep += 1;
    }
    stack.length = keep;
    while (stack.length < outerMarks.length) {
      const mark = outerMarks[stack.length]!;
      const el = markToElement(mark, allowPendingStreamingLink);
      append(el);
      stack.push({ mark, el });
    }

    const pos = toPosition("sourceSpan" in node ? node.sourceSpan : undefined);
    if (node.type === "diff_elided") {
      const chars = typeof node.attrs?.chars === "number" ? node.attrs.chars : 0;
      append({
        type: "element",
        tagName: PAGE_DOC_DIFF_ELIDED_TAG,
        properties: { dataElidedChars: String(chars) },
        children: [],
      });
      continue;
    }
    if (node.type === "text") {
      const value = node.text ?? "";
      if (codeMark) {
        append({
          type: "element",
          tagName: "code",
          ...(pos ? { position: pos } : {}),
          properties: {},
          children: value ? [{ type: "text", value }] : [],
        });
      } else if (value) {
        append({ type: "text", value, ...(pos ? { position: pos } : {}) });
      }
      continue;
    }
    if (node.type === "image") {
      const rawSrc = typeof node.attrs?.src === "string" ? node.attrs.src : "";
      const transformed = messageUrlTransform(rawSrc);
      const place = attachmentPlaceFromSrc(transformed);
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : undefined;
      if (inBlockquote && place !== null) {
        append({ type: "text", value: `![${alt}](${rawSrc})`, ...(pos ? { position: pos } : {}) });
        continue;
      }
      if (place !== null) picturedPlaces.add(place);
      append({
        type: "element",
        tagName: "img",
        ...(pos ? { position: pos } : {}),
        properties: { src: transformed, alt, ...(title ? { title } : {}) },
        children: [],
      });
      continue;
    }
    if (node.type === "hard_break") {
      append({ type: "element", tagName: "br", ...(pos ? { position: pos } : {}), properties: {}, children: [] });
      continue;
    }
    if (node.type === "markdown_inline") {
      const source = typeof node.attrs?.source === "string" ? node.attrs.source : "";
      append({
        type: "element",
        tagName: "code",
        ...(pos ? { position: pos } : {}),
        properties: { dataMarkdown: "" },
        children: source ? [{ type: "text", value: source }] : [],
      });
    }
  }
  return out;
}

function convertBlockNode(
  node: AnyPageJsonNode,
  picturedPlaces: Set<number>,
  nornRunBlocks: { count: number },
  isTopLevel: boolean,
  inBlockquote = false,
  allowPendingStreamingLink = false,
): SelectionHastNode | null {
  const pos = toPosition("sourceSpan" in node ? node.sourceSpan : undefined);
  const changeProp = nodeChangeProp(node);
  switch (node.type) {
    case "paragraph": {
      const pictureRow = !inBlockquote && isAttachmentPictureRowJson(node as PageDocumentJsonNode);
      return {
        type: "element",
        tagName: "p",
        ...(pos ? { position: pos } : {}),
        properties: { ...(pictureRow ? { dataPictureRow: "true" } : {}), ...changeProp },
        children: convertInlineNodes(node.content, picturedPlaces, inBlockquote, allowPendingStreamingLink),
      };
    }
    case "heading": {
      const rawLevel = Number(node.attrs?.level ?? 1);
      const level = rawLevel >= 1 && rawLevel <= 6 ? rawLevel : 1;
      return {
        type: "element",
        tagName: `h${level}`,
        ...(pos ? { position: pos } : {}),
        properties: { ...changeProp },
        children: convertInlineNodes(node.content, picturedPlaces, inBlockquote, allowPendingStreamingLink),
      };
    }
    case "horizontal_rule":
      return { type: "element", tagName: "hr", ...(pos ? { position: pos } : {}), properties: { ...changeProp }, children: [] };
    case "blockquote":
      return {
        type: "element",
        tagName: "blockquote",
        ...(pos ? { position: pos } : {}),
        properties: { ...changeProp },
        children: convertBlockNodes(node.content, picturedPlaces, nornRunBlocks, false, true, allowPendingStreamingLink),
      };
    case "code_block": {
      const rawInfo = typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
      const language = /^([A-Za-z0-9_+-]+)/u.exec(rawInfo)?.[1] ?? "";
      const codeText = (node.content ?? []).map((child) => child.text ?? "").join("");
      const runIndex = isTopLevel && nornRunBlock(rawInfo) ? nornRunBlocks.count++ : null;
      return {
        type: "element",
        tagName: "pre",
        ...(pos ? { position: pos } : {}),
        properties: {
          ...(language ? { dataLanguage: language } : {}),
          ...(runIndex !== null ? { dataNornRunIndex: String(runIndex) } : {}),
          ...changeProp,
        },
        children: [
          {
            type: "element",
            tagName: "code",
            properties: {},
            children: codeText ? [{ type: "text", value: codeText }] : [],
          },
        ],
      };
    }
    case "bullet_list":
    case "table_row":
      return {
        type: "element",
        tagName: node.type === "bullet_list" ? "ul" : "tr",
        ...(pos ? { position: pos } : {}),
        properties: { ...changeProp },
        children: convertBlockNodes(node.content, picturedPlaces, nornRunBlocks, false, inBlockquote, allowPendingStreamingLink),
      };
    case "ordered_list": {
      const order = typeof node.attrs?.order === "number" ? node.attrs.order : 1;
      return {
        type: "element",
        tagName: "ol",
        ...(pos ? { position: pos } : {}),
        properties: { ...(order !== 1 ? { start: order } : {}), ...changeProp },
        children: convertBlockNodes(node.content, picturedPlaces, nornRunBlocks, false, inBlockquote, allowPendingStreamingLink),
      };
    }
    case "list_item": {
      const checked = node.attrs?.checked;
      return {
        type: "element",
        tagName: "li",
        ...(pos ? { position: pos } : {}),
        properties: {
          ...(checked === true || checked === false ? { dataChecked: String(checked) } : {}),
          ...changeProp,
        },
        children: convertBlockNodes(node.content, picturedPlaces, nornRunBlocks, false, inBlockquote, allowPendingStreamingLink),
      };
    }
    case "table":
      return {
        type: "element",
        tagName: "table",
        ...(pos ? { position: pos } : {}),
        properties: { ...changeProp },
        children: [
          {
            type: "element",
            tagName: "tbody",
            properties: {},
            children: convertBlockNodes(node.content, picturedPlaces, nornRunBlocks, false, inBlockquote, allowPendingStreamingLink),
          },
        ],
      };
    case "table_header":
    case "table_cell": {
      const align = typeof node.attrs?.align === "string" ? node.attrs.align : undefined;
      return {
        type: "element",
        tagName: node.type === "table_header" ? "th" : "td",
        ...(pos ? { position: pos } : {}),
        properties: { ...(align ? { dataAlign: align } : {}), ...changeProp },
        children: convertInlineNodes(node.content, picturedPlaces, inBlockquote, allowPendingStreamingLink),
      };
    }
    case "markdown": {
      const text = (node.content ?? []).map((child) => child.text ?? "").join("");
      return {
        type: "element",
        tagName: "pre",
        ...(pos ? { position: pos } : {}),
        properties: { dataMarkdown: "", ...changeProp },
        children: text ? [{ type: "text", value: text }] : [],
      };
    }
    default:
      return null;
  }
}

function convertBlockNodes(
  nodes: readonly AnyPageJsonNode[] | undefined,
  picturedPlaces: Set<number>,
  nornRunBlocks: { count: number },
  isTopLevel: boolean,
  inBlockquote = false,
  allowPendingStreamingLink = false,
): SelectionHastNode[] {
  if (!nodes || nodes.length === 0) return [];
  const out: SelectionHastNode[] = [];
  for (const node of nodes) {
    const converted = convertBlockNode(node, picturedPlaces, nornRunBlocks, isTopLevel, inBlockquote, allowPendingStreamingLink);
    if (converted) out.push(converted);
  }
  return out;
}

/**
 * Converts a `@xmatrix/protocol` `PageDocumentJsonNode` or `PageDiffJsonNode` (`doc`) into a
 * `SelectionHastNode` tree so collaborative cursors, selections, inline comment slots, and
 * rich-text Memory diffs all run over the exact `pageSchema` structure.
 */
export function pageJsonToHast(
  doc: AnyPageJsonNode,
  picturedPlaces: Set<number>,
  nornRunBlocks: { count: number },
  options?: PageJsonToHastOptions,
): SelectionHastNode {
  // Reference manifests so static bundlers and reachability keep the closed-world inventory live.
  void RENDERED_PAGE_SCHEMA_NODES;
  void RENDERED_PAGE_SCHEMA_MARKS;
  return {
    type: "root",
    children: convertBlockNodes(
      doc.content,
      picturedPlaces,
      nornRunBlocks,
      true,
      false,
      Boolean(options?.allowPendingStreamingLink),
    ),
  };
}
