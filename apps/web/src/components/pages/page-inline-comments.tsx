"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactPortal } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";
import { commentSlotPlacementDecision, commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import { pageDocBlocks } from "@xmatrix/protocol/page-document";
import type { PageComment } from "@/lib/pages/page-client";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "@/components/dashboard/collaborative-selection";
import {
  computeInlineCommentAlignment,
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  lastNonEmptyClientRect,
  type InlineCommentAnchorAlignment,
} from "@/components/dashboard/inline-comment-anchor-layout";
import {
  escapeAttrValue,
  findProseMirrorVisualLineEndPos,
  mapsEqualAlignments,
  mapsEqualNumbers,
} from "@/components/dashboard/live-block-comments";
import type { CommentThreadLocalCursor } from "@/components/dashboard/reduction-request-card";
import {
  collectPageCommentAwarenessCursors,
  type PageCommentAwarenessCursor,
} from "./page-cursor-dom";
import {
  anchorPosition,
  type CursorAppearanceResolver,
  type CursorPresence,
} from "./page-editor-setup";
import { PageCommentBox, type PageCommentText } from "./page-comment-box";
import { PageCommentCard } from "./page-comment-card";

const DRAFT_COMMENT_ID = "__page_comment_draft__";

export interface PageInlineCommentDraft {
  readonly blockId: string;
  readonly anchor: { readonly quote: string; readonly from: unknown; readonly to: unknown };
  readonly text: string;
}

export interface PageInlineCommentHandlers {
  readonly comments: readonly PageComment[];
  readonly canResolve: boolean;
  readonly resolvingCommentIds: ReadonlySet<string>;
  readonly promotingCommentIds: ReadonlySet<string>;
  readonly hasAiResolver: boolean;
  readonly onReply: (commentId: string, body: string) => Promise<void> | void;
  readonly onResolve: (comment: PageComment) => Promise<void> | void;
  readonly onForceResolve?: (commentId: string) => Promise<void> | void;
  readonly onPromote: (comment: PageComment) => Promise<void> | void;
  readonly onOpenPromoted: (conversationId: string) => void;
}

interface InlineSlotEntry {
  readonly id: string;
  readonly key: string;
  readonly isDraft: boolean;
  readonly blockId: string;
  readonly quote: string;
  readonly anchor: { readonly from: unknown; readonly to: unknown } | null;
  readonly comment?: PageComment;
}

interface InlineSlotMount {
  readonly entry: InlineSlotEntry;
  readonly element: HTMLDivElement;
}

export const pageInlineCommentsKey = new PluginKey("page-inline-comments");

/** ProseMirror plugin delegating inline Page comment decorations to the React mount controller. */
export function pageInlineCommentsPlugin(
  getDecorations: () => ((state: EditorState) => DecorationSet | null) | undefined,
): Plugin {
  return new Plugin({
    key: pageInlineCommentsKey,
    props: {
      decorations: (state) => getDecorations()?.(state) ?? null,
    },
  });
}

function resolveTextblockForRange(doc: DocNode, from: number, to: number) {
  const resolved = doc.resolve(Math.min(from + 1, to));
  if (resolved.parent.isTextblock) return resolved;
  for (let pos = from; pos <= to; pos += 1) {
    const candidate = doc.resolve(pos);
    if (candidate.parent.isTextblock) return candidate;
  }
  return null;
}

function fallbackPosForSection(doc: DocNode, blockId: string, defaultPos: number): number {
  if (!blockId) return defaultPos;
  const block = pageDocBlocks(doc).find((entry) => entry.id === blockId);
  if (!block) return defaultPos;
  const heading = doc.nodeAt(block.pos);
  if (!heading) return defaultPos;
  return Math.min(block.pos + heading.nodeSize, doc.content.size);
}

function findQuoteRangeInSection(
  doc: DocNode,
  quote: string,
  minPos: number,
  maxPos: number,
): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  doc.nodesBetween(minPos, maxPos, (node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return true;
    const text = node.textContent;
    const index = text.indexOf(quote);
    if (index === -1) return false;
    let offset = 0;
    let from = -1;
    let to = -1;
    const targetEnd = index + quote.length;
    node.descendants((child, childPos) => {
      if (!child.isText || !child.text) return;
      const start = offset;
      const end = offset + child.text.length;
      if (from === -1 && end > index) from = pos + 1 + childPos + Math.max(0, index - start);
      if (to === -1 && end >= targetEnd) to = pos + 1 + childPos + Math.max(0, targetEnd - start);
      offset = end;
    });
    if (from !== -1 && to !== -1 && from < to) {
      found = { from, to };
      return false;
    }
    return false;
  });
  return found;
}

