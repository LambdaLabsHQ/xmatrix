"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactPortal } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";
import { unwrapMarkdownLinks, type PageLinkAnchor } from "@xmatrix/protocol";
import { pageDocBlocks } from "@xmatrix/protocol/page-document";
import type { PageComment } from "@/lib/pages/page-client";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "@/components/dashboard/collaborative-selection";
import {
  INLINE_COMMENT_SLOT_CLASS_NAME,
  mapsEqualAlignments,
  type InlineCommentAnchorAlignment,
} from "@/components/dashboard/inline-comment-anchor-layout";
import {
  measureProseMirrorInlineCommentLayout,
  observeProseMirrorCommentLayout,
  resolveProseMirrorInlineCommentPlacement,
  resolveProseMirrorInlineCommentWidgetDom,
  type ProseMirrorCommentMeasurementTarget,
} from "@/components/dashboard/prosemirror-inline-comment-layout";
import { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } from "@/components/dashboard/live-block-editor-helpers";
import {
  advanceTrackedCommentAnchorRange,
  findAnchorQuoteRange,
  type TrackedCommentAnchorState,
} from "@/components/dashboard/reduction-request";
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
  readonly draftId?: number;
  readonly blockId: string;
  readonly anchor: PageLinkAnchor;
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
  readonly anchor: PageLinkAnchor | null;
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

function fallbackPosForSection(doc: DocNode, blockId: string, defaultPos: number): number {
  if (!blockId) return defaultPos;
  const block = pageDocBlocks(doc).find((entry) => entry.id === blockId);
  if (!block) return defaultPos;
  const heading = doc.nodeAt(block.pos);
  if (!heading) return defaultPos;
  return Math.min(block.pos + heading.nodeSize, doc.content.size);
}

