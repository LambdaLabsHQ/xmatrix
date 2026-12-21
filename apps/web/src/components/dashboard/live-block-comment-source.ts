import { markdownToPageDocSources } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { editableMarkdownOf, markdownCursorOffsetsOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import { restoreEditorTail } from "./live-block-editor-utils";
import {
  blockCommentDraft, editorQuoteRange, tableCellCommentAnchor,
  type AnchorTextRange, type CommentDraftAnchor,
} from "./reduction-request";

export interface CommentSource {
  readonly body: string;
  draft(blockId: string, from: number, to: number, cell: boolean): CommentDraftAnchor | null;
  editorRange(range: AnchorTextRange): { from: number; to: number } | null;
}

function parseSource(body: string) {
  const parsed = markdownToPageDocSources(body);
  return { ...parsed, body, doc: restoreEditorTail(body, parsed.doc) };
}

function savedCommentSource({ doc, sources, ends, body }: ReturnType<typeof parseSource>): CommentSource {
  return {
    body,
    draft(blockId, from, to) {
      // Skip structural positions at cell and paragraph boundaries.
      while (from < to && (sources[from] ?? -1) < 0) from++;
      while (to > from && (ends[to - 1] ?? -1) < 0) to--;
      if (from >= to || !doc.textBetween(from, to, " ", " ").trim()) return null;
      const start = sources[from]!;
      const end = ends[to - 1]!;
      if (end <= start) return null;
      const original = blockCommentDraft(blockId, body, { quote: body.slice(start, end), range: { start, end } });
      return {
        ...original,
        projectSelection(next) {
          if (next === body || next.startsWith(body.slice(0, end))) return original;
          // Reuse the structural selection only with the same tree. A
          // matching phrase elsewhere cannot prove that the range survived.
          const parsed = parseSource(next);
          return parsed.doc.eq(doc) ? savedCommentSource(parsed).draft(blockId, from, to, false) : null;
        },
      };
    },
    editorRange({ start, end }) {
      const from = sources.findIndex(offset => offset >= start && offset < end);
      if (from < 0) return null;
      let to = from + 1;
      for (let pos = to; pos < sources.length && sources[pos]! < end; pos++) {
        if (sources[pos]! >= start) to = pos + 1;
      }
      return { from, to };
    },
  };
}

/** Parse on first comment, once per committed body. A Markdown round trip
 * preserves the document tree but can change every offset after a table.
 * Keep both directions of the projection bound to the same source. */
export function createCommentSource(markdown?: string): (doc: DocNode) => CommentSource {
  let parsed: ReturnType<typeof parseSource> | undefined;
  return doc => {
    if (markdown !== undefined) {
      parsed ??= parseSource(markdown);
      if (parsed.doc.eq(doc)) return savedCommentSource(parsed);
    }

    // A new or locally edited document will be saved in the editor's
    // serialization. Never apply the previous revision's map to this tree.
    const body = editableMarkdownOf(doc);
    return {
      body,
      draft(blockId, from, to, cell) {
        const quote = doc.textBetween(from, to, " ", " ").replace(/\s+/gu, " ").trim();
        if (!quote) return null;
        const { selectionStart: start, selectionEnd: end } = markdownCursorOffsetsOf(doc, from, to, to);
        if (end <= start) return null;
        const bounds = { start, end };
        const anchor = cell ? tableCellCommentAnchor(body, quote, bounds)
          : { quote, range: editorQuoteRange(body, quote, bounds) ?? bounds };
        return blockCommentDraft(blockId, body, anchor);
      },
      editorRange({ start, end }) {
        const from = proseMirrorPosOfMarkdownOffset(doc, start, body);
        const to = proseMirrorPosOfMarkdownOffset(doc, end, body);
        return from < to && to <= doc.content.size ? { from, to } : null;
      },
    };
  };
}