function resolveInlineEntryRange(
  state: EditorState,
  fragment: Y.XmlFragment,
  entry: InlineSlotEntry,
): { from: number; to: number } | null {
  const { doc } = state;
  const rawFrom = entry.anchor ? anchorPosition(state, fragment, entry.anchor.from) : null;
  const rawTo = entry.anchor ? anchorPosition(state, fragment, entry.anchor.to) : null;
  if (rawFrom !== null && rawTo !== null && rawFrom < rawTo && rawTo <= doc.content.size) {
    return { from: rawFrom, to: rawTo };
  }
  const quote = entry.quote.trim();
  if (!quote) return null;
  if (entry.blockId) {
    const blocks = pageDocBlocks(doc);
    const blockIdx = blocks.findIndex((item) => item.id === entry.blockId);
    if (blockIdx !== -1) {
      const startPos = blocks[blockIdx]!.pos;
      const endPos = blocks[blockIdx + 1]?.pos ?? doc.content.size;
      const scoped = findQuoteRangeInSection(doc, quote, startPos, endPos);
      if (scoped) return scoped;
    }
  }
  return findQuoteRangeInSection(doc, quote, 0, doc.content.size);
}

/**
 * Pure decoration builder placing each open Page comment and active comment draft
 * directly below the visual line of its highlighted passage (with section/doc-end fallback).
 */