function stripSimpleInlineMarkdown(quote: string): string {
  return unwrapMarkdownLinks(quote)
    .replace(/[*_`~]+/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function findQuoteRangeInSection(
  doc: DocNode,
  quote: string,
  minPos: number,
  maxPos: number,
): { from: number; to: number } | null {
  const plainFallback = stripSimpleInlineMarkdown(quote);
  const candidates = plainFallback && plainFallback !== quote ? [quote, plainFallback] : [quote];
  let found: { from: number; to: number } | null = null;
  for (const needle of candidates) {
    doc.nodesBetween(minPos, maxPos, (node, pos) => {
      if (found) return false;
      if (!node.isTextblock) return true;
      const text = node.textContent;
      const index = text.indexOf(needle);
      if (index === -1) return false;
      let offset = 0;
      let from = -1;
      let to = -1;
      const targetEnd = index + needle.length;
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
    if (found) return found;
  }
  return null;
}

function resolveInlineEntryRange(
  state: EditorState,
  fragment: Y.XmlFragment,
  entry: InlineSlotEntry,
  markdownCache?: { readonly doc: DocNode; body?: string },
  anchorTracker?: Map<string, TrackedCommentAnchorState>,
): { from: number; to: number } | null {
  const { doc } = state;
  const readBody = (): string => {
    if (markdownCache) {
      markdownCache.body ??= editableMarkdownOf(markdownCache.doc);
      return markdownCache.body;
    }
    return editableMarkdownOf(doc);
  };
  const passage = entry.anchor?.passage;
  if (passage?.kind === "detached") return null;
  const anchorSignature = `${entry.quote}\u0000${entry.anchor?.range?.start ?? ""}:${entry.anchor?.range?.end ?? ""}`;
  const relative = passage?.relative;
  // A socket can share the initial epoch with storage but have different
  // client IDs for subsequently inserted items. Resolve endpoints as a pair.
  const local = entry.anchor;
  const resolve = (points: Pick<NonNullable<typeof local>, "from" | "to"> | undefined) => {
    const from = points ? anchorPosition(state, fragment, points.from) : null;
    const to = points ? anchorPosition(state, fragment, points.to) : null;
    return from !== null && to !== null ? { from, to } : undefined;
  };
  const saved = relative && fragment.doc?.getMap("document").get("epoch") === relative.epoch
    ? resolve(relative) : undefined;
  const { from: rawFrom, to: rawTo } = saved ?? resolve(local ?? undefined) ?? { from: null, to: null };
  if (rawFrom !== null && rawTo !== null && rawFrom === rawTo && (passage || entry.isDraft)) return null;
  if (rawFrom !== null && rawTo !== null && rawFrom < rawTo && rawTo <= doc.content.size) {
    if (passage) return { from: rawFrom, to: rawTo };
    if (anchorTracker) {
      const body = readBody();
      const liveText = doc.textBetween(rawFrom, rawTo, "\n", " ").trim();
      const matched = liveText ? findAnchorQuoteRange(body, liveText, entry.anchor?.range) : null;
      if (matched) {
        anchorTracker.set(entry.id, { signature: anchorSignature, baseBody: body, baseRange: matched });
      }
    }
    return { from: rawFrom, to: rawTo };
  }
  if (passage) {
    // The Y.Doc may have been rebuilt. A structural position belongs to the
    // committed text only. Never search the page for an identical quotation.
    const { from, to } = passage;
    return from >= 0 && to > from && to <= doc.content.size
      && doc.textBetween(from, to, " ", " ").trim().slice(0, 1000) === entry.quote ? { from, to } : null;
  }
  const quote = entry.quote.trim();
  const body = readBody();
  if (entry.anchor?.range) {
    const byRange = anchorTracker
      ? advanceTrackedCommentAnchorRange(anchorTracker, {
          id: entry.id,
          body,
          quote,
          range: entry.anchor.range,
        })
      : findAnchorQuoteRange(body, quote, entry.anchor.range);
    if (byRange) {
      const from = proseMirrorPosOfMarkdownOffset(doc, byRange.start, body);
      const to = proseMirrorPosOfMarkdownOffset(doc, byRange.end, body);
      if (from < to && to <= doc.content.size) return { from, to };
    }
  }
  if (!quote) return null;
  let sectionMatch: { from: number; to: number } | null = null;
  if (entry.blockId) {
    const blocks = pageDocBlocks(doc);
    const blockIdx = blocks.findIndex((item) => item.id === entry.blockId);
    if (blockIdx !== -1) {
      const startPos = blocks[blockIdx]!.pos;
      const endPos = blocks[blockIdx + 1]?.pos ?? doc.content.size;
      sectionMatch = findQuoteRangeInSection(doc, quote, startPos, endPos);
    }
  }
  const exactPm = sectionMatch ?? findQuoteRangeInSection(doc, quote, 0, doc.content.size);
  if (exactPm) {
    if (anchorTracker) {
      const matched = findAnchorQuoteRange(body, quote, entry.anchor?.range);
      if (matched) {
        anchorTracker.set(entry.id, { signature: anchorSignature, baseBody: body, baseRange: matched });
      }
    }
    return exactPm;
  }
  if (anchorTracker) {
    const tracked = advanceTrackedCommentAnchorRange(anchorTracker, {
      id: entry.id,
      body,
      quote,
      range: entry.anchor?.range,
    });
    if (tracked) {
      const from = proseMirrorPosOfMarkdownOffset(doc, tracked.start, body);
      const to = proseMirrorPosOfMarkdownOffset(doc, tracked.end, body);
      if (from < to && to <= doc.content.size) return { from, to };
    }
  }
  return null;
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
  anchorTracker?: Map<string, TrackedCommentAnchorState>,
): DecorationSet {
  if (mounts.length === 0) return DecorationSet.empty;
  const { doc } = state;
  const markdownCache: { readonly doc: DocNode; body?: string } = { doc };
  const decorations: Decoration[] = [];
  for (const { entry, element } of mounts) {
    const resolvedRange = resolveInlineEntryRange(state, fragment, entry, markdownCache, anchorTracker);
    const placement = resolveProseMirrorInlineCommentPlacement(
      doc,
      resolvedRange,
      visualLinePosById.get(entry.id),
    );
    if (placement.mode === "inline_passage") {
      const isFocused = entry.isDraft || focusedCommentId === entry.id;
      const inlineAttrs: Record<string, string> = {
        class: isFocused
          ? "app-collaborative-selection app-reduction-anchor page-discussion page-discussion-focus"
          : "app-collaborative-selection app-reduction-anchor page-discussion",
        "data-reduction-anchor": "true",
        "data-comment-id": entry.id,
        style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR, entry.isDraft),
      };
      if (!entry.isDraft) inlineAttrs["data-conversation"] = `comment:${entry.id}`;
      const widgetDom = resolveProseMirrorInlineCommentWidgetDom(element, placement.tableRow);
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, inlineAttrs),
        Decoration.widget(placement.slotPos, widgetDom, {
          side: placement.splitInline ? 1 : -1,
          key: placement.tableRow ? `${entry.key}:tr` : entry.key,
          stopEvent: () => true,
          ignoreSelection: true,
        }),
      );
    } else {
      const fallbackPos = fallbackPosForSection(doc, entry.blockId, placement.widgetPos);
      const widgetDom = resolveProseMirrorInlineCommentWidgetDom(element, undefined);
      decorations.push(
        Decoration.widget(fallbackPos, widgetDom, {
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
        anchor: item.anchor,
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
        anchor: draft.anchor,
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
    const sameCommentCursors = (
      a: ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>,
      b: ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>,
    ): boolean => {
      if (a === b) return true;
      if (a.size !== b.size) return false;
      for (const [commentId, listA] of a) {
        const listB = b.get(commentId);
        if (!listB || listA.length !== listB.length) return false;
        for (let i = 0; i < listA.length; i += 1) {
          const itemA = listA[i]!;
          const itemB = listB[i]!;
          if (
            itemA.actorKey !== itemB.actorKey
            || itemA.actorKind !== itemB.actorKind
            || itemA.actorId !== itemB.actorId
            || itemA.label !== itemB.label
            || itemA.color !== itemB.color
            || itemA.live !== itemB.live
            || itemA.statusText !== itemB.statusText
          ) {
            return false;
          }
        }
      }
      return true;
    };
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
      setCursorsByComment((prev) => (sameCommentCursors(prev, next) ? prev : next));
    };
    const onAwarenessChange = (changes: { added: number[]; updated: number[]; removed: number[] }) => {
      const own = awareness.clientID;
      let hasRemote = false;
      for (const id of changes.added) if (id !== own) { hasRemote = true; break; }
      if (!hasRemote) for (const id of changes.updated) if (id !== own) { hasRemote = true; break; }
      if (!hasRemote) for (const id of changes.removed) if (id !== own) { hasRemote = true; break; }
      if (!hasRemote) return;
      readCursors();
    };
    readCursors();
    awareness.on("change", onAwarenessChange);
    return () => {
      awareness.off("change", onAwarenessChange);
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
  const anchorTrackerRef = useRef<Map<string, TrackedCommentAnchorState>>(new Map());
  const focusedRef = useRef<string | null>(focusedCommentId);
  focusedRef.current = focusedCommentId;
  const pendingMeasureAfterImeRef = useRef(false);

  const triggerRefresh = useCallback((activeView: EditorView) => {
    if (activeView.isDestroyed) return;
    activeView.dispatch(activeView.state.tr.setMeta(pageInlineCommentsKey, true));
  }, []);

  const measureInlineSlots = useCallback((activeView: EditorView) => {
    const markdownCache: { readonly doc: DocNode; body?: string } = { doc: activeView.state.doc };
    const targets: ProseMirrorCommentMeasurementTarget[] = mountsRef.current.map(({ entry, element }) => ({
      id: entry.id,
      element,
      resolveRange: (targetView) =>
        resolveInlineEntryRange(targetView.state, fragment, entry, markdownCache, anchorTrackerRef.current),
    }));
    if (targets.length === 0 || activeView.isDestroyed) return;
    if (activeView.composing) {
      pendingMeasureAfterImeRef.current = true;
      return;
    }
    pendingMeasureAfterImeRef.current = false;
    const measured = measureProseMirrorInlineCommentLayout(activeView, targets, visualLinePosRef.current);
    if (!measured) return;
    if (measured.linePos !== visualLinePosRef.current) {
      visualLinePosRef.current = measured.linePos;
      triggerRefresh(activeView);
    }
    setAlignments((prev) => (mapsEqualAlignments(prev, measured.alignments) ? prev : measured.alignments));
  }, [fragment, triggerRefresh]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed) return;
    const prevElements = new Map(mountsRef.current.map((mount) => [mount.entry.key, mount.element]));
    const nextMounts = entries.map((entry) => {
      const element = prevElements.get(entry.key) ?? view.dom.ownerDocument.createElement("div");
      element.dataset.inlineCommentSlot = "true";
      markForeignEditorUiRoot(element);
      element.className = `${INLINE_COMMENT_SLOT_CLASS_NAME} select-text`;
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
    return observeProseMirrorCommentLayout(
      view,
      () => measureInlineSlots(view),
      pendingMeasureAfterImeRef,
    );
  }, [entries, measureInlineSlots, triggerRefresh, view]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed || mountsRef.current.length === 0) return;
    measureInlineSlots(view);
  }, [doc, measureInlineSlots, view]);

  useLayoutEffect(() => {
    if (!view || view.isDestroyed || mountsRef.current.length === 0) return;
    triggerRefresh(view);
  }, [focusedCommentId, triggerRefresh, view]);

  const decorationCacheRef = useRef<{
    readonly doc: DocNode;
    readonly mounts: readonly InlineSlotMount[];
    readonly focused: string | null;
    readonly visualLinePos: ReadonlyMap<string, number>;
    readonly set: DecorationSet;
  } | null>(null);

  const getDecorations = useCallback(
    (state: EditorState): DecorationSet | null => {
      const currentMounts = mountsRef.current;
      if (currentMounts.length === 0) return null;
      const currentFocused = focusedRef.current;
      const currentLinePos = visualLinePosRef.current;
      const cached = decorationCacheRef.current;
      if (
        cached
        && cached.doc === state.doc
        && cached.mounts === currentMounts
        && cached.focused === currentFocused
        && cached.visualLinePos === currentLinePos
      ) {
        return cached.set;
      }
      const set = buildPageInlineCommentDecorations(
        state,
        fragment,
        currentMounts,
        currentFocused,
        currentLinePos,
        anchorTrackerRef.current,
      );
      decorationCacheRef.current = {
        doc: state.doc,
        mounts: currentMounts,
        focused: currentFocused,
        visualLinePos: currentLinePos,
        set,
      };
      return set;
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
