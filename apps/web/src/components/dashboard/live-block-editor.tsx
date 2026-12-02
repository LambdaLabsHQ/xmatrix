"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type {
  AgentInvocationSelection,
  ChannelAttachment,
  ChannelSnapshot,
  LiveBlockDraftInput,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { Paperclip, X } from "lucide-react";
import { baseKeymap, chainCommands, exitCode, splitBlock } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { keymap } from "prosemirror-keymap";
import type { Node as DocNode } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { DecorationSet, EditorView } from "prosemirror-view";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useAuth } from "@/lib/auth-context";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { markdownShortcuts, syntaxPlugin, typoraKeymap } from "../pages/page-editor-syntax";
import { useComposerCompletion } from "./composer-completion";
import {
  buildMentionSpanDecorations,
  keyEvent,
  PortalRegistry,
  type ComposerField,
  type MentionDecorationInputs,
} from "./composer-editor";
import {
  composerSendDraft,
  isAgentBinding,
  selectComposerInvocation,
  selectComposerReference,
  updateComposerInvocationDraft,
  type ComposerInvocationDraft,
} from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { Face } from "./face";
import {
  detectActiveMentionQuery,
  editableMarkdownOf,
  filterMentionCandidates,
  LIVE_BLOCK_AUTOCOMMIT_MS,
  LIVE_BLOCK_BROADCAST_THROTTLE_MS,
  LIVE_BLOCK_KEEPALIVE_MS,
  markdownCursorOffsetsOf,
  minimalTextPatch,
  proseMirrorPosOfMarkdownOffset,
  type ActiveMentionQuery,
} from "./live-block-editor-helpers";
import { MentionChipFace } from "./mention-chip-face";
import {
  channelMentionCandidates,
  type MentionInstanceTargetScope,
  type MentionLocalContext,
} from "./mention-complete";
import { buildMentionReadIndex, busyMentionInstances } from "./mention-read-state";
import { useChannelForComposer } from "./realtime-channels";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import { useReportHumanWorkingCursor, useSendLiveBlockDraft } from "./use-working-cursor";

const NO_WORKSPACES: SerializedWorkspace[] = [];

export interface LiveBlockCompletionContext {
  readonly channel: ChannelSnapshot | null;
  readonly space: SerializedSpace | null;
  readonly token: string | null;
  readonly workspaces: SerializedWorkspace[];
  readonly localContext?: MentionLocalContext | null;
  readonly enabled: boolean;
  readonly instanceTargetScope?: MentionInstanceTargetScope;
  readonly onOpenAppsForSpace?: (spaceId: string) => void;
  readonly onEditHarnessProfile?: (harness: string) => void;
}

export type LiveBlockCaretTarget =
  | { readonly kind: "coords"; readonly left: number; readonly top: number }
  | { readonly kind: "edge"; readonly edge: "top" | "bottom"; readonly goalX: number }
  | { readonly kind: "start" }
  | { readonly kind: "end" };

export interface LiveBlockCommitMeta {
  readonly reason: "pause" | "blur" | "shortcut" | "split" | "navigate";
  readonly notifyAgents: boolean;
  readonly selections?: AgentInvocationSelection[];
  readonly attachments?: readonly ChannelAttachment[];
}

