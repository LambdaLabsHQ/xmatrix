import {
  mathFromMarkdown,
  mathMicromarkExtension,
  promoteStandaloneDisplayMath,
  splitCjkAutolinks,
} from "@xmatrix/protocol";
import type { Node, PhrasingContent, Root } from "mdast";
import remarkGfm from "remark-gfm";

/** Enables `$...$` inline and `$$...$$` display math via `@xmatrix/protocol`'s shared parser. */
function remarkMath(this: { data(): object }) {
  const data = this.data() as Record<string, unknown>;
  const micromarkExtensions = (data.micromarkExtensions as unknown[] | undefined) ?? [];
  data.micromarkExtensions = [...micromarkExtensions, mathMicromarkExtension()];
  const fromMarkdownExtensions = (data.fromMarkdownExtensions as unknown[] | undefined) ?? [];
  data.fromMarkdownExtensions = [...fromMarkdownExtensions, mathFromMarkdown()];
  return (tree: Root) => {
    promoteStandaloneDisplayMath(tree as unknown as Parameters<typeof promoteStandaloneDisplayMath>[0]);
  };
}

/** GFM treats CJK punctuation as URL content, including any following prose. */
function remarkCjkAutolinks(this: { parse(value: string): Node }) {
  const parseInline = (source: string): PhrasingContent[] => {
    const tree = this.parse(source) as Root;
    const paragraph = tree.children[0];
    return tree.children.length === 1 && paragraph?.type === "paragraph"
      ? paragraph.children
      : [{ type: "text", value: source }];
  };

  return (tree: Root, file: { value: unknown }) => {
    splitCjkAutolinks(tree, String(file.value), parseInline);
  };
}

export const markdownRemarkPlugins = [remarkGfm, remarkMath, remarkCjkAutolinks];
