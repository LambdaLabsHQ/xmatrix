"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { commentSlotPlacementDecision } from "@xmatrix/core-mbt";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "./live-block-editor-helpers";
import { findAnchorQuoteRange, type ReductionAnchorReference } from "./reduction-request";

interface CommentMount {
  readonly anchor: ReductionAnchorReference;
  readonly element: HTMLElement;
}

interface CommentDecorationCache {
  doc: DocNode;
  decorations: Decoration[];
}

/**
 * Decorations for the hosted comment anchors & inline avatar pins of one document.
 *
 * `DecorationSet.add` / `create` null out array slots they move into child
 * nodes. The list is cached for the same doc, so every return is a copy.
 * Handing the cached array itself to the view throws TypeError in `byPos`
 * on the next update (WEB-18).
 */
export function liveBlockCommentDecorationList(
  doc: DocNode,
  mounts: readonly CommentMount[],
  cache: { current: CommentDecorationCache | null },
): Decoration[] {
  if (mounts.length === 0) return [];
  if (cache.current?.doc === doc) return cache.current.decorations.slice();
  const body = editableMarkdownOf(doc);
  const decorations: Decoration[] = [];
  for (const { anchor, element } of mounts) {
    const isDraft = anchor.commentMessageId === "__draft__";
    const range = findAnchorQuoteRange(body, anchor.quote, anchor.range);
    const from = range ? proseMirrorPosOfMarkdownOffset(doc, range.start, body) : 0;
    const to = range ? proseMirrorPosOfMarkdownOffset(doc, range.end, body) : 0;
    let resolved = range && from < to ? doc.resolve(Math.min(from + 1, to)) : null;
    if (range && from < to && (!resolved || !resolved.parent.isTextblock)) {
      for (let pos = from; pos <= to; pos += 1) {
        const candidate = doc.resolve(pos);
        if (candidate.parent.isTextblock) {
          resolved = candidate;
          break;
        }
      }
    }
    const inTextblock = Boolean(resolved?.parent.isTextblock);
    const placement = commentSlotPlacementDecision({
      hasInlineRange: Boolean(range),
      fromPos: from,
      toPos: to,
      inTextblock,
      textblockAfter: inTextblock && resolved ? resolved.after() : doc.content.size,
      docEnd: doc.content.size,
    });
    const widgetKey = anchor.stableKey ?? anchor.commentMessageId;
    if (placement.mode === "inline_passage") {
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, {
          class: "app-collaborative-selection app-reduction-anchor",
          "data-reduction-anchor": "true",
          "data-comment-id": anchor.commentMessageId,
          style: `${commentAnchorStyle(REDUCTION_ANCHOR_COLOR, isDraft)} cursor: pointer;`,
        }),
      );
      if (!isDraft) {
        decorations.push(
          Decoration.widget(placement.highlightTo, element, {
            side: 1,
            key: widgetKey,
            stopEvent: () => true,
            ignoreSelection: true,
          }),
        );
      }
    } else if (!isDraft) {
      decorations.push(
        Decoration.widget(placement.widgetPos, element, {
          side: 1,
          key: widgetKey,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    }
  }
  cache.current = { doc, decorations };
  return decorations.slice();
}

export function useLiveBlockComments(
  view: EditorView | null,
  anchors: readonly ReductionAnchorReference[] | undefined,
  renderPinSlot: ((ids: readonly string[]) => ReactNode) | undefined,
) {
  const [mounts, setMounts] = useState<readonly CommentMount[]>([]);
  const mountsRef = useRef<readonly CommentMount[]>([]);
  const cache = useRef<CommentDecorationCache | null>(null);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const oldMounts = new Map(
      mountsRef.current.map((mount) => [mount.anchor.stableKey ?? mount.anchor.commentMessageId, mount.element]),
    );
    const next = (anchors ?? []).map((anchor) => {
      const mountKey = anchor.stableKey ?? anchor.commentMessageId;
      const element = oldMounts.get(mountKey) ?? view.dom.ownerDocument.createElement("span");
      element.dataset.inlineCommentSlot = "true";
      element.className = "ml-1 inline-flex items-center align-middle";
      return { anchor, element };
    });
    if (next.length === 0 && mountsRef.current.length === 0) return;
    mountsRef.current = next;
    cache.current = null;
    view.setProps({});
    setMounts(next);
  }, [view, anchors]);

  const decorationsFor = useCallback(
    (doc: DocNode): Decoration[] => liveBlockCommentDecorationList(doc, mountsRef.current, cache),
    [],
  );

  return {
    decorationsFor,
    portals: renderPinSlot && mounts
      .filter(({ anchor }) => anchor.commentMessageId !== "__draft__")
      .map(({ anchor, element }) =>
        createPortal(
          renderPinSlot([anchor.commentMessageId]),
          element,
          anchor.stableKey ?? anchor.commentMessageId,
        )),
  };
}
