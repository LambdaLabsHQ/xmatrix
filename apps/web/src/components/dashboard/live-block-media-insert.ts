import { pageSchema } from "@xmatrix/protocol/page-document";
import { type Node as DocNode, type ResolvedPos } from "prosemirror-model";
import { TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { canSplit } from "prosemirror-transform";

export interface LiveBlockMediaInsertItem {
  readonly src: string;
  readonly alt: string;
}

function isMediaOnlyParagraph(node: DocNode | null | undefined): boolean {
  if (!node || node.type !== pageSchema.nodes.paragraph || node.childCount === 0) return false;
  let hasImage = false;
  for (let i = 0; i < node.childCount; i += 1) {
    const child = node.child(i);
    if (child.type === pageSchema.nodes.image) {
      hasImage = true;
    } else if (child.isText && (child.text ?? "").trim().length === 0) {
      continue;
    } else {
      return false;
    }
  }
  return hasImage;
}

function isEditableTextParagraph(node: DocNode | null | undefined): boolean {
  return node?.type === pageSchema.nodes.paragraph && !isMediaOnlyParagraph(node);
}

function isAtBoundaryOfDepth($pos: ResolvedPos, containerDepth: number, edge: "start" | "end"): boolean {
  const expectedOffset = edge === "start" ? 0 : $pos.parent.content.size;
  if ($pos.parentOffset !== expectedOffset) return false;
  for (let depth = containerDepth; depth < $pos.depth; depth += 1) {
    const expectedIndex = edge === "start" ? 0 : $pos.node(depth).childCount - 1;
    if ($pos.index(depth) !== expectedIndex) return false;
  }
  return true;
}

function trySplitAndInsertMedia(
  tr: Transaction,
  splitPos: number,
  depth: number,
  mediaPara: DocNode,
): Transaction | null {
  if (!canSplit(tr.doc, splitPos, depth)) return null;
  tr.split(splitPos, depth);
  const between = tr.doc.resolve(tr.mapping.map(splitPos, 1)).before(1);
  return insertBeforeTopLevel(tr, between, mediaPara);
}

function insertAfterTopLevel(tr: Transaction, insertPos: number, mediaPara: ReturnType<typeof pageSchema.nodes.paragraph.create>): Transaction {
  const next = tr.doc.nodeAt(insertPos);
  if (isEditableTextParagraph(next)) {
    tr.insert(insertPos, mediaPara);
    tr.setSelection(TextSelection.create(tr.doc, insertPos + mediaPara.nodeSize + 1));
    return tr;
  }
  const emptyPara = pageSchema.nodes.paragraph.create();
  tr.insert(insertPos, [mediaPara, emptyPara]);
  tr.setSelection(TextSelection.create(tr.doc, insertPos + mediaPara.nodeSize + 1));
  return tr;
}

function insertBeforeTopLevel(tr: Transaction, insertPos: number, mediaPara: ReturnType<typeof pageSchema.nodes.paragraph.create>): Transaction {
  const next = tr.doc.nodeAt(insertPos);
  if (!next || isMediaOnlyParagraph(next) || next.isLeaf) {
    const emptyPara = pageSchema.nodes.paragraph.create();
    tr.insert(insertPos, [mediaPara, emptyPara]);
    tr.setSelection(TextSelection.create(tr.doc, insertPos + mediaPara.nodeSize + 1));
    return tr;
  }
  tr.insert(insertPos, mediaPara);
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + mediaPara.nodeSize), 1));
  return tr;
}

function isTableNode(node: DocNode): boolean {
  return node.type.name === "table" || (node.type.spec as { readonly tableRole?: unknown }).tableRole === "table";
}

/**
 * Builds the ProseMirror transaction that inserts one or more inline media items
 * (`attachment:<id>`) at the active caret/selection (or an explicit document
 * position `at`, e.g. from `view.posAtCoords` on drop).
 *
 * Media is placed in its own top-level paragraph so `sentPictures` and the
 * Read-mode renderer always keep it inline in place (never falling back to
 * `underWords` or literal blockquote text), splitting non-empty paragraphs,
 * headings, lists, and blockquotes at the cursor instead of jumping to the end
 * of the surrounding block.
 */
