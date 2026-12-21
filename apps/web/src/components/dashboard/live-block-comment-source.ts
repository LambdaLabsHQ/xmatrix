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

/** Parse on first comment, once per committed body. A Markdown round trip
 * preserves the document tree but can change every offset after a table.
 * Keep both directions of the projection bound to the same source. */
export function createCommentSource(markdown?: string): (doc: DocNode) => CommentSource {
  let parsed: ReturnType<typeof markdownToPageDocSources> | undefined;
  return doc => {
    if (markdown !== undefined) {
      if (!parsed) {
        const source = markdownToPageDocSources(markdown);
        parsed = { ...source, doc: restoreEditorTail(markdown, source.doc) };
      }
      if (parsed.doc.eq(doc)) {
        const { sources, ends } = parsed;
        return {
          body: markdown,
          draft(blockId, from, to) {
            // Skip structural positions at cell and paragraph boundaries.
            while (from < to && (sources[from] ?? -1) < 0) from++;
            while (to > from && (ends[to - 1] ?? -1) < 0) to--;
            if (from >= to || !doc.textBetween(from, to, " ", " ").trim()) return null;
            const start = sources[from]!;
            const end = ends[to - 1]!;
            if (end <= start) return null;
            return blockCommentDraft(blockId, markdown, { quote: markdown.slice(start, end), range: { start, end } });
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
