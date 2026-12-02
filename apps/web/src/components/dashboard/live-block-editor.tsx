"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChannelAttachment, LiveBlockDraftInput } from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { baseKeymap, chainCommands, exitCode, splitBlock, toggleMark } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import { EditorState, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { cn } from "@/lib/utils";
import { codeHighlight } from "../pages/page-code-highlight";
import { markdownShortcuts, typoraKeymap } from "../pages/page-editor-syntax";
import { tableCells } from "../pages/page-table-cells-plugin";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
import { MENTION_CHIP_CLASS } from "./mention-chip-face";
import {
  detectActiveMentionQuery,
  filterMentionCandidates,
  LIVE_BLOCK_AUTOCOMMIT_MS,
  LIVE_BLOCK_BROADCAST_THROTTLE_MS,
  LIVE_BLOCK_KEEPALIVE_MS,
  markdownCursorOffsetsOf,
  type ActiveMentionQuery,
} from "./live-block-editor-helpers";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import { useReportHumanWorkingCursor, useSendLiveBlockDraft } from "./use-working-cursor";

export type LiveBlockCaretTarget =
  | { readonly kind: "coords"; readonly left: number; readonly top: number }
  | { readonly kind: "edge"; readonly edge: "top" | "bottom"; readonly goalX: number }
  | { readonly kind: "start" }
  | { readonly kind: "end" };

export interface LiveBlockCommitMeta {
  readonly reason: "pause" | "blur" | "shortcut" | "split" | "navigate";
  readonly notifyAgents: boolean;
  readonly attachments?: readonly ChannelAttachment[];
}

export interface LiveBlockEditorProps {
  readonly draftId: string;
  readonly mode: "edit" | "insert";
  readonly blockId?: string;
  readonly afterBlockId?: string;
  readonly underBlockId?: string;
  readonly initialBody: string;
  readonly initialCaret?: LiveBlockCaretTarget;
  readonly placeholder?: string;
  readonly autoCommitMs?: number;
  readonly mentionCandidates?: readonly InlineMentionCandidate[];
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly onCommit: (body: string, meta: LiveBlockCommitMeta) => void | Promise<void>;
  readonly onCancel: () => void;
  readonly onSplitAfter?: (currentBody: string) => void;
  readonly onMergeWithPrevious?: (currentBody: string) => boolean;
  readonly onNavigateAdjacent?: (direction: "up" | "down", goalX: number, currentBody: string) => boolean;
  readonly className?: string;
}

interface DocSnapshot {
  readonly doc: DocNode;
  readonly from: number;
  readonly to: number;
}

const UNDO_GROUP_MS = 600;
const MAX_UNDO_STEPS = 80;

class BlockHistory {
  private undoStack: DocSnapshot[] = [];
  private redoStack: DocSnapshot[] = [];
  private lastRecordedAt = 0;

  record(snapshot: DocSnapshot): void {
    const now = Date.now();
    if (this.undoStack.length > 0 && now - this.lastRecordedAt < UNDO_GROUP_MS) {
      this.redoStack = [];
      return;
    }
    this.undoStack.push(snapshot);
    if (this.undoStack.length > MAX_UNDO_STEPS) this.undoStack.shift();
    this.redoStack = [];
    this.lastRecordedAt = now;
  }

  undo(current: DocSnapshot): DocSnapshot | undefined {
    const prev = this.undoStack.pop();
    if (!prev) return undefined;
    this.redoStack.push(current);
    this.lastRecordedAt = 0;
    return prev;
  }

  redo(current: DocSnapshot): DocSnapshot | undefined {
    const next = this.redoStack.pop();
    if (!next) return undefined;
    this.undoStack.push(current);
    this.lastRecordedAt = 0;
    return next;
  }
}