export function buildPageInlineCommentDecorations(
  state: EditorState,
  fragment: Y.XmlFragment,
  mounts: readonly InlineSlotMount[],
  focusedCommentId: string | null,
  visualLinePosById: ReadonlyMap<string, number>,
): DecorationSet {
  if (mounts.length === 0) return DecorationSet.empty;
  const { doc } = state;
  const decorations: Decoration[] = [];
  for (const { entry, element } of mounts) {
    const resolvedRange = resolveInlineEntryRange(state, fragment, entry);
    const hasInlineRange = resolvedRange !== null;
    const from = resolvedRange?.from ?? 0;
    const to = resolvedRange?.to ?? 0;
    const resolved = hasInlineRange ? resolveTextblockForRange(doc, from, to) : null;
    const inTextblock = Boolean(resolved?.parent.isTextblock);
    const placement = commentSlotPlacementDecision({
      hasInlineRange,
      fromPos: from,
      toPos: to,
      inTextblock,
      textblockAfter: inTextblock && resolved ? resolved.after() : doc.content.size,
      docEnd: doc.content.size,
    });
    if (placement.mode === "inline_passage") {
      const isFocused = entry.isDraft || focusedCommentId === entry.id;
      const canSplitBlock = Boolean(
        inTextblock
        && resolved
        && resolved.parent.type.name !== "code_block"
        && visualLinePosById.has(entry.id),
      );
      const textblockEnd = inTextblock && resolved ? resolved.end() : placement.widgetPos;
      const measuredLineEnd = visualLinePosById.get(entry.id) ?? textblockEnd;
      const visualSlot = commentVisualLineSlotPos({
        canSplitBlock,
        anchorEndPos: placement.highlightTo,
        lineEndPos: measuredLineEnd,
        blockEndPos: textblockEnd,
        blockAfterPos: placement.widgetPos,
      });
      const inlineAttrs: Record<string, string> = {
        class: isFocused
          ? "app-collaborative-selection app-reduction-anchor page-discussion page-discussion-focus"
          : "app-collaborative-selection app-reduction-anchor page-discussion",
        "data-reduction-anchor": "true",
        "data-comment-id": entry.id,
        style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR, entry.isDraft),
      };
      if (!entry.isDraft) inlineAttrs["data-conversation"] = `comment:${entry.id}`;
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, inlineAttrs),
        Decoration.widget(visualSlot.slotPos, element, {
          side: visualSlot.splitInline ? 1 : -1,
          key: entry.key,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    } else {
      const fallbackPos = fallbackPosForSection(doc, entry.blockId, placement.widgetPos);
      decorations.push(
        Decoration.widget(fallbackPos, element, {
          side: 1,
          key: entry.key,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    }
  }
  return DecorationSet.create(doc, decorations);
}

/**
 * Mounts open Page comments and the active comment draft inline under their anchored
 * passages inside `PageEditor`, matching Channel inline comments (`live-block-comments.tsx`).
 */
export function usePageInlineComments(input: {
  readonly view: EditorView | null;
  readonly doc: DocNode | null;
  readonly fragment: Y.XmlFragment;
  readonly awareness: Awareness;
  readonly localCursor?: CommentThreadLocalCursor;
  readonly cursorPresence?: () => CursorPresence;
  readonly cursorAppearance?: () => CursorAppearanceResolver | undefined;
  readonly handlers: PageInlineCommentHandlers | undefined;
  readonly draft: PageInlineCommentDraft | null;
  readonly focusedConversationId: string | null;
  readonly onFocusConversation: ((conversationId: string | null) => void) | undefined;
  readonly onDraftText: (text: string) => void;
  readonly onDraftSend: (comment: PageCommentText) => void;
  readonly onDraftClose: (away?: boolean) => void;
}): {
  readonly getDecorations: (state: EditorState) => DecorationSet | null;
  readonly portals: readonly ReactPortal[];
  readonly openCommentIds: ReadonlySet<string>;
} {
  const {
    view,
    doc,
    fragment,
    awareness,
    localCursor,
    cursorPresence,
    cursorAppearance,
    handlers,
    draft,
    focusedConversationId,
    onFocusConversation,
    onDraftText,
    onDraftSend,
    onDraftClose,
  } = input;

  const focusedCommentId = focusedConversationId?.startsWith("comment:")
    ? focusedConversationId.slice("comment:".length)
    : null;

  const entries = useMemo<readonly InlineSlotEntry[]>(() => {
    const openComments = (handlers?.comments ?? [])
      .filter((item) => item.status !== "resolved")
      .map<InlineSlotEntry>((item) => ({
        id: item.commentId,
        key: `page-comment:${item.commentId}`,
        isDraft: false,
        blockId: item.blockId,
        quote: item.anchor?.quote ?? "",
        anchor: item.anchor ? { from: item.anchor.from, to: item.anchor.to } : null,
        comment: item,
      }));
    if (!draft) return openComments;
    return [
      ...openComments,
      {
        id: DRAFT_COMMENT_ID,
        key: `page-comment:${DRAFT_COMMENT_ID}`,
        isDraft: true,
        blockId: draft.blockId,
        quote: draft.anchor.quote,
        anchor: { from: draft.anchor.from, to: draft.anchor.to },
      },
    ];
  }, [draft, handlers?.comments]);

  const openCommentIds = useMemo<ReadonlySet<string>>(
    () => new Set(entries.filter((entry) => !entry.isDraft).map((entry) => entry.id)),
    [entries],
  );

  const cursorPresenceRef = useRef(cursorPresence);
  cursorPresenceRef.current = cursorPresence;
  const cursorAppearanceRef = useRef(cursorAppearance);
  cursorAppearanceRef.current = cursorAppearance;

  const [cursorsByComment, setCursorsByComment] = useState<ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>>(
    () => new Map(),
  );

  useEffect(() => {
    const readCursors = () => {
      const presenceFn = cursorPresenceRef.current?.();
      const appearanceFn = cursorAppearanceRef.current?.();
      const states = awareness.getStates() as ReadonlyMap<number, Record<string, unknown>>;
      const next = collectPageCommentAwarenessCursors(states, {
        ownClientId: awareness.clientID,
        presenceOf: presenceFn
          ? (clientId) => {
              const state = states.get(clientId);
              return state ? presenceFn(state) : null;
            }
          : undefined,
        meta: awareness.meta,
        resolveAppearance: appearanceFn ? (state) => appearanceFn(state) : undefined,
      });
      setCursorsByComment(next);
    };
    readCursors();
    awareness.on("change", readCursors);
    return () => {
      awareness.off("change", readCursors);
    };
  }, [awareness]);

  const setCommentAwareness = useCallback(
    (blockId: string, commentId: string | null, activity: "viewing" | "editing" | null) => {
      if (!activity || !commentId) {
        if (awareness.getLocalState()?.commentId) {
          awareness.setLocalStateField("commentId", null);
        }
        return;
      }
      if (blockId) awareness.setLocalStateField("block", blockId);
      awareness.setLocalStateField("commentId", commentId);
      awareness.setLocalStateField("activity", activity);
    },
    [awareness],
  );

  const [mounts, setMounts] = useState<readonly InlineSlotMount[]>([]);
  const [alignments, setAlignments] = useState<ReadonlyMap<string, InlineCommentAnchorAlignment>>(() => new Map());
  const mountsRef = useRef<readonly InlineSlotMount[]>([]);
  const visualLinePosRef = useRef<ReadonlyMap<string, number>>(new Map());
  const focusedRef = useRef<string | null>(focusedCommentId);
  focusedRef.current = focusedCommentId;

  const triggerRefresh = useCallback((activeView: EditorView) => {
    if (activeView.isDestroyed) return;
    activeView.dispatch(activeView.state.tr.setMeta(pageInlineCommentsKey, true));
  }, []);

  const measureInlineSlots = useCallback((activeView: EditorView) => {
    const currentMounts = mountsRef.current;
    if (currentMounts.length === 0 || activeView.isDestroyed) return;

    const ownerDoc = activeView.dom.ownerDocument;
    const activeEl = ownerDoc.activeElement instanceof HTMLElement ? ownerDoc.activeElement : null;
    const preserveFocus = Boolean(activeEl && currentMounts.some((mount) => mount.element.contains(activeEl)));
    const textSelection =
      preserveFocus && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)
        ? {
            start: activeEl.selectionStart,
            end: activeEl.selectionEnd,
            direction: activeEl.selectionDirection ?? undefined,
          }
        : null;

    for (const mount of currentMounts) mount.element.style.display = "none";

    const nextLinePos = new Map<string, number>();
    const nextAlignments = new Map<string, InlineCommentAnchorAlignment>();
    const editorRect = activeView.dom.getBoundingClientRect();

    try {
      for (const { entry } of currentMounts) {
        const spans = activeView.dom.querySelectorAll(`[data-comment-id="${escapeAttrValue(entry.id)}"]`);
        const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
        const anchorRect = lastSpan ? lastNonEmptyClientRect(lastSpan) : null;
        if (!lastSpan || !anchorRect) {
          nextAlignments.set(entry.id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
          continue;
        }
        const blockEl = lastSpan.closest("p, li, h1, h2, h3, h4, h5, h6, pre, blockquote");
        const containerRect =
          blockEl && blockEl.getBoundingClientRect().width > 0
            ? blockEl.getBoundingClientRect()
            : editorRect;
        nextAlignments.set(
          entry.id,
          computeInlineCommentAlignment({
            hasAnchor: true,
            anchorLeft: anchorRect.left - containerRect.left,
            anchorRight: anchorRect.right - containerRect.left,
            containerWidth: containerRect.width,
          }),
        );

        const range = resolveInlineEntryRange(activeView.state, fragment, entry);
        if (!range) continue;
        const { from, to } = range;
        const resolved = resolveTextblockForRange(activeView.state.doc, from, to);
        if (resolved?.parent.isTextblock && resolved.parent.type.name !== "code_block") {
          const textblockEnd = resolved.end();
          const lineEndPos = findProseMirrorVisualLineEndPos(activeView, to, textblockEnd, anchorRect.bottom);
          const visualSlot = commentVisualLineSlotPos({
            canSplitBlock: true,
            anchorEndPos: to,
            lineEndPos,
            blockEndPos: textblockEnd,
            blockAfterPos: resolved.after(),
          });
          if (visualSlot.splitInline) nextLinePos.set(entry.id, visualSlot.slotPos);
        }
      }
    } finally {
      for (const mount of currentMounts) mount.element.style.display = "";
      if (preserveFocus && activeEl && ownerDoc.activeElement !== activeEl) {
        activeEl.focus({ preventScroll: true });
        if (textSelection && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)) {
          activeEl.setSelectionRange(textSelection.start, textSelection.end, textSelection.direction);
        }
      }
    }

    if (!mapsEqualNumbers(visualLinePosRef.current, nextLinePos)) {
      visualLinePosRef.current = nextLinePos;
      triggerRefresh(activeView);
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, nextAlignments) ? prev : nextAlignments));
  }, [fragment, triggerRefresh]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const prevElements = new Map(mountsRef.current.map((mount) => [mount.entry.key, mount.element]));
    const nextMounts = entries.map((entry) => {
      const element = prevElements.get(entry.key) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      element.contentEditable = "false";
      element.className = "block w-full select-text";
      return { entry, element };
    });
    if (nextMounts.length === 0 && mountsRef.current.length === 0) return;
    mountsRef.current = nextMounts;
    triggerRefresh(view);
    setMounts(nextMounts);

    if (nextMounts.length === 0) {
      visualLinePosRef.current = new Map();
      setAlignments((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }
    measureInlineSlots(view);

    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = Math.round(view.dom.getBoundingClientRect().width);
    const observer = new ResizeObserver((observed) => {
      const width = Math.round(observed[0]?.contentRect.width ?? view.dom.getBoundingClientRect().width);
      if (Math.abs(width - lastWidth) <= 1) return;
      lastWidth = width;
      measureInlineSlots(view);
    });
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [entries, measureInlineSlots, triggerRefresh, view]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed || mountsRef.current.length === 0) return;
    measureInlineSlots(view);
  }, [doc, measureInlineSlots, view]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed || mountsRef.current.length === 0) return;
    triggerRefresh(view);
  }, [focusedCommentId, triggerRefresh, view]);

  const getDecorations = useCallback(
    (state: EditorState): DecorationSet | null => {
      if (mountsRef.current.length === 0) return null;
      return buildPageInlineCommentDecorations(
        state,
        fragment,
        mountsRef.current,
        focusedRef.current,
        visualLinePosRef.current,
      );
    },
    [fragment],
  );

  const portals = useMemo<readonly ReactPortal[]>(() => {
    return mounts.flatMap(({ entry, element }) => {
      const alignment = alignments.get(entry.id);
      if (entry.isDraft && draft) {
        return [
          createPortal(
            <PageCommentBox
              text={draft.text}
              alignment={alignment}
              localCursor={localCursor}
              onPresenceChange={(activity) =>
                setCommentAwareness(draft.blockId, activity ? DRAFT_COMMENT_ID : null, activity)}
              onText={onDraftText}
              onSend={onDraftSend}
              onClose={onDraftClose}
            />,
            element,
            entry.key,
          ),
        ];
      }
      if (!entry.comment || !handlers) return [];
      const itemKey = `comment:${entry.comment.commentId}`;
      const comment = entry.comment;
      return [
        createPortal(
          <PageCommentCard
            comment={comment}
            focused={focusedCommentId === comment.commentId}
            canResolve={handlers.canResolve}
            resolving={handlers.resolvingCommentIds.has(comment.commentId)}
            promoting={handlers.promotingCommentIds.has(comment.commentId)}
            hasAiResolver={handlers.hasAiResolver}
            alignment={alignment}
            cursors={cursorsByComment.get(comment.commentId)}
            localCursor={localCursor}
            onPresenceChange={(activity) =>
              setCommentAwareness(comment.blockId, activity ? comment.commentId : null, activity)}
            onFocus={(isFocused) => onFocusConversation?.(isFocused ? itemKey : null)}
            onReply={handlers.onReply}
            onResolve={handlers.onResolve}
            onForceResolve={handlers.onForceResolve}
            onPromote={handlers.onPromote}
            onOpenPromoted={handlers.onOpenPromoted}
          />,
          element,
          entry.key,
        ),
      ];
    });
  }, [
    alignments,
    cursorsByComment,
    draft,
    focusedCommentId,
    handlers,
    localCursor,
    mounts,
    onDraftClose,
    onDraftSend,
    onDraftText,
    onFocusConversation,
    setCommentAwareness,
  ]);

  return { getDecorations, portals, openCommentIds };
}
