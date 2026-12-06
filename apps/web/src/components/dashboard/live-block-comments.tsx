"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import { findAnchorQuoteRange, type ReductionAnchorReference } from "./reduction-request";

interface CommentMount {
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLDivElement;
}

export function useLiveBlockComments(
  view: EditorView | null,
  anchors: readonly ReductionAnchorReference[] | undefined,
  renderSlot: ((ids: readonly string[]) => ReactNode) | undefined,
) {
  const [mounts, setMounts] = useState<readonly CommentMount[]>([]);
  const mountsRef = useRef<readonly CommentMount[]>([]);
  const cache = useRef<{ doc: DocNode; decorations: Decoration[] } | null>(null);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const oldMounts = new Map(mountsRef.current.map((mount) => [mount.anchor.commentMessageId, mount.element]));
    const next = (anchors ?? []).map((anchor) => {
      const element = oldMounts.get(anchor.commentMessageId) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      return { anchor, element };
    });
    if (next.length === 0 && mountsRef.current.length === 0) return;
    mountsRef.current = next;
    cache.current = null;
    view.setProps({});
    setMounts(next);
  }, [view, anchors]);

  const decorationsFor = useCallback((doc: DocNode): Decoration[] => {
    if (mountsRef.current.length === 0) return [];
    if (cache.current?.doc === doc) return cache.current.decorations;
    const body = editableMarkdownOf(doc);
    const decorations: Decoration[] = [];
    for (const { anchor, element } of mountsRef.current) {
      const range = findAnchorQuoteRange(body, anchor.quote, anchor.range);
      if (range) {
        const from = proseMirrorPosOfMarkdownOffset(doc, range.start, body);
        const to = proseMirrorPosOfMarkdownOffset(doc, range.end, body);
        if (from < to) {
          const start = doc.resolve(Math.min(from + 1, to));
          if (start.parent.isTextblock) {
            decorations.push(
              Decoration.inline(from, to, { style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR) }),
              Decoration.widget(start.after(), element, {
                side: -1,
                key: anchor.commentMessageId,
                stopEvent: () => true,
                ignoreSelection: true,
              }),
            );
            continue;
          }
        }
      }
      // Completeness fallback: if the quoted passage was edited away mid-edit,
      // keep the comment card mounted at the end of the editor instead of vanishing.
      decorations.push(
        Decoration.widget(doc.content.size, element, {
          side: 1,
          key: anchor.commentMessageId,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    }
    cache.current = { doc, decorations };
    return decorations;
  }, []);

  return {
    decorationsFor,
    portals: renderSlot && mounts.map(({ anchor, element }) =>
      createPortal(renderSlot([anchor.commentMessageId]), element, anchor.commentMessageId)),
  };
}