function buildDraftPayload(
  props: LiveBlockEditorProps,
  doc: DocNode,
  from: number,
  to: number,
  head: number,
  active: boolean,
): LiveBlockDraftInput {
  const { markdown, caretOffset, selectionStart, selectionEnd } = active
    ? markdownCursorOffsetsOf(doc, from, to, head)
    : { markdown: "", caretOffset: 0, selectionStart: 0, selectionEnd: 0 };
  const anchor = props.mode === "edit"
    ? { blockId: props.blockId }
    : {
        ...(props.afterBlockId ? { afterBlockId: props.afterBlockId } : {}),
        ...(props.underBlockId ? { underBlockId: props.underBlockId } : {}),
      };
  return {
    draftId: props.draftId,
    mode: props.mode,
    ...anchor,
    body: active ? markdown : "",
    caretOffset: active ? caretOffset : 0,
    ...(active ? { selectionStart, selectionEnd } : {}),
    active,
  };
}

function resolveInitialSelection(view: EditorView, target?: LiveBlockCaretTarget): Selection {
  const doc = view.state.doc;
  if (!target || target.kind === "end") return Selection.atEnd(doc);
  if (target.kind === "start") return Selection.atStart(doc);
  if (target.kind === "coords") {
    const found = view.posAtCoords({ left: target.left, top: target.top });
    if (found) return TextSelection.near(doc.resolve(found.pos));
    return Selection.atEnd(doc);
  }
  const rect = view.dom.getBoundingClientRect();
  const y = target.edge === "top" ? rect.top + 8 : Math.max(rect.top + 8, rect.bottom - 8);
  const found = view.posAtCoords({ left: target.goalX, top: y });
  if (found) return TextSelection.near(doc.resolve(found.pos));
  return target.edge === "top" ? Selection.atStart(doc) : Selection.atEnd(doc);
}

function isAtVisualBoundary(view: EditorView, direction: "up" | "down"): boolean {
  const { selection, doc } = view.state;
  if (!selection.empty) return false;
  const pos = selection.from;
  try {
    const caretCoords = view.coordsAtPos(pos);
    const edgePos = direction === "up"
      ? Selection.atStart(doc).from
      : Selection.atEnd(doc).to;
    const edgeCoords = view.coordsAtPos(edgePos);
    return direction === "up"
      ? caretCoords.top <= edgeCoords.top + 4
      : caretCoords.bottom >= edgeCoords.bottom - 4;
  } catch {
    return direction === "up"
      ? pos <= Selection.atStart(doc).from
      : pos >= Selection.atEnd(doc).to;
  }
}

