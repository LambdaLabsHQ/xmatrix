import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import {
  mathFromMarkdown,
  mathMicromarkExtension,
  promoteStandaloneDisplayMath,
} from "./markdown-math.js";

const CJK_PROSE_BOUNDARY = /[，。！？；：、（）［］【】《》〈〉「」『』“”‘’…]/u;

type MarkdownRoot = ReturnType<typeof fromMarkdown>;
type MarkdownChild = MarkdownRoot["children"][number];
interface MarkdownPointLike {
  readonly line?: number;
  readonly column?: number;
  readonly offset?: number;
}
interface MarkdownPositionLike {
  readonly start?: MarkdownPointLike;
  readonly end?: MarkdownPointLike;
}
interface MarkdownNodeLike {
  readonly type: string;
  readonly value?: string;
  position?: MarkdownPositionLike;
  children?: MarkdownNodeLike[];
}

interface SourcePoint {
  readonly line: number;
  readonly column: number;
  readonly offset: number;
}

function advanceSourcePoint(base: SourcePoint, text: string): SourcePoint {
  let { line, column, offset } = base;
  for (let i = 0; i < text.length; i++) {
    offset += 1;
    if (text[i] === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column, offset };
}

function rebasePoint(point: MarkdownPointLike | undefined, base: SourcePoint): MarkdownPointLike | undefined {
  if (!point) return undefined;
  return {
    ...(typeof point.line === "number" ? { line: base.line + point.line - 1 } : {}),
    ...(typeof point.column === "number"
      ? { column: point.line === 1 ? base.column + point.column - 1 : point.column }
      : {}),
    ...(typeof point.offset === "number" ? { offset: base.offset + point.offset } : {}),
  };
}

function rebaseNodePositions(nodes: readonly MarkdownNodeLike[], base: SourcePoint | undefined): void {
  const stack = [...nodes];
  while (stack.length) {
    const current = stack.pop()!;
    if (!base) {
      delete current.position;
    } else if (current.position) {
      current.position = {
        ...(current.position.start ? { start: rebasePoint(current.position.start, base) } : {}),
        ...(current.position.end ? { end: rebasePoint(current.position.end, base) } : {}),
      };
    }
    if (Array.isArray(current.children)) {
      for (const child of current.children) stack.push(child);
    }
  }
}

const GFM_MICROMARK_EXTENSIONS = [gfm(), mathMicromarkExtension() as never];
const GFM_MDAST_EXTENSIONS = [gfmFromMarkdown(), mathFromMarkdown() as never];

function parseRawMarkdown(markdown: string): MarkdownRoot {
  return fromMarkdown(markdown, {
    extensions: GFM_MICROMARK_EXTENSIONS,
    mdastExtensions: GFM_MDAST_EXTENSIONS,
  });
}

function defaultParseInline(source: string): MarkdownNodeLike[] {
  const tree = parseRawMarkdown(source);
  const paragraph = tree.children[0] as MarkdownNodeLike | undefined;
  return tree.children.length === 1 && paragraph?.type === "paragraph" && Array.isArray(paragraph.children)
    ? paragraph.children
    : [{ type: "text", value: source }];
}

/**
 * GFM treats CJK punctuation as URL content, swallowing trailing prose into
 * bare autolinks (`https://example.com，然后`). Split at the first CJK boundary
 * and reparse both halves so read and edit trees agree identically.
 */
export function splitCjkAutolinks<TNode extends MarkdownNodeLike>(
  tree: TNode,
  source: string,
  parseInline: (value: string) => MarkdownNodeLike[] = defaultParseInline,
): void {
  const pending: { node: MarkdownNodeLike; parent?: MarkdownNodeLike; source: string }[] = [
    { node: tree, source },
  ];

  while (pending.length) {
    const { node, parent, source: nodeSource } = pending.pop()!;
    if (node.type === "link") {
      const start = node.position?.start?.offset;
      const end = node.position?.end?.offset;
      const raw = start !== undefined && end !== undefined
        ? nodeSource.slice(start, end)
        : (node.children ?? []).map((child) => (child.type === "text" ? child.value ?? "" : "")).join("");

      // Explicit [label](url), reference links and <url> retain their syntax.
      if (!parent?.children || !/^(?:https?:\/\/|www\.)/i.test(raw)) continue;
      const boundary = raw.search(CJK_PROSE_BOUNDARY);
      if (boundary < 0) continue;

      const prefix = raw.slice(0, boundary);
      const suffix = raw.slice(boundary);
      // Reparse the URL to apply GFM's ordinary trailing punctuation and
      // balanced-parenthesis rules; reparse prose to recover later links and
      // formatting that the original oversized autolink swallowed.
      const before = parseInline(prefix);
      const after = parseInline(suffix);
      const basePoint: SourcePoint | undefined = start !== undefined && end !== undefined
        ? {
            line: node.position?.start?.line ?? 1,
            column: node.position?.start?.column ?? 1,
            offset: start,
          }
        : undefined;
      rebaseNodePositions(before, basePoint);
      rebaseNodePositions(after, basePoint ? advanceSourcePoint(basePoint, prefix) : undefined);
      const index = parent.children.indexOf(node);
      parent.children.splice(index, 1, ...before, ...after);
      for (const child of before) pending.push({ node: child, parent, source: basePoint ? nodeSource : prefix });
      for (const child of after) pending.push({ node: child, parent, source: basePoint ? nodeSource : suffix });
      continue;
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) pending.push({ node: child, parent: node, source: nodeSource });
    }
  }
}

/** The GFM tree shared by source-aware consumers, matching the message renderer. */
export function parseMarkdown(markdown: string): MarkdownRoot {
  const tree = parseRawMarkdown(markdown);
  promoteStandaloneDisplayMath(tree as unknown as Parameters<typeof promoteStandaloneDisplayMath>[0]);
  splitCjkAutolinks(tree as unknown as MarkdownNodeLike, markdown);
  return tree;
}
export type { MarkdownChild };
