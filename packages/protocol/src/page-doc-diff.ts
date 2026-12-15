import { Schema, type DOMOutputSpec, type Node as DocNode, type NodeSpec } from "prosemirror-model";
import { pageSchema } from "./page-document.js";
import type { PageDocumentJsonNode } from "./page-document-ast.js";
import { pageJsonDiff, type PageDocDiffSection } from "./page-json-diff.js";

/**
 * Two versions of a page as one document that shows what changed between them
 * (docs/design/pages-live-document.md §4.2, History): the newer version, with what the older one held and
 * the newer does not drawn back in where it stood. It is a document like any page's, in the page schema
 * plus what marks a change, so History draws it exactly as it draws a page.
 *
 * Delegates all structural diffing to the pure JSON-AST engine in `page-json-diff.ts`
 * so ProseMirror History and Flow rich-text diff cards share one single source of truth.
 */

export type { PageDocDiffSection };

export interface PageDocDiff {
  /** The merged document, in `pageDiffSchema()`. */
  doc: DocNode;
  /** Where it changed, in page order; empty when the two versions read the same. */
  sections: PageDocDiffSection[];
}

/** A block's own DOM with the change it holds, for the style sheet. */
function withChange(out: DOMOutputSpec, change: string): DOMOutputSpec {
  if (!Array.isArray(out)) return out;
  const [tag, second, ...rest] = out as [string, unknown, ...unknown[]];
  const attrs = second !== null && typeof second === "object" && !Array.isArray(second)
    ? second as Record<string, unknown>
    : null;
  return (attrs
    ? [tag, { ...attrs, "data-change": change }, ...rest]
    : [tag, { "data-change": change }, ...(out.length > 1 ? [second] : []), ...rest]) as unknown as DOMOutputSpec;
}

let diffSchema: Schema | null = null;

/** The page schema, where every block may say how it changed and inline content may be put in or taken out. */
export function pageDiffSchema(): Schema {
  if (diffSchema) return diffSchema;
  let nodes = pageSchema.spec.nodes;
  nodes.forEach((name, spec: NodeSpec) => {
    const draw = spec.toDOM;
    if (!draw || spec.inline || name === "text") return;
    nodes = nodes.update(name, {
      ...spec,
      attrs: { ...spec.attrs, change: { default: null } },
      toDOM: (node) => node.attrs.change ? withChange(draw(node), node.attrs.change as string) : draw(node),
    });
  });
  // Outermost, so a run put in or taken out is one element whatever is bold or linked inside it.
  const marks = pageSchema.spec.marks
    .addToStart("deleted", { toDOM: () => ["del", 0] })
    .addToStart("inserted", { toDOM: () => ["ins", 0] });
  diffSchema = new Schema({ nodes, marks });
  return diffSchema;
}

/** What changed from `before` to `after`, as the document that shows it. */
export function pageDocDiff(before: DocNode, after: DocNode): PageDocDiff {
  const result = pageJsonDiff(
    before.toJSON() as PageDocumentJsonNode,
    after.toJSON() as PageDocumentJsonNode,
  );
  const schema = pageDiffSchema();
  return {
    doc: schema.nodeFromJSON(result.doc),
    sections: result.sections,
  };
}