const LIVE_MENTION_KEY = new PluginKey<DecorationSet>("live-block-mentions");
const LIVE_MENTION_PATTERN = /(?:^|[\s([{"'“‘（【，。；：、！？])(@[A-Za-z0-9][A-Za-z0-9._:-]*)/gu;

function buildLiveMentionDecorations(doc: DocNode): DecorationSet {
  const codeMark = pageSchema.marks.code;
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (!node.isText || !node.text || (codeMark && codeMark.isInSet(node.marks))) return true;
    LIVE_MENTION_PATTERN.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LIVE_MENTION_PATTERN.exec(node.text)) !== null) {
      const token = match[1];
      if (!token) continue;
      const tokenOffset = match.index + match[0].length - token.length;
      decorations.push(Decoration.inline(pos + tokenOffset, pos + tokenOffset + token.length, {
        class: MENTION_CHIP_CLASS,
      }));
    }
    return true;
  });
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

function liveMentionDecorations(): Plugin {
  return new Plugin<DecorationSet>({
    key: LIVE_MENTION_KEY,
    state: {
      init: (_config, state) => buildLiveMentionDecorations(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged ? buildLiveMentionDecorations(state.doc) : set),
    },
    props: {
      decorations: (state) => LIVE_MENTION_KEY.getState(state),
    },
  });
}

/**
 * Borderless WYSIWYG ProseMirror (`pageSchema`) block editor for Google Docs-style
 * click-anywhere Channel co-editing:
 * - Zero box chrome, zero height/font jump (`0px` layout shift), zero Save/Send button.
 * - Uncontrolled ProseMirror DOM keeps CJK IME composition 100% intact.
 * - Broadcasts transient `user_live_block_draft` frames (`live_block_draft_v1`) with
 *   real-time `caretOffset` + paired `selectionStart`/`selectionEnd`.
 * - Auto-commits & hands off to Agents after 1.5s pause (paused while IME composing
 *   or `@` completion is open), on blur, or immediately on `⌘/Ctrl+Enter`.
 */
export function LiveBlockEditor(props: LiveBlockEditorProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const sendDraft = useSendLiveBlockDraft();
  const reportHumanCursor = useReportHumanWorkingCursor();
  const sendDraftRef = useRef(sendDraft);
  sendDraftRef.current = sendDraft;
  const reportHumanCursorRef = useRef(reportHumanCursor);
  reportHumanCursorRef.current = reportHumanCursor;

  const [mentionQuery, setMentionQuery] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [attachedImages, setAttachedImages] = useState<ChannelAttachment[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isEmptyDoc, setIsEmptyDoc] = useState(() => !props.initialBody.trim());

  const mentionOpenRef = useRef(false);
  const mentionQueryRef = useRef<ActiveMentionQuery | null>(null);
  const mentionIndexRef = useRef(0);
  const attachedImagesRef = useRef<ChannelAttachment[]>([]);
  attachedImagesRef.current = attachedImages;

  const filteredMentions = useMemo(
    () => (mentionQuery ? filterMentionCandidates(props.mentionCandidates ?? [], mentionQuery.query) : []),
    [mentionQuery, props.mentionCandidates],
  );
  const filteredMentionsRef = useRef(filteredMentions);
  filteredMentionsRef.current = filteredMentions;
  mentionOpenRef.current = Boolean(mentionQuery && filteredMentions.length > 0);
  mentionQueryRef.current = mentionQuery;
  mentionIndexRef.current = mentionIndex;

  const applyMentionRef = useRef<(candidate: InlineMentionCandidate) => void>(() => {});

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const history = new BlockHistory();
    const initialDoc = markdownToPageDoc(propsRef.current.initialBody);
    let baselineMarkdown = pageDocToMarkdown(initialDoc).replace(/\n+$/u, "");
    let hasUserDocChange = false;
    let composing = false;
    let dismissed = false;
    let autoCommitTimer: number | null = null;
    let broadcastTimer: number | null = null;
    let keepaliveTimer: number | null = null;
    let lastBroadcastAt = 0;

    const clearTimers = () => {
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      if (broadcastTimer !== null) {
        window.clearTimeout(broadcastTimer);
        broadcastTimer = null;
      }
      if (keepaliveTimer !== null) {
        window.clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
    };

    const currentMarkdown = () => pageDocToMarkdown(view.state.doc).replace(/\n+$/u, "");

    const emitDraft = (active: boolean, immediate = false) => {
      const p = propsRef.current;
      const sendNow = () => {
        broadcastTimer = null;
        lastBroadcastAt = Date.now();
        const { from, to, head } = view.state.selection;
        sendDraftRef.current(buildDraftPayload(p, view.state.doc, from, to, head, active));
      };
      if (!active || immediate) {
        if (broadcastTimer !== null) {
          window.clearTimeout(broadcastTimer);
          broadcastTimer = null;
        }
        sendNow();
        return;
      }
      const elapsed = Date.now() - lastBroadcastAt;
      if (elapsed >= LIVE_BLOCK_BROADCAST_THROTTLE_MS) {
        sendNow();
      } else if (broadcastTimer === null) {
        broadcastTimer = window.setTimeout(sendNow, LIVE_BLOCK_BROADCAST_THROTTLE_MS - elapsed);
      }
    };

    const commitIfDirty = (reason: LiveBlockCommitMeta["reason"], closeAfter: boolean): boolean => {
      if (dismissed) return false;
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      const md = currentMarkdown();
      const attachments = attachedImagesRef.current;
      const hasContent = md.trim().length > 0 || attachments.length > 0;
      const changed = (hasUserDocChange && md !== baselineMarkdown) || attachments.length > 0;

      if (!hasContent || !changed) {
        if (closeAfter) {
          dismissed = true;
          clearTimers();
          emitDraft(false, true);
          propsRef.current.onCancel();
        }
        return false;
      }

      baselineMarkdown = md;
      hasUserDocChange = false;
      if (closeAfter) {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
      }
      if (attachments.length > 0) setAttachedImages([]);
      void propsRef.current.onCommit(md, {
        reason,
        notifyAgents: true,
        ...(attachments.length > 0 ? { attachments } : {}),
      });
      return true;
    };

    const scheduleAutoCommit = () => {
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      if (dismissed || composing || view.composing || mentionOpenRef.current) return;
      const delay = propsRef.current.autoCommitMs ?? LIVE_BLOCK_AUTOCOMMIT_MS;
      autoCommitTimer = window.setTimeout(() => {
        autoCommitTimer = null;
        if (dismissed || composing || view.composing || mentionOpenRef.current) return;
        const shouldClose = propsRef.current.mode === "insert";
        commitIfDirty("pause", shouldClose);
      }, delay);
    };

    const updateMentionMenu = () => {
      const { selection, doc } = view.state;
      if (!selection.empty || composing || view.composing) {
        setMentionQuery(null);
        return;
      }
      const found = detectActiveMentionQuery(doc, selection.from);
      setMentionQuery(found);
      if (found) setMentionIndex(0);
    };

    const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
      if (!snap) return true;
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content);
      const maxPos = tr.doc.content.size;
      tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos)));
      tr.setMeta("liveBlockUndo", true);
      view.dispatch(tr);
      return true;
    };

    const handleEnter = (): boolean => {
      if (mentionOpenRef.current) {
        const picked = filteredMentionsRef.current[mentionIndexRef.current];
        if (picked) {
          applyMentionRef.current(picked);
          return true;
        }
      }
      const { state } = view;
      const { $from, empty } = state.selection;
      // Double-Enter on an empty trailing paragraph at the end of a non-empty block splits into a new block right below.
      if (
        empty &&
        propsRef.current.onSplitAfter &&
        $from.parent.type === pageSchema.nodes.paragraph &&
        $from.parent.content.size === 0 &&
        state.doc.childCount > 1 &&
        $from.after(1) === state.doc.content.size
      ) {
        const trimmedDoc = state.doc.cut(0, $from.before(1));
        const trimmedMarkdown = pageDocToMarkdown(trimmedDoc).replace(/\n+$/u, "");
        if (trimmedMarkdown.trim().length > 0) {
          dismissed = true;
          clearTimers();
          emitDraft(false, true);
          propsRef.current.onSplitAfter(trimmedMarkdown);
          return true;
        }
      }
      return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(state, view.dispatch, view);
    };

    const handleBackspace = (): boolean => {
      const { state } = view;
      const { selection, doc } = state;
      if (!selection.empty) return false;
      const atStart = selection.from <= Selection.atStart(doc).from;
      if (!atStart || !propsRef.current.onMergeWithPrevious) return false;
      const md = propsRef.current.mode === "insert" && currentMarkdown().trim().length === 0
        ? ""
        : currentMarkdown();
      const handled = propsRef.current.onMergeWithPrevious(md);
      if (!handled) return false;
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
      return true;
    };

    const handleVerticalNav = (direction: "up" | "down"): boolean => {
      if (mentionOpenRef.current) {
        const count = filteredMentionsRef.current.length;
        if (count > 0) {
          setMentionIndex((idx) => (idx + (direction === "down" ? 1 : count - 1)) % count);
          return true;
        }
      }
      if (!propsRef.current.onNavigateAdjacent || !isAtVisualBoundary(view, direction)) return false;
      const coords = view.coordsAtPos(view.state.selection.from);
      const md = currentMarkdown();
      const moved = propsRef.current.onNavigateAdjacent(direction, coords.left, md);
      if (!moved) return false;
      commitIfDirty("navigate", false);
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
      return true;
    };

    const view: EditorView = new EditorView(host, {
      state: EditorState.create({
        schema: pageSchema,
        doc: initialDoc,
        plugins: [
          keymap({
            "Mod-z": () => restoreSnapshot(history.undo({
              doc: view.state.doc,
              from: view.state.selection.from,
              to: view.state.selection.to,
            })),
            "Mod-Shift-z": () => restoreSnapshot(history.redo({
              doc: view.state.doc,
              from: view.state.selection.from,
              to: view.state.selection.to,
            })),
            "Mod-y": () => restoreSnapshot(history.redo({
              doc: view.state.doc,
              from: view.state.selection.from,
              to: view.state.selection.to,
            })),
            "Mod-b": toggleMark(pageSchema.marks.strong),
            "Mod-i": toggleMark(pageSchema.marks.em),
            "Mod-e": toggleMark(pageSchema.marks.code),
            "Mod-Shift-s": toggleMark(pageSchema.marks.strike),
            "Mod-Enter": () => {
              commitIfDirty("shortcut", true);
              return true;
            },
            Escape: () => {
              if (mentionOpenRef.current) {
                setMentionQuery(null);
                scheduleAutoCommit();
                return true;
              }
              dismissed = true;
              clearTimers();
              emitDraft(false, true);
              propsRef.current.onCancel();
              return true;
            },
            Tab: () => {
              if (mentionOpenRef.current) {
                const picked = filteredMentionsRef.current[mentionIndexRef.current];
                if (picked) {
                  applyMentionRef.current(picked);
                  return true;
                }
              }
              return sinkListItem(pageSchema.nodes.list_item)(view.state, view.dispatch);
            },
            "Shift-Tab": liftListItem(pageSchema.nodes.list_item),
            "Shift-Enter": chainCommands(exitCode, (state, dispatch) => {
              dispatch?.(state.tr.replaceSelectionWith(pageSchema.nodes.hard_break.create()).scrollIntoView());
              return true;
            }),
            Enter: handleEnter,
            Backspace: handleBackspace,
            ArrowUp: () => handleVerticalNav("up"),
            ArrowDown: () => handleVerticalNav("down"),
          }),
          typoraKeymap(),
          markdownShortcuts(),
          codeHighlight(),
          tableCells(),
          liveMentionDecorations(),
          keymap(baseKeymap),
          dropCursor(),
          gapCursor(),
        ],
      }),
      attributes: {
        class: cn(
          "app-live-block-editor",
          RICH_MESSAGE_CLASS_NAME,
        ),
        spellcheck: "true",
        "data-live-block-editor": propsRef.current.mode,
        ...(propsRef.current.blockId ? { "data-live-block-id": propsRef.current.blockId } : {}),
        ...(propsRef.current.afterBlockId ? { "data-live-after-block-id": propsRef.current.afterBlockId } : {}),
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.files;
        const uploader = propsRef.current.onUploadImage;
        if (!items || items.length === 0 || !uploader) return false;
        const imageFiles = Array.from(items).filter((file) => file.type.startsWith("image/"));
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        setUploadingCount((count) => count + imageFiles.length);
        void Promise.all(imageFiles.map((file) => uploader(file))).then((results) => {
          const valid = results.filter((item): item is ChannelAttachment => item !== null);
          setUploadingCount((count) => Math.max(0, count - imageFiles.length));
          if (valid.length === 0 || dismissed) return;
          setAttachedImages((prev) => [...prev, ...valid]);
          const placeholderTokens = valid.map((item) => `![${item.name || "image"}](attachment:${item.id})`).join("\n");
          if (!view.isDestroyed) {
            const tr = view.state.tr.insertText(`${placeholderTokens} `);
            view.dispatch(tr);
          }
          scheduleAutoCommit();
        });
        return true;
      },
      handleDOMEvents: {
        compositionstart: () => {
          composing = true;
          if (autoCommitTimer !== null) {
            window.clearTimeout(autoCommitTimer);
            autoCommitTimer = null;
          }
          return false;
        },
        compositionend: () => {
          composing = false;
          window.setTimeout(() => {
            if (!dismissed && !view.isDestroyed) {
              updateMentionMenu();
              emitDraft(true);
              scheduleAutoCommit();
            }
          }, 40);
          return false;
        },
        blur: (_view, event) => {
          const nextFocus = (event as FocusEvent).relatedTarget;
          if (nextFocus instanceof Node && (host.contains(nextFocus) || menuRef.current?.contains(nextFocus))) {
            return false;
          }
          window.setTimeout(() => {
            if (dismissed || view.isDestroyed) return;
            const activeEl = document.activeElement;
            if (activeEl && (host.contains(activeEl) || menuRef.current?.contains(activeEl))) return;
            commitIfDirty("blur", true);
          }, 0);
          return false;
        },
      },
      dispatchTransaction(transaction: Transaction) {
        const before = view.state;
        const nextState = before.apply(transaction);
        view.updateState(nextState);
        if (transaction.docChanged) {
          hasUserDocChange = true;
          if (!transaction.getMeta("liveBlockUndo")) {
            history.record({ doc: before.doc, from: before.selection.from, to: before.selection.to });
          }
          setIsEmptyDoc(pageDocToMarkdown(nextState.doc).trim().length === 0);
          updateMentionMenu();
          emitDraft(true);
          scheduleAutoCommit();
        } else if (transaction.selectionSet) {
          updateMentionMenu();
          emitDraft(true);
        }
      },
    });
    viewRef.current = view;

    applyMentionRef.current = (candidate: InlineMentionCandidate) => {
      const active = mentionQueryRef.current;
      if (!active || view.isDestroyed) return;
      const insertText = `@${candidate.token} `;
      view.dispatch(view.state.tr.insertText(insertText, active.from, active.to));
      setMentionQuery(null);
      view.focus();
      scheduleAutoCommit();
    };

    const initialSelection = resolveInitialSelection(view, propsRef.current.initialCaret);
    view.dispatch(view.state.tr.setSelection(initialSelection));
    view.focus();
    recommitFocusedSelection(view.dom);

    if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
      reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
    }
    emitDraft(true, true);
    keepaliveTimer = window.setInterval(() => {
      if (!dismissed && !view.isDestroyed) emitDraft(true, true);
    }, LIVE_BLOCK_KEEPALIVE_MS);

    return () => {
      clearTimers();
      if (!dismissed) {
        dismissed = true;
        emitDraft(false, true);
      }
      if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
        reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
      }
      viewRef.current = null;
      view.destroy();
    };
  }, [props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId]);

  useEffect(() => {
    setMentionIndex((index) => (filteredMentions.length === 0 ? 0 : Math.min(index, filteredMentions.length - 1)));
  }, [filteredMentions.length]);

  return (
    <div
      className={cn("relative", props.className)}
      data-live-block-editor-wrap={props.mode}
      onClick={(event) => event.stopPropagation()}
    >
      {props.placeholder && isEmptyDoc && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 text-[15px] leading-[1.68] text-muted-foreground/55 select-none"
        >
          {props.placeholder}
        </div>
      )}
      <div ref={hostRef} />
      {uploadingCount > 0 && (
        <div className="mt-1 text-[11px] text-muted-foreground" data-testid="live-block-uploading">
          Uploading image…
        </div>
      )}
      {mentionQuery && filteredMentions.length > 0 && (
        <div ref={menuRef} className="absolute left-0 top-full z-40 mt-1 w-64" data-testid="live-block-mention-menu">
          <PaperPopover className="max-h-56 overflow-y-auto p-1">
            {filteredMentions.map((candidate, index) => (
              <button
                key={`${candidate.kind}:${candidate.id}`}
                type="button"
                data-mention-candidate={candidate.token}
                onMouseDown={(event) => {
                  event.preventDefault();
                  applyMentionRef.current(candidate);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                  index === mentionIndex ? "bg-muted text-foreground" : "text-foreground/85 hover:bg-muted/60",
                )}
              >
                <Face
                  of={candidate.face}
                  size="xs"
                  shape="circle"
                  showKindBadge={false}
                  glass={false}
                  className="size-5! shrink-0 rounded-full"
                />
                <span className="truncate font-medium">@{candidate.label}</span>
                {candidate.detail && (
                  <span className="ml-auto truncate text-[11px] text-muted-foreground">{candidate.detail}</span>
                )}
              </button>
            ))}
          </PaperPopover>
        </div>
      )}
    </div>
  );
}
