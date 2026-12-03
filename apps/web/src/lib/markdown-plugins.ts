import { splitCjkAutolinks } from "@xmatrix/protocol";
import type { Node, PhrasingContent, Root } from "mdast";
import remarkGfm from "remark-gfm";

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

export const markdownRemarkPlugins = [remarkGfm, remarkCjkAutolinks];