export function buildLiveBlockMediaInsertTransaction(
  state: EditorState,
  items: readonly LiveBlockMediaInsertItem[],
  at: number | null = null,
): Transaction | null {
  if (items.length === 0) return null;
  const paragraphType = pageSchema.nodes.paragraph;
  const imageType = pageSchema.nodes.image;
  const headingType = pageSchema.nodes.heading;
  const imageNodes = items.map(({ src, alt }) => imageType.create({ src, alt }));
  const mediaPara = paragraphType.create(null, imageNodes);

  const tr = state.tr;
  let pos: number;
  if (typeof at === "number" && Number.isFinite(at)) {
    pos = Math.max(0, Math.min(Math.trunc(at), tr.doc.content.size));
  } else {
    const { from, to } = state.selection;
    if (to > from) {
      tr.delete(from, to);
      pos = tr.selection.from;
    } else {
      pos = from;
    }
  }

  const $pos = tr.doc.resolve(pos);

  if ($pos.depth === 0) {
    if (pos >= tr.doc.content.size) {
      return insertAfterTopLevel(tr, tr.doc.content.size, mediaPara);
    }
    return insertBeforeTopLevel(tr, pos, mediaPara);
  }

  if ($pos.depth === 1) {
    const parent = $pos.parent;
    const blockStart = $pos.before(1);
    const blockEnd = $pos.after(1);

    if (parent.type === paragraphType && parent.content.size === 0) {
      const next = tr.doc.nodeAt(blockEnd);
      if (isEditableTextParagraph(next)) {
        tr.replaceWith(blockStart, blockEnd, mediaPara);
        tr.setSelection(TextSelection.create(tr.doc, blockStart + mediaPara.nodeSize + 1));
      } else {
        const emptyPara = paragraphType.create();
        tr.replaceWith(blockStart, blockEnd, [mediaPara, emptyPara]);
        tr.setSelection(TextSelection.create(tr.doc, blockStart + mediaPara.nodeSize + 1));
      }
      return tr;
    }

    if (parent.type.spec.code) {
      return $pos.parentOffset === 0
        ? insertBeforeTopLevel(tr, blockStart, mediaPara)
        : insertAfterTopLevel(tr, blockEnd, mediaPara);
    }

    if (parent.isTextblock) {
      if ($pos.parentOffset === 0) {
        return insertBeforeTopLevel(tr, blockStart, mediaPara);
      }
      if ($pos.parentOffset === parent.content.size) {
        return insertAfterTopLevel(tr, blockEnd, mediaPara);
      }
      if (canSplit(tr.doc, pos, 1)) {
        tr.split(pos, 1);
        const between = tr.doc.resolve(tr.mapping.map(pos, 1)).before(1);
        if (parent.type === headingType) {
          tr.setNodeMarkup(between, paragraphType);
        }
        return insertBeforeTopLevel(tr, between, mediaPara);
      }
      return insertAfterTopLevel(tr, blockEnd, mediaPara);
    }

    return pos <= blockStart
      ? insertBeforeTopLevel(tr, blockStart, mediaPara)
      : insertAfterTopLevel(tr, blockEnd, mediaPara);
  }

  // Nested container (bullet_list, ordered_list, blockquote, table, etc.).
  const topNode = $pos.node(1);
  const topStart = $pos.before(1);
  const topEnd = $pos.after(1);

  if (isAtBoundaryOfDepth($pos, 1, "start")) {
    return insertBeforeTopLevel(tr, topStart, mediaPara);
  }
  if (isAtBoundaryOfDepth($pos, 1, "end") || isTableNode(topNode)) {
    return insertAfterTopLevel(tr, topEnd, mediaPara);
  }

  // Avoid creating empty wrapper items when sitting at the boundary between
  // direct children of a top-level list or blockquote (e.g. end of item 1).
  if (isAtBoundaryOfDepth($pos, 2, "start") && $pos.index(1) > 0) {
    const split = trySplitAndInsertMedia(tr, $pos.before(2), 1, mediaPara);
    if (split) return split;
  }
  if ((isAtBoundaryOfDepth($pos, 2, "end") || $pos.parent.type.spec.code) && $pos.index(1) < topNode.childCount - 1) {
    const split = trySplitAndInsertMedia(tr, $pos.after(2), 1, mediaPara);
    if (split) return split;
  }

  if (!$pos.parent.type.spec.code) {
    const split = trySplitAndInsertMedia(tr, pos, $pos.depth, mediaPara);
    if (split) return split;
  }

  return insertAfterTopLevel(tr, topEnd, mediaPara);
}
