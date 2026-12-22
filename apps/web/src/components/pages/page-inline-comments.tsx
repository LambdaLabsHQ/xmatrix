"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactPortal } from "react";
import { createPortal } from "react-dom";
import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { DecorationSet, type EditorView } from "prosemirror-view";
import type { Awareness } from "y-protocols/awareness";
import type * as Y from "yjs";
import { PAGE_SESSION_META_MAP, type PageLinkAnchor } from "@xmatrix/protocol";
import { pageDocBlocks } from "@xmatrix/protocol/page-document";
import type { PageComment } from "@/lib/pages/page-client";
import { INLINE_COMMENT_SLOT_CLASS_NAME } from "@/components/dashboard/inline-comment-anchor-layout";
import { useProseMirrorInlineCommentSlots } from "@/components/dashboard/live-block-comments";
import { buildProseMirrorInlineCommentDecorations } from "@/components/dashboard/prosemirror-inline-comment-layout";
import { createCommentSource } from "@/components/dashboard/live-block-comment-source";
import { editableMarkdownOf } from "@/components/dashboard/live-block-editor-helpers";
import { advanceTrackedCommentAnchorRange, findAnchorQuoteRange, type TrackedCommentAnchorState } from "@/components/dashboard/reduction-request";
import type { CommentThreadLocalCursor } from "@/components/dashboard/reduction-request-card";
import { collectPageCommentAwarenessCursors, type PageCommentAwarenessCursor } from "./page-cursor-dom";
import { anchorPosition, type CursorAppearanceResolver, type CursorPresence } from "./page-editor-setup";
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

interface InlineSlotMount { readonly entry: InlineSlotEntry; readonly element: HTMLDivElement; }

export const pageInlineCommentsKey = new PluginKey("page-inline-comments");

export function pageInlineCommentsPlugin(getDecorations: () => ((state: EditorState) => DecorationSet | null) | undefined): Plugin {
  return new Plugin({ key: pageInlineCommentsKey, props: { decorations: (state) => getDecorations()?.(state) ?? null } });
}

function fallbackPosForSection(doc: DocNode, blockId: string, defaultPos: number): number {
  const block = blockId ? pageDocBlocks(doc).find((entry) => entry.id === blockId) : undefined;
  const heading = block ? doc.nodeAt(block.pos) : null;
  return block && heading ? Math.min(block.pos + heading.nodeSize, doc.content.size) : defaultPos;
}

function resolveInlineEntryRange(
  state: EditorState,
  fragment: Y.XmlFragment,
  entry: InlineSlotEntry,
  markdownCache?: { readonly doc: DocNode; body?: string },
  anchorTracker?: Map<string, TrackedCommentAnchorState>,
  docEpoch?: string | null,
): { from: number; to: number } | null {
  const { doc } = state;
  const readBody = () => (markdownCache ? (markdownCache.body ??= editableMarkdownOf(markdownCache.doc)) : editableMarkdownOf(doc));
  const passage = entry.anchor?.passage;
  if (passage?.kind === "detached") return null;
  const resolvePair = (points: Pick<PageLinkAnchor, "from" | "to"> | null | undefined) => {
    const from = points ? anchorPosition(state, fragment, points.from) : null;
    const to = points ? anchorPosition(state, fragment, points.to) : null;
    return from !== null && to !== null ? { from, to } : undefined;
  };
  const relative = passage?.relative;
  const activeEpoch = docEpoch ?? (fragment.doc?.getMap(PAGE_SESSION_META_MAP).get("docEpoch") as string | undefined) ?? null;
  const saved = relative && activeEpoch && activeEpoch === relative.epoch ? resolvePair(relative) : undefined;
  const { from: rawFrom, to: rawTo } = saved ?? resolvePair(entry.anchor) ?? { from: null, to: null };
  if (rawFrom !== null && rawTo !== null && rawFrom === rawTo && (passage || entry.isDraft)) return null;
  if (rawFrom !== null && rawTo !== null && rawFrom < rawTo && rawTo <= doc.content.size) {
    if (!passage && anchorTracker) {
      const body = readBody();
      const liveText = doc.textBetween(rawFrom, rawTo, "\n", " ").trim();
      const matched = liveText ? findAnchorQuoteRange(body, liveText, entry.anchor?.range) : null;
      if (matched) {
        anchorTracker.set(entry.id, {
          signature: `${entry.quote}\u0000${entry.anchor?.range?.start ?? ""}:${entry.anchor?.range?.end ?? ""}`,
          baseBody: body, baseRange: matched,
        });
      }
    }
    return { from: rawFrom, to: rawTo };
  }
  if (passage) {
    const { from, to } = passage;
    return from >= 0 && to > from && to <= doc.content.size
      && doc.textBetween(from, to, " ", " ").trim().slice(0, 1000) === entry.quote ? { from, to } : null;
  }
  const quote = entry.quote.trim();
  if (!quote && !entry.anchor?.range) return null;
  const body = readBody();
  const resolved = anchorTracker
    ? advanceTrackedCommentAnchorRange(anchorTracker, { id: entry.id, body, quote, range: entry.anchor?.range })
    : findAnchorQuoteRange(body, quote, entry.anchor?.range);
  return resolved ? createCommentSource(body)(doc).editorRange(resolved) : null;
}

