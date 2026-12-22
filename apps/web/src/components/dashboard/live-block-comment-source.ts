import { followPassage } from "../document/document-relative-passage";
import type { EditorView } from "prosemirror-view";
import { documentPassageTransform, markdownToPageDocSources, passageOfSourceRange, sourceRangeOfPassage } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { editableMarkdownOf, markdownCursorOffsetsOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import { restoreEditorTail } from "./live-block-editor-utils";
import {
  blockCommentDraft, editorQuoteRange, tableCellCommentAnchor,
  type AnchorTextRange, type CommentDraftAnchor,
} from "./reduction-request";

export interface CommentSource {
  readonly body: string;
  draft(blockId: string, from: number, to: number, cell: boolean, view?: EditorView): CommentDraftAnchor | null;
  editorRange(range: AnchorTextRange): { from: number; to: number } | null;
}

function parseSource(body: string) {
  const parsed = markdownToPageDocSources(body);
  return { ...parsed, body, doc: restoreEditorTail(body, parsed.doc) };
}

function savedCommentSource({ doc, sources, ends, body }: ReturnType<typeof parseSource>): CommentSource {
  return {
    body,
    draft(blockId, from, to, _cell, view) {
      const range = sourceRangeOfPassage({ doc, sources, ends }, from, to);
      const text = doc.textBetween(from, to, " ", " ");
      if (!range || !text.trim()) return null;
      const { start, end } = range;
      const follow = view && followPassage(view, from, to);
      const original = blockCommentDraft(blockId, body, { quote: body.slice(start, end), range: { start, end } });
      const detached = (): CommentDraftAnchor => ({
        ...original,
        detached: true,
        range: { start: 0, end: 0 },
        documentRange: {
          anchor: { blockId, charOffset: 0 },
          focus: { blockId, charOffset: 0 },
          quote: original.quote,
        },
      });
      return {
        ...original,
        projectSelection(next) {
          const live = follow?.();
          if (live === null) return detached();
          if (next === body && !live) return original;
          const parsed = parseSource(next);
          if (live) {
            if (live.doc.eq(parsed.doc)) {
              return savedCommentSource(parsed).draft(blockId, live.from, live.to, false) ?? detached();
            }
            if (next === body) {
              return createCommentSource()(live.doc).draft(blockId, live.from, live.to, false) ?? detached();
            }
            const moved = documentPassageTransform(body, next)(range);
            return moved
              ? savedCommentSource(parsed).draft(blockId, moved.passage.from, moved.passage.to, false) ?? detached()
              : detached();
          }
          if (parsed.doc.eq(doc)) return savedCommentSource(parsed).draft(blockId, from, to, false) ?? detached();
          const moved = documentPassageTransform(body, next)(range);
          if (!moved) return detached();
          return savedCommentSource(parsed).draft(blockId, moved.passage.from, moved.passage.to, false) ?? detached();
        },
      };
    },
    editorRange(range) {
      const found = passageOfSourceRange({ doc, sources, ends }, range);
      return found && { from: found.from, to: found.to };
    },
  };
}

/** Parse on first comment, once per committed body. A Markdown round trip
 * preserves the document tree but can change every offset after a table.
 * Keep both directions of the projection bound to the same source. */
export function createCommentSource(markdown?: string): (doc: DocNode) => CommentSource {
  let parsed: ReturnType<typeof parseSource> | undefined;
  const pending = new WeakMap<DocNode, CommentSource>();
  return doc => {
    if (markdown !== undefined) {
      parsed ??= parseSource(markdown);
      if (parsed.doc.eq(doc)) return savedCommentSource(parsed);
    }

    // A new or locally edited document will be saved in the editor's
    // serialization. Never apply the previous revision's map to this tree.
    const cached = pending.get(doc);
    if (cached) return cached;
    const body = editableMarkdownOf(doc);
    const current = parseSource(body);
    if (doc.eq(current.doc)) {
      const source = savedCommentSource(current);
      pending.set(doc, source);
      return source;
    }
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