export interface LiveBlockEditorProps {
  readonly draftId: string;
  readonly mode: "edit" | "insert";
  readonly blockId?: string;
  readonly afterBlockId?: string;
  readonly underBlockId?: string;
  readonly initialBody: string;
  readonly initialInvocationDraft?: ComposerInvocationDraft;
  readonly initialCaret?: LiveBlockCaretTarget;
  readonly initialDirty?: boolean;
  readonly initialFiles?: readonly File[];
  readonly autoFocus?: boolean;
  readonly allowUnchangedShortcutCommit?: boolean;
  readonly ariaLabel?: string;
  readonly placeholder?: string;
  readonly autoCommitMs?: number;
  readonly completion?: LiveBlockCompletionContext;
  readonly mentionCandidates?: readonly InlineMentionCandidate[];
  readonly onUploadImage?: (file: File) => Promise<ChannelAttachment | null>;
  readonly onUploadFile?: (file: File) => Promise<ChannelAttachment | null>;
  readonly onBodyChange?: (body: string) => void;
  readonly onInvocationDraftChange?: (draft: ComposerInvocationDraft | undefined) => void;
  readonly onCommit: (body: string, meta: LiveBlockCommitMeta) => void | Promise<void>;
  readonly onCancel: () => void;
  readonly onSplitAfter?: (currentBody: string, meta: LiveBlockCommitMeta) => void | Promise<void>;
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

function buildInitialDoc(initialBody: string): DocNode {
  const doc = markdownToPageDoc(initialBody);
  if (initialBody.endsWith("\n\n") && doc.lastChild && doc.lastChild.content.size > 0) {
    const state = EditorState.create({ schema: pageSchema, doc });
    return state.apply(state.tr.insert(doc.content.size, pageSchema.nodes.paragraph.create())).doc;
  }
  const trailingSpaces = /[ \t]+$/u.exec(initialBody)?.[0] ?? "";
  if (!trailingSpaces) return doc;
  const plain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  if (plain.endsWith(trailingSpaces)) return doc;
  const endPos = Selection.atEnd(doc).to;
  const $end = doc.resolve(endPos);
  if (!$end.parent.isTextblock) return doc;
  const state = EditorState.create({ schema: pageSchema, doc });
  return state.apply(state.tr.insertText(trailingSpaces, endPos)).doc;
}

function isInsideCompletionSurface(node: Node | null): boolean {
  if (!(node instanceof Element)) return false;
  return Boolean(
    node.closest(
      ".app-mention-suggestions, [data-testid='composer-reference-suggestions'], [data-live-block-completion-popover], [data-testid='live-block-mention-menu'], [role='listbox'], [role='menu']",
    ),
  );
}

/**
 * Borderless WYSIWYG ProseMirror (`pageSchema`) block editor for Google Docs-style
 * click-anywhere Channel & Document co-editing:
 * - Zero box chrome, zero height/font jump (`0px` layout shift), zero Save/Send button.
 * - Uncontrolled ProseMirror DOM keeps CJK IME composition 100% intact.
 * - Full Space/Channel completion (`@` agents/humans/launch targets, `/` commands, `[[page]]`, `#channel`)
 *   when `completion` context is supplied, with fallback lightweight `@` menu.
 * - Broadcasts transient `user_live_block_draft` frames (`live_block_draft_v1`) with
 *   real-time `caretOffset` + paired `selectionStart`/`selectionEnd`.
 * - Auto-commits & hands off to Agents after 1.5s pause (paused while IME composing
 *   or completion is open), on blur, or immediately on `⌘/Ctrl+Enter`.
 */
export function LiveBlockEditor(props: LiveBlockEditorProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const { user } = useAuth();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const fieldRef = useRef<ComposerField | null>(null);
  const composingRef = useRef(false);
  const uploadFilesRef = useRef<(files: readonly File[]) => void>(() => {});
  const [portals] = useState(() => new PortalRegistry());
  const portalEntries = useSyncExternalStore(portals.subscribe, portals.snapshot, portals.snapshot);
  const [picks, setPicks] = useState<ComposerInvocationDraft | undefined>(() => props.initialInvocationDraft);
  const picksRef = useRef<ComposerInvocationDraft | undefined>(props.initialInvocationDraft);
  const updatePicks = (next: ComposerInvocationDraft | undefined) => {
    picksRef.current = next;
    setPicks(next);
    propsRef.current.onInvocationDraftChange?.(next);
  };
  const sendDraft = useSendLiveBlockDraft();
  const reportHumanCursor = useReportHumanWorkingCursor();
  const sendDraftRef = useRef(sendDraft);
  sendDraftRef.current = sendDraft;
  const reportHumanCursorRef = useRef(reportHumanCursor);
  reportHumanCursorRef.current = reportHumanCursor;

  const [draftText, setDraftText] = useState(() => props.initialBody);
  const [mentionQuery, setMentionQuery] = useState<ActiveMentionQuery | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [attachedFiles, setAttachedFiles] = useState<ChannelAttachment[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isEmptyDoc, setIsEmptyDoc] = useState(() => !props.initialBody.trim());
  const [commitError, setCommitError] = useState<string | null>(null);

  const mentionOpenRef = useRef(false);
  const mentionQueryRef = useRef<ActiveMentionQuery | null>(null);
  const mentionIndexRef = useRef(0);
  const attachedFilesRef = useRef<ChannelAttachment[]>([]);
  attachedFilesRef.current = attachedFiles;
  const applyExternalDraftRef = useRef<(next: string) => void>(() => {});
  const resumeAutoCommitRef = useRef<() => void>(() => {});

  const completionEnabled = Boolean(props.completion?.enabled);
  const liveChannel = useChannelForComposer(props.completion?.channel ?? null);
  const instanceTargetScope = props.completion?.instanceTargetScope ?? "channel";
  const hasMentionToken = completionEnabled && /[@＠]/u.test(draftText);
  const mentionReadIndex = useMemo(
    () => (
      hasMentionToken
        ? buildMentionReadIndex(
            channelMentionCandidates(
              liveChannel,
              props.completion?.localContext ?? null,
              [],
              props.completion?.space ?? null,
              instanceTargetScope,
            ),
          )
        : null
    ),
    [hasMentionToken, liveChannel, props.completion?.localContext, props.completion?.space, instanceTargetScope],
  );
  const busyInstances = useMemo(
    () => (hasMentionToken ? busyMentionInstances(liveChannel, instanceTargetScope) : []),
    [hasMentionToken, liveChannel, instanceTargetScope],
  );
  const referenceRanges = useMemo(
    () => picks?.bindings.filter((binding) => !isAgentBinding(binding)),
    [picks],
  );
  const currentUserIdentityId = user ? `user:${user.id}` : undefined;
  const decorationInputsRef = useRef<MentionDecorationInputs>({
    mentionIndex: mentionReadIndex,
    busyInstances,
    currentUserIdentityId,
    references: referenceRanges,
  });
  decorationInputsRef.current = {
    mentionIndex: mentionReadIndex,
    busyInstances,
    currentUserIdentityId,
    references: referenceRanges,
  };
  const completion = useComposerCompletion({
    draft: draftText,
    onDraftChange: (next) => {
      updatePicks(updateComposerInvocationDraft(picksRef.current, next));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    onInvocationSelect: (next, selected, label) => {
      updatePicks(selectComposerInvocation(picksRef.current, next, selected, label));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    onReferenceSelect: (next, selected) => {
      updatePicks(selectComposerReference(picksRef.current, next, selected));
      setDraftText(next);
      applyExternalDraftRef.current(next);
    },
    channel: liveChannel,
    space: props.completion?.space ?? null,
    token: props.completion?.token ?? null,
    workspaces: props.completion?.workspaces ?? NO_WORKSPACES,
    localContext: props.completion?.localContext ?? null,
    enabled: completionEnabled,
    instanceTargetScope,
    onConfigureAppConnector: () => {
      const spaceId = props.completion?.space?.id;
      if (spaceId) props.completion?.onOpenAppsForSpace?.(spaceId);
    },
    onEditHarnessProfile: props.completion?.onEditHarnessProfile,
    fieldRef,
    panelPlacement: "below",
  });
  const completionRef = useRef(completion);
  completionRef.current = completion;

  const filteredMentions = useMemo(
    () => (
      !completionEnabled && mentionQuery
        ? filterMentionCandidates(props.mentionCandidates ?? [], mentionQuery.query)
        : []
    ),
    [completionEnabled, mentionQuery, props.mentionCandidates],
  );
  const filteredMentionsRef = useRef(filteredMentions);
  filteredMentionsRef.current = filteredMentions;
  mentionOpenRef.current = Boolean(!completionEnabled && mentionQuery && filteredMentions.length > 0);
  mentionQueryRef.current = mentionQuery;
  mentionIndexRef.current = mentionIndex;

  const applyMentionRef = useRef<(candidate: InlineMentionCandidate) => void>(() => {});

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const history = new BlockHistory();
    const initialDoc = buildInitialDoc(propsRef.current.initialBody);
    let baselineMarkdown = editableMarkdownOf(initialDoc);
    let hasUserDocChange = Boolean(propsRef.current.initialDirty);
    let composing = false;
    let dismissed = false;
    let committing = false;
    let autoCommitTimer: number | null = null;
    let broadcastTimer: number | null = null;
    let keepaliveTimer: number | null = null;
    let lastBroadcastAt = 0;

    picksRef.current = updateComposerInvocationDraft(undefined, baselineMarkdown);
    setDraftText(baselineMarkdown);
    setIsEmptyDoc(!baselineMarkdown.trim());
    setCommitError(null);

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

    const currentMarkdown = () => editableMarkdownOf(view.state.doc);
    const isAnyCompletionOpen = () => Boolean(
      (propsRef.current.completion?.enabled && completionRef.current.isCompletionOpen)
      || mentionOpenRef.current,
    );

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

    const buildCommitPayload = (rawMd: string, reason: LiveBlockCommitMeta["reason"], attachments: readonly ChannelAttachment[]) => {
      const trimmed = rawMd.trim();
      const sent = trimmed ? composerSendDraft(picksRef.current, trimmed) : { body: "", selections: [] };
      const meta: LiveBlockCommitMeta = {
        reason,
        notifyAgents: true,
        ...(sent.selections.length > 0 ? { selections: sent.selections } : {}),
        ...(attachments.length > 0 ? { attachments } : {}),
      };
      return { body: sent.body, meta };
    };

    const commitIfDirty = (reason: LiveBlockCommitMeta["reason"], closeAfter: boolean): boolean => {
      if (dismissed || committing) return false;
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      const md = currentMarkdown();
      const attachments = attachedFilesRef.current;
      const hasContent = md.trim().length > 0 || attachments.length > 0;
      const allowUnchangedShortcut = reason === "shortcut"
        && (propsRef.current.allowUnchangedShortcutCommit ?? propsRef.current.mode === "insert");
      const changed = (hasUserDocChange && md !== baselineMarkdown)
        || (Boolean(propsRef.current.initialDirty) && hasUserDocChange)
        || allowUnchangedShortcut
        || attachments.length > 0;

      if (!hasContent || !changed) {
        if (closeAfter) {
          dismissed = true;
          clearTimers();
          emitDraft(false, true);
          propsRef.current.onCancel();
        }
        return false;
      }

      const prevBaseline = baselineMarkdown;
      const prevDirty = hasUserDocChange;
      baselineMarkdown = md;
      hasUserDocChange = false;
      committing = true;
      setCommitError(null);
      if (closeAfter) {
        dismissed = true;
        clearTimers();
        emitDraft(false, true);
      }
      const { body, meta } = buildCommitPayload(md, reason, attachments);
      if (attachments.length > 0) setAttachedFiles([]);
      void Promise.resolve(propsRef.current.onCommit(body, meta))
        .catch((error: unknown) => {
          baselineMarkdown = prevBaseline;
          hasUserDocChange = prevDirty || true;
          dismissed = false;
          if (attachments.length > 0) setAttachedFiles([...attachments]);
          setCommitError(userErrorMessage(error, "That didn't work"));
          if (!view.isDestroyed) {
            emitDraft(true, true);
            view.focus();
          }
        })
        .finally(() => {
          committing = false;
        });
      return true;
    };

    const scheduleAutoCommit = () => {
      if (autoCommitTimer !== null) {
        window.clearTimeout(autoCommitTimer);
        autoCommitTimer = null;
      }
      // New drafts (`mode="insert"`) never auto-send on a typing pause unless explicitly configured.
      if (propsRef.current.mode === "insert" && propsRef.current.autoCommitMs === undefined) return;
      if (dismissed || committing || composing || view.composing || isAnyCompletionOpen()) return;
      if (!hasUserDocChange && attachedFilesRef.current.length === 0) return;
      const delay = propsRef.current.autoCommitMs ?? LIVE_BLOCK_AUTOCOMMIT_MS;
      autoCommitTimer = window.setTimeout(() => {
        autoCommitTimer = null;
        if (dismissed || committing || composing || view.composing || isAnyCompletionOpen()) return;
        const shouldClose = propsRef.current.mode === "insert";
        commitIfDirty("pause", shouldClose);
      }, delay);
    };
    resumeAutoCommitRef.current = scheduleAutoCommit;

    const uploadFiles = (files: readonly File[]) => {
      const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
      if (!uploader || files.length === 0) return;
      setUploadingCount((count) => count + files.length);
      void Promise.all(files.map((file) => uploader(file))).then((results) => {
        const valid = results.filter((item): item is ChannelAttachment => item !== null);
        setUploadingCount((count) => Math.max(0, count - files.length));
        if (valid.length === 0 || dismissed) return;
        setAttachedFiles((prev) => [...prev, ...valid]);
        const imageTokens = valid
          .filter((item) => item.mimeType?.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif)$/iu.test(item.name || ""))
          .map((item) => `![${item.name || "image"}](attachment:${item.id})`)
          .join("\n");
        if (imageTokens && !view.isDestroyed) {
          const cur = editableMarkdownOf(view.state.doc);
          const prefix = cur.trim().length > 0 && !cur.endsWith("\n") ? "\n\n" : "";
          const tr = view.state.tr.insertText(`${prefix}${imageTokens}`);
          view.dispatch(tr);
        } else {
          hasUserDocChange = true;
          scheduleAutoCommit();
        }
      });
    };
    uploadFilesRef.current = uploadFiles;

    const updateMentionMenu = () => {
      if (propsRef.current.completion?.enabled) {
        if (fieldRef.current) completionRef.current.syncCursor(fieldRef.current);
        return;
      }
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
          const attachments = attachedFilesRef.current;
          const { body, meta } = buildCommitPayload(trimmedMarkdown, "split", attachments);
          dismissed = true;
          clearTimers();
          emitDraft(false, true);
          if (attachments.length > 0) setAttachedFiles([]);
          void propsRef.current.onSplitAfter(body, meta);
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

    let decoCache: { doc: DocNode; inputs: MentionDecorationInputs; set: DecorationSet } | null = null;
    const mentionDecorations = (state: EditorState): DecorationSet => {
      if (!propsRef.current.completion?.enabled) return DecorationSet.empty;
      const inputs = decorationInputsRef.current;
      if (
        decoCache &&
        decoCache.doc === state.doc &&
        decoCache.inputs.mentionIndex === inputs.mentionIndex &&
        decoCache.inputs.busyInstances === inputs.busyInstances &&
        decoCache.inputs.currentUserIdentityId === inputs.currentUserIdentityId &&
        decoCache.inputs.references === inputs.references
      ) {
        return decoCache.set;
      }
      const text = editableMarkdownOf(state.doc);
      const set = text
        ? buildMentionSpanDecorations(
            state.doc,
            text,
            (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text),
            inputs,
            portals,
          )
        : DecorationSet.empty;
      decoCache = { doc: state.doc, inputs, set };
      return set;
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
            "Mod-Enter": () => {
              commitIfDirty("shortcut", true);
              return true;
            },
            Escape: () => {
              if (propsRef.current.completion?.enabled && completionRef.current.isCompletionOpen) {
                completionRef.current.dismissCompletion();
                scheduleAutoCommit();
                return true;
              }
              if (mentionOpenRef.current) {
                setMentionQuery(null);
                scheduleAutoCommit();
                return true;
              }
              if (
                propsRef.current.mode === "insert" &&
                (currentMarkdown().trim().length > 0 || attachedFilesRef.current.length > 0)
              ) {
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
          syntaxPlugin(),
          keymap(baseKeymap),
          dropCursor(),
          gapCursor(),
        ],
      }),
      attributes: {
        class: cn(
          "app-live-block-editor outline-none [&_p]:m-0 [&_p]:mt-4 [&_p:first-child]:mt-0 [&_p]:whitespace-pre-wrap [&_ul]:my-2 [&_ol]:my-2 [&_blockquote]:my-2",
          RICH_MESSAGE_CLASS_NAME,
        ),
        role: "textbox",
        "aria-multiline": "true",
        ...(propsRef.current.ariaLabel ? { "aria-label": propsRef.current.ariaLabel } : {}),
        spellcheck: "true",
        "data-live-block-editor": propsRef.current.mode,
        ...(propsRef.current.blockId ? { "data-live-block-id": propsRef.current.blockId } : {}),
        ...(propsRef.current.afterBlockId ? { "data-live-after-block-id": propsRef.current.afterBlockId } : {}),
        ...(propsRef.current.underBlockId ? { "data-live-under-block-id": propsRef.current.underBlockId } : {}),
      },
      decorations: mentionDecorations,
      handleKeyDown: (_view, event) => {
        if (!propsRef.current.completion?.enabled || !completionRef.current.isCompletionOpen) return false;
        return completionRef.current.handleCompletionKeyDown(keyEvent(event));
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.files;
        if (!items || items.length === 0) return false;
        const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
        if (!uploader) return false;
        const files = Array.from(items);
        if (files.length === 0) return false;
        event.preventDefault();
        uploadFiles(files);
        return true;
      },
      handleDrop: (_view, event) => {
        const files = event.dataTransfer?.files;
        const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
        if (!files || files.length === 0 || !uploader) return false;
        event.preventDefault();
        uploadFiles(Array.from(files));
        return true;
      },
      handleDOMEvents: {
        compositionstart: () => {
          composing = true;
          composingRef.current = true;
          if (autoCommitTimer !== null) {
            window.clearTimeout(autoCommitTimer);
            autoCommitTimer = null;
          }
          return false;
        },
        compositionend: () => {
          composing = false;
          composingRef.current = false;
          window.setTimeout(() => {
            if (!dismissed && !view.isDestroyed) {
              view.setProps({});
              updateMentionMenu();
              emitDraft(true);
              scheduleAutoCommit();
            }
          }, 40);
          return false;
        },
        blur: (_view, event) => {
          const nextFocus = (event as FocusEvent).relatedTarget;
          if (
            nextFocus instanceof Node &&
            (host.contains(nextFocus) || menuRef.current?.contains(nextFocus) || isInsideCompletionSurface(nextFocus))
          ) {
            return false;
          }
          window.setTimeout(() => {
            if (dismissed || view.isDestroyed) return;
            const activeEl = document.activeElement;
            if (
              activeEl &&
              (host.contains(activeEl) || menuRef.current?.contains(activeEl) || isInsideCompletionSurface(activeEl))
            ) {
              return;
            }
            if (propsRef.current.mode === "insert") {
              // Keep non-empty new drafts open across focus shifts (e.g. clicking the right rail);
              // dismiss empty insert slots cleanly so blank paper returns at rest.
              if (currentMarkdown().trim().length === 0 && attachedFilesRef.current.length === 0) {
                dismissed = true;
                clearTimers();
                emitDraft(false, true);
                propsRef.current.onCancel?.();
              }
              return;
            }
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
          const nextMd = editableMarkdownOf(nextState.doc);
          setIsEmptyDoc(nextMd.trim().length === 0);
          if (!transaction.getMeta("liveBlockExternal")) {
            updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd));
            setDraftText(nextMd);
          }
          propsRef.current.onBodyChange?.(nextMd);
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

    const fieldAdapter: ComposerField = {
      element: view.dom,
      get value() {
        return view.isDestroyed ? "" : editableMarkdownOf(view.state.doc);
      },
      set value(next: string) {
        if (view.isDestroyed) return;
        const cur = editableMarkdownOf(view.state.doc);
        if (cur === next) return;
        const doc = buildInitialDoc(next);
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
        tr.setMeta("liveBlockExternal", true);
        view.dispatch(tr);
      },
      get selectionStart() {
        if (view.isDestroyed) return 0;
        const { from, to, head } = view.state.selection;
        return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionStart;
      },
      get selectionEnd() {
        if (view.isDestroyed) return 0;
        const { from, to, head } = view.state.selection;
        return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionEnd;
      },
      get disabled() {
        return false;
      },
      setSelectionRange(start: number, end: number) {
        if (view.isDestroyed) return;
        const md = editableMarkdownOf(view.state.doc);
        const pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, start, md);
        const pmEnd = start === end ? pmStart : proseMirrorPosOfMarkdownOffset(view.state.doc, end, md);
        const tr = view.state.tr.setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd));
        view.dispatch(tr);
        if (propsRef.current.completion?.enabled) {
          completionRef.current.syncCursor(fieldAdapter);
        }
      },
      focus(options?: FocusOptions) {
        if (view.isDestroyed) return;
        view.dom.focus(options);
        view.focus();
      },
      blur() {
        if (!view.isDestroyed) view.dom.blur();
      },
    };
    fieldRef.current = fieldAdapter;
    (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = fieldAdapter;

    applyExternalDraftRef.current = (next: string) => {
      if (view.isDestroyed) return;
      const cur = editableMarkdownOf(view.state.doc);
      if (cur === next) return;
      const patch = minimalTextPatch(cur, next);
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.start, cur);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, patch.oldEnd, cur);
      const tr = view.state.tr.insertText(patch.insert, pmFrom, pmTo);
      tr.setMeta("liveBlockExternal", true);
      view.dispatch(tr);
      view.focus();
    };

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
    let focusRaf = 0;
    if (propsRef.current.autoFocus !== false) {
      view.focus();
      recommitFocusedSelection(view.dom);
      focusRaf = window.requestAnimationFrame(() => {
        focusRaf = 0;
        if (dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
        const active = document.activeElement;
        if (!active || active === document.body || active === document.documentElement) {
          view.focus();
          recommitFocusedSelection(view.dom);
        }
      });
    }
    if (propsRef.current.completion?.enabled) {
      completionRef.current.syncCursor(fieldAdapter);
    }
    if (propsRef.current.initialFiles?.length) {
      uploadFiles(propsRef.current.initialFiles);
    }
    if (hasUserDocChange) {
      scheduleAutoCommit();
    }

    if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
      reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
    }
    emitDraft(true, true);
    keepaliveTimer = window.setInterval(() => {
      if (!dismissed && !view.isDestroyed) emitDraft(true, true);
    }, LIVE_BLOCK_KEEPALIVE_MS);

    return () => {
      if (focusRaf) window.cancelAnimationFrame(focusRaf);
      clearTimers();
      if (!dismissed) {
        dismissed = true;
        emitDraft(false, true);
      }
      if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
        reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
      }
      delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
      fieldRef.current = null;
      viewRef.current = null;
      view.destroy();
    };
  }, [props.draftId, props.mode, props.blockId, props.afterBlockId, props.underBlockId, portals]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || view.isDestroyed || composingRef.current || view.composing) return;
    view.setProps({});
  }, [mentionReadIndex, busyInstances, currentUserIdentityId, referenceRanges]);

  useEffect(() => {
    if (!completion.isCompletionOpen) {
      resumeAutoCommitRef.current();
    }
  }, [completion.isCompletionOpen]);

  useEffect(() => {
    setMentionIndex((index) => (filteredMentions.length === 0 ? 0 : Math.min(index, filteredMentions.length - 1)));
  }, [filteredMentions.length]);

  const selectedAgents = useMemo(
    () => picks?.bindings.filter(isAgentBinding) ?? [],
    [picks],
  );

  return (
    <div
      className={cn("relative", props.className)}
      data-live-block-editor-wrap={props.mode}
      onClick={(event) => event.stopPropagation()}
    >
      {selectedAgents.length > 0 && (
        <div aria-label="Selected Agents" className="mb-1.5 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {selectedAgents.map((binding) => (
            <span key={`${binding.start}:${binding.end}`}>
              {binding.label ?? binding.text}
            </span>
          ))}
        </div>
      )}
      {props.mode === "insert" && (props.onUploadFile || props.onUploadImage) && (
        <input
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = event.currentTarget.files;
            if (files && files.length > 0) uploadFilesRef.current(Array.from(files));
            event.currentTarget.value = "";
          }}
        />
      )}
      <div className="relative">
        {props.placeholder && isEmptyDoc && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 text-[15px] leading-[1.68] text-muted-foreground/55 select-none"
          >
            {props.placeholder}
          </div>
        )}
        <div ref={hostRef} />
      </div>
      {portalEntries.map((entry) => (
        entry.face ? createPortal(<MentionChipFace of={entry.face} />, entry.element, entry.key) : null
      ))}
      {attachedFiles.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="live-block-attachments">
          {attachedFiles.map((file) => (
            <span
              key={file.id}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted/70 px-2 py-0.5 text-xs text-foreground/85"
            >
              <Paperclip className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{file.name || "attachment"}</span>
              <button
                type="button"
                aria-label={`Remove ${file.name || "attachment"}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))}
                className="ml-0.5 inline-flex size-4 items-center justify-center rounded hover:bg-foreground/10"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {uploadingCount > 0 && (
        <div className="mt-1 text-[11px] text-muted-foreground" data-testid="live-block-uploading">
          Uploading…
        </div>
      )}
      {commitError && (
        <div className="mt-1 text-xs font-medium text-destructive" role="alert">
          {commitError}
        </div>
      )}
      {completionEnabled && completion.isCompletionOpen && (
        <div
          ref={menuRef}
          className="absolute left-0 top-full z-40 mt-1.5 w-full max-w-[30rem]"
          data-testid="live-block-mention-menu"
          data-live-block-completion-popover="true"
        >
          <PaperPopover className="overflow-hidden">
            {completion.renderOverlays()}
          </PaperPopover>
        </div>
      )}
      {!completionEnabled && mentionQuery && filteredMentions.length > 0 && (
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