export function buildPageInlineCommentDecorations(
  state: EditorState,
  fragment: Y.XmlFragment,
  mounts: readonly InlineSlotMount[],
  focusedCommentId: string | null,
  visualLinePosById: ReadonlyMap<string, number>,
  anchorTracker?: Map<string, TrackedCommentAnchorState>,
  docEpoch?: string | null,
): DecorationSet {
  if (mounts.length === 0) return DecorationSet.empty;
  const { doc } = state;
  const markdownCache: { readonly doc: DocNode; body?: string } = { doc };
  return DecorationSet.create(doc, buildProseMirrorInlineCommentDecorations(
    doc,
    mounts.map(({ entry, element }) => ({
      id: entry.id, key: entry.key, element, isDraft: entry.isDraft,
      range: resolveInlineEntryRange(state, fragment, entry, markdownCache, anchorTracker, docEpoch),
      inlineClass: entry.isDraft || focusedCommentId === entry.id
        ? "app-collaborative-selection app-reduction-anchor page-discussion page-discussion-focus"
        : "app-collaborative-selection app-reduction-anchor page-discussion",
      ...(!entry.isDraft ? { conversationAttr: `comment:${entry.id}` } : {}),
      fallbackPos: (defaultPos) => fallbackPosForSection(doc, entry.blockId, defaultPos),
    })),
    visualLinePosById,
  ));
}

function sameCommentCursors(a: ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>, b: ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [id, listA] of a) {
    const listB = b.get(id);
    if (!listB || listA.length !== listB.length) return false;
    if (listA.some((x, i) => {
      const y = listB[i]!;
      return x.actorKey !== y.actorKey || x.actorKind !== y.actorKind || x.actorId !== y.actorId
        || x.label !== y.label || x.color !== y.color || x.live !== y.live || x.statusText !== y.statusText;
    })) return false;
  }
  return true;
}

export function usePageInlineComments(input: {
  readonly view: EditorView | null;
  readonly doc: DocNode | null;
  readonly fragment: Y.XmlFragment;
  readonly awareness: Awareness;
  readonly docEpoch?: string | null;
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
}): { readonly getDecorations: (state: EditorState) => DecorationSet | null; readonly portals: readonly ReactPortal[]; readonly openCommentIds: ReadonlySet<string> } {
  const { view, doc, fragment, awareness, docEpoch = null, localCursor, cursorPresence, cursorAppearance, handlers, draft, focusedConversationId, onFocusConversation, onDraftText, onDraftSend, onDraftClose } = input;
  const focusedCommentId = focusedConversationId?.startsWith("comment:") ? focusedConversationId.slice("comment:".length) : null;

  const entries = useMemo<readonly InlineSlotEntry[]>(() => {
    const openComments = (handlers?.comments ?? []).filter((item) => item.status !== "resolved").map<InlineSlotEntry>((item) => ({
      id: item.commentId, key: `page-comment:${item.commentId}`, isDraft: false,
      blockId: item.blockId, quote: item.anchor?.quote ?? "", anchor: item.anchor, comment: item,
    }));
    return draft ? [...openComments, { id: DRAFT_COMMENT_ID, key: `page-comment:${DRAFT_COMMENT_ID}`, isDraft: true, blockId: draft.blockId, quote: draft.anchor.quote, anchor: draft.anchor }] : openComments;
  }, [draft, handlers?.comments]);

  const openCommentIds = useMemo<ReadonlySet<string>>(() => new Set(entries.filter((e) => !e.isDraft).map((e) => e.id)), [entries]);
  const cursorRefs = useRef({ cursorPresence, cursorAppearance });
  cursorRefs.current = { cursorPresence, cursorAppearance };
  const [cursorsByComment, setCursorsByComment] = useState<ReadonlyMap<string, readonly PageCommentAwarenessCursor[]>>(() => new Map());

  useEffect(() => {
    const readCursors = () => {
      const presenceFn = cursorRefs.current.cursorPresence?.();
      const appearanceFn = cursorRefs.current.cursorAppearance?.();
      const states = awareness.getStates() as ReadonlyMap<number, Record<string, unknown>>;
      const next = collectPageCommentAwarenessCursors(states, {
        ownClientId: awareness.clientID,
        presenceOf: presenceFn ? (id) => { const s = states.get(id); return s ? presenceFn(s) : null; } : undefined,
        meta: awareness.meta,
        resolveAppearance: appearanceFn ? (s) => appearanceFn(s) : undefined,
      });
      setCursorsByComment((prev) => (sameCommentCursors(prev, next) ? prev : next));
    };
    const onChange = (c: { added: number[]; updated: number[]; removed: number[] }) => {
      if ([...c.added, ...c.updated, ...c.removed].some((id) => id !== awareness.clientID)) readCursors();
    };
    readCursors();
    awareness.on("change", onChange);
    return () => { awareness.off("change", onChange); };
  }, [awareness]);

  const setCommentAwareness = useCallback((blockId: string, commentId: string | null, activity: "viewing" | "editing" | null) => {
    if (!activity || !commentId) { if (awareness.getLocalState()?.commentId) awareness.setLocalStateField("commentId", null); return; }
    if (blockId) awareness.setLocalStateField("block", blockId);
    awareness.setLocalStateField("commentId", commentId);
    awareness.setLocalStateField("activity", activity);
  }, [awareness]);

  const anchorTrackerRef = useRef<Map<string, TrackedCommentAnchorState>>(new Map());
  const focusedRef = useRef<string | null>(focusedCommentId);
  focusedRef.current = focusedCommentId;
  const docEpochRef = useRef<string | null>(docEpoch);
  docEpochRef.current = docEpoch;
  const triggerRefresh = useCallback((activeView: EditorView) => {
    if (!activeView.isDestroyed) activeView.dispatch(activeView.state.tr.setMeta(pageInlineCommentsKey, true));
  }, []);

  const { mounts, alignments, mountsRef, visualLinePosRef, measure } = useProseMirrorInlineCommentSlots({
    view, items: entries, keyOf: (entry) => entry.key,
    slotClassName: `${INLINE_COMMENT_SLOT_CLASS_NAME} select-text`,
    onRefresh: triggerRefresh,
    buildTargets: (activeView, slotMounts) => {
      const markdownCache: { readonly doc: DocNode; body?: string } = { doc: activeView.state.doc };
      return slotMounts.map(({ item: entry, element }) => ({
        id: entry.id, element,
        resolveRange: (targetView) => resolveInlineEntryRange(targetView.state, fragment, entry, markdownCache, anchorTrackerRef.current, docEpochRef.current),
      }));
    },
  });

  useLayoutEffect(() => { if (view && !view.isDestroyed && mountsRef.current.length > 0) measure(view); }, [doc, docEpoch, measure, mountsRef, view]);
  useLayoutEffect(() => { if (view && !view.isDestroyed && mountsRef.current.length > 0) triggerRefresh(view); }, [focusedCommentId, docEpoch, mountsRef, triggerRefresh, view]);

  const decorationCacheRef = useRef<{ readonly doc: DocNode; readonly docEpoch: string | null; readonly mounts: readonly InlineSlotMount[]; readonly focused: string | null; readonly visualLinePos: ReadonlyMap<string, number>; readonly set: DecorationSet } | null>(null);
  const getDecorations = useCallback((state: EditorState): DecorationSet | null => {
    if (mountsRef.current.length === 0) return null;
    const mapped: InlineSlotMount[] = mountsRef.current.map(({ item, element }) => ({ entry: item, element }));
    const cached = decorationCacheRef.current;
    if (cached && cached.doc === state.doc && cached.docEpoch === docEpochRef.current && cached.focused === focusedRef.current && cached.visualLinePos === visualLinePosRef.current
      && cached.mounts.length === mapped.length && cached.mounts.every((m, i) => m.entry === mapped[i]!.entry && m.element === mapped[i]!.element)) {
      return cached.set;
    }
    const set = buildPageInlineCommentDecorations(state, fragment, mapped, focusedRef.current, visualLinePosRef.current, anchorTrackerRef.current, docEpochRef.current);
    decorationCacheRef.current = { doc: state.doc, docEpoch: docEpochRef.current, mounts: mapped, focused: focusedRef.current, visualLinePos: visualLinePosRef.current, set };
    return set;
  }, [fragment, mountsRef, visualLinePosRef]);

  const portals = useMemo<readonly ReactPortal[]>(() => mounts.flatMap(({ item: entry, element, key }) => {
    const alignment = alignments.get(entry.id);
    if (entry.isDraft && draft) {
      return [createPortal(
        <PageCommentBox
          text={draft.text} alignment={alignment} localCursor={localCursor}
          onPresenceChange={(activity) => setCommentAwareness(draft.blockId, activity ? DRAFT_COMMENT_ID : null, activity)}
          onText={onDraftText} onSend={onDraftSend} onClose={onDraftClose}
        />, element, key,
      )];
    }
    if (!entry.comment || !handlers) return [];
    const c = entry.comment;
    return [createPortal(
      <PageCommentCard
        comment={c} focused={focusedCommentId === c.commentId} canResolve={handlers.canResolve}
        resolving={handlers.resolvingCommentIds.has(c.commentId)} promoting={handlers.promotingCommentIds.has(c.commentId)}
        hasAiResolver={handlers.hasAiResolver} alignment={alignment} cursors={cursorsByComment.get(c.commentId)} localCursor={localCursor}
        onPresenceChange={(activity) => setCommentAwareness(c.blockId, activity ? c.commentId : null, activity)}
        onFocus={(isFocused) => onFocusConversation?.(isFocused ? `comment:${c.commentId}` : null)}
        onReply={handlers.onReply} onResolve={handlers.onResolve} onForceResolve={handlers.onForceResolve}
        onPromote={handlers.onPromote} onOpenPromoted={handlers.onOpenPromoted}
      />, element, key,
    )];
  }), [alignments, cursorsByComment, draft, focusedCommentId, handlers, localCursor, mounts, onDraftClose, onDraftSend, onDraftText, onFocusConversation, setCommentAwareness]);

  return { getDecorations, portals, openCommentIds };
}
