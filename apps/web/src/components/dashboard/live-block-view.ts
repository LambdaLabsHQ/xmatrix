"use client";

import { channelEditFocusPreventScroll, liveMediaCanRevokeLocalUrl } from "@xmatrix/core-mbt";
import { hasIncompleteAgentDeclaration, pendingBlockCommands, type ChannelAttachment } from "@xmatrix/protocol";
import { pageSchema, preserveLiveEmptyParagraphs } from "@xmatrix/protocol/page-document";
import { chainCommands, splitBlock } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { DOMParser as ProseMirrorDOMParser, type Node as DocNode, type ParseOptions } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";
import { EditorState, Plugin, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { goToNextCell } from "prosemirror-tables";
import { DecorationSet, EditorView } from "prosemirror-view";
import { redo as yRedo, undo as yUndo, yCursorPluginKey, ySyncPluginKey, yUndoPlugin, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import { githubFileEmbeds } from "@/components/pages/page-github-file-embeds";
import { isTargetOwnedByEditorDom } from "@/components/document/editor-foreign-ui";
import {
  attachViewTcbDomInputEnvelope,
  clearTokenAnchor,
  createTcbInputGuardPlugin,
  createTcbTokenPinPlugin,
  dispatchPinnedCompletionFromLiveAnchor,
  pinTokenAnchor,
  sealKernelTransaction,
  sealKeymapCommands,
} from "./tcb-editor-input-bridge";
import { buildProgramsMap, programChips, programsKey } from "@/components/pages/page-program-chips";
import { activeTextblockSnapshot, createMarkdownBlockComposerField, createTextblockCompletionField, planTextblockCompletionEdit } from "@/components/document/document-textblock-completion";
import { buildSharedFormattingBindings, buildSharedMarkdownPlugins, buildSharedYjsCursorPlugins, createSharedDocumentNodeViews, documentRemoteChanges, remoteChangesKey, taskPlanLiveKey, taskPlanLivePlugin } from "@/components/document/document-editor-plugins";
import { isFullBlockSelected } from "@/components/document/document-flow-continuity";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { cn } from "@/lib/utils";
import type { PageCursorAwarenessUser } from "../pages/page-cursor-dom";
import { referencesKey } from "../pages/page-reference-chips";
import { documentFileReference, documentMediaUrl } from "./inline-attachments";
import { documentAccessError, documentViewFactory, type DocumentEditorBinding } from "./channel-document-window";
import { createChannelBlockLocalUndoManager } from "./channel-block-yjs-client";
import type { ChannelBlockYjsPool } from "./channel-block-yjs-pool";
import { extractTransferFiles } from "./composer-attachment-drop";
import { readNativeClipboardImageFiles, shouldQueryNativeClipboardImages } from "./native-clipboard-images";
import { isAttachmentPickerActive, subscribeNativeAttachmentPanel } from "./composer-attachment-picker";
import { buildMentionSpanDecorations, keyEvent, type ComposerField, type MentionDecorationInputs } from "./editor-mention-decorations";
import { updateComposerInvocationDraft } from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import { applyDocumentTransaction } from "@/components/document/document-transaction";
import {
  decideCrdtAttach,
  detectActiveMentionQuery,
  editableMarkdownOf,
  isLiveBlockCodeSelection,
  LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
  LIVE_BLOCK_CRDT_SYNC_WAIT_MS,
  markdownCursorOffsetsOf,
  minimalDocDiffTransaction,
  proseMirrorPosOfMarkdownOffset,
  reconcileCrdtAttachBody,
  remapMarkdownOffsetAcrossDiff,
  textblockMayActivateCompletion,
} from "./live-block-editor-helpers";
import { caretLineHoldsEditingCommand, commandFenceDecorations, liveBlockCommandState, type LiveBlockCommandState } from "./live-block-command-state";
import { buildMentionReadMessageScope } from "./mention-read-chip";
import { adjacentInvocationSpanForDelete, computeInvocationSpanRemovalRange, computeLiveBlockInvocationSpans, selectionEntersInvocationSpan, stepIntoInvocationSpan, type LiveBlockInvocationSpan } from "./live-block-invocation-spans";
import { createLiveBlockCollaborativeOverlayPlugin, liveBlockCollaborativeOverlayKey, resolveLiveBlockTaskPlanState } from "./live-block-collaborative-decorations";
import { registerLiveBlockEditorView } from "./live-block-view-registry";
import { buildInitialDoc, detectLiveMediaKind, isAtVisualBoundary, resolveInitialSelection, resolveStaticInitialSelection, sameStringSet, type DocSnapshot } from "./live-block-editor-utils";
import { armPointerDownEditIntent, clearPointerDownEditIntent, isCrossDocumentPointerIntent } from "./live-block-dom-helpers";
import { buildLiveBlockInvocationDecorations, flowInlineEmbedsKey, flowInlineEmbedsPlugin, liveBlockPictureRowDecorations } from "./live-block-decorations";
import { externalWorkingCursorsKey, externalWorkingCursorsPlugin } from "./live-block-external-cursors";
import { inlineImageAttachmentIdsOfDoc, liveBlockCodeBlockView, liveBlockImageView, restoreTableScrollOffsets } from "./live-block-node-views";
import { TIMELINE_HOST_REPARENTING_ATTR } from "./timeline-opening-tail";
import { RICH_MESSAGE_CLASS_NAME } from "./row-frames";
import { resolveWorkingCursorColor } from "./working-cursor-state";
import {
  liveBlockCommitErrorFrom,
  plainLiveBlockCommitError,
  type LiveBlockBindings,
  type PendingLiveUpload,
  type LiveBlockUploadHandle,
  type LiveBlockCaretTarget,
} from "./live-block-editor";
import { buildLiveBlockMediaInsertTransaction } from "./live-block-media-insert";
import { resolveLiveBlockCrdtSyncedAction } from "./live-block-write-pipeline";
import type { LiveBlockSession } from "./live-block-session";
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./document-prose-typography";

export { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS };

// Preserve literal LF soft breaks in Flow text nodes during DOM-change parsing.
class LiveBlockDOMParser extends ProseMirrorDOMParser {
  override parse(dom: Node, options: ParseOptions = {}) {
    return super.parse(dom, options.preserveWhitespace === true ? {
      ...options,
      preserveWhitespace: "full",
    } : options);
  }
}

const liveBlockDOMParser = new LiveBlockDOMParser(pageSchema, ProseMirrorDOMParser.fromSchema(pageSchema).rules);

// ProseMirror plugins, DOM integration and input handling for one mounted view.
export function mountLiveBlockView(b: LiveBlockBindings, session: LiveBlockSession) {
  const { propsRef } = b;
  const {
    history,
    initialDoc,
    initialOpenBody,
    host,
    imeGuard,
    scheduleAutoCommit,
    isImeBusy,
    writeLoop,
    commitIfDirty,
    currentMarkdown,
    insertStagedAppendAtEnd,
    clearTimers,
    emitDraft,
    isPersistentEdit,
    settlePersistentIdle,
    releaseBoundOwnership,
    landedMarkdown,
    dropPendingCommands,
    cancelAndRevertIfBuffered,
    escapeEditing,
    landBaseline,
    canPublishDraft,
    ensureStagedAppendAnchor,
    attachActiveWindowListeners,
    ensureKeepaliveTimer,
    isInsideEditorSurface,
    keepOpenOnBlur,
    scheduleBlurCommit,
  } = session;
  const activePendingUploads = b.pendingUploadsRef.current;
  const activeCommittedAttachmentsByPlace = b.committedAttachmentsByPlaceRef.current;

  const findImagePosBySrc = (src: string, at?: number): { pos: number; node: DocNode } | null => {
    if (view.isDestroyed) return null;
    let found: { pos: number; node: DocNode } | null = null;
    view.state.doc.descendants((node, pos) => {
      if (found) return false;
      if ((at === undefined || pos === at) && node.type.name === "image" && node.attrs.src === src) {
        found = { pos, node };
        return false;
      }
      return true;
    });
    return found;
  };
  const updateInlineImageIds = (doc: DocNode) => {
    const uploads = b.knownUploadedImagesRef.current;
    const nextIds = inlineImageAttachmentIdsOfDoc(doc, uploads.size ? [...uploads.values()] : undefined);
    b.setInlineImageIds((prev) => (sameStringSet(prev, nextIds) ? prev : nextIds));
    return nextIds;
  };
  const removeInlineImageBySrc = (src: string, at?: number) => {
    const found = findImagePosBySrc(src, at);
    if (!found || view.isDestroyed) return;
    const tr = view.state.tr.delete(found.pos, found.pos + found.node.nodeSize);
    if (at === undefined) tr.setMeta("liveBlockSync", true);
    view.dispatch(sealKernelTransaction(tr));
    updateInlineImageIds(view.state.doc);
  };
  b.removeInlineImageBySrcRef.current = removeInlineImageBySrc;

  const insertInlineMediaAtCaret = (items: ReadonlyArray<{ src: string; alt: string }>, at: number | null = null) => {
    if (view.isDestroyed || items.length === 0) return;
    const tr = buildLiveBlockMediaInsertTransaction(view.state, items, at);
    if (!tr) return;
    view.dispatch(sealKernelTransaction(tr.scrollIntoView()));
    updateInlineImageIds(view.state.doc);
  };

  const selectionOrder = new WeakMap<ChannelAttachment, number>();
  let nextSelection = 0;
  const bySelection = (a: ChannelAttachment, c: ChannelAttachment) => (selectionOrder.get(a) ?? -1) - (selectionOrder.get(c) ?? -1);
  let onUploadsDrained: () => void = () => {};

  const uploadFiles = (files: readonly File[], at: number | null = null) => {
    const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
    if (!uploader || files.length === 0) return;
    b.setCommitError(null);
    const entries = files.map((file) => {
      const kind = detectLiveMediaKind(file);
      const pending: PendingLiveUpload = {
        id: crypto.randomUUID(),
        name: file.name || (kind === "video" ? "video" : kind === "image" ? "image" : "attachment"),
        kind,
        previewUrl: kind === "video" || kind === "image" ? URL.createObjectURL(file) : null,
        status: "preparing",
        progress: 0,
        controller: new AbortController(),
        request: null,
      };
      activePendingUploads.set(pending.id, pending);
      return { file, pending };
    });
    b.uploadingCountRef.current = activePendingUploads.size;
    b.setPendingUploads((prev) => [...prev, ...entries.map((item) => item.pending)]);

    const mediaPlaceholders = entries
      .filter(({ pending }) => pending.kind === "image" || pending.kind === "video")
      .map(({ pending }) => ({ src: `attachment:${pending.id}`, alt: pending.name }));
    if (mediaPlaceholders.length > 0 && !view.isDestroyed) insertInlineMediaAtCaret(mediaPlaceholders, at);

    for (const { file, pending } of entries) {
      const order = nextSelection++;
      const finishPending = (keepPreviewUrl = false) => {
        const existing = activePendingUploads.get(pending.id);
        if (!existing) return false;
        activePendingUploads.delete(pending.id);
        b.uploadingCountRef.current = activePendingUploads.size;
        if (existing.previewUrl && liveMediaCanRevokeLocalUrl(keepPreviewUrl, false)) URL.revokeObjectURL(existing.previewUrl);
        b.setPendingUploads((prev) => prev.filter((item) => item.id !== pending.id));
        if (b.uploadingCountRef.current === 0 && !keepPreviewUrl) onUploadsDrained();
        return true;
      };

      void uploader(file, {
        signal: pending.controller.signal,
        onProgress: ({ status, progress }) => {
          const live = activePendingUploads.get(pending.id);
          if (!live || live.controller.signal.aborted || session.dismissed) return;
          const next: PendingLiveUpload = { ...live, status, progress };
          activePendingUploads.set(pending.id, next);
          if (next.kind === "file") b.setPendingUploads((prev) => prev.map((item) => (item.id === pending.id ? next : item)));
          else b.refreshImageViews();
        },
        onRequest: (request) => {
          const live = activePendingUploads.get(pending.id);
          if (!live || live.controller.signal.aborted || session.dismissed) return false;
          live.request = request;
        },
      }).then((uploaded) => {
        const pendingLive = activePendingUploads.get(pending.id);
        const reusePreviewUrl = Boolean(
          uploaded && pendingLive?.previewUrl && (pending.kind === "image" || pending.kind === "video")
          && !pending.controller.signal.aborted && !session.dismissed,
        );
        if (!pendingLive || !uploaded || pending.controller.signal.aborted || session.dismissed) {
          removeInlineImageBySrc(`attachment:${pending.id}`);
        }
        const wasActive = finishPending(reusePreviewUrl);
        if (!wasActive || pending.controller.signal.aborted || session.dismissed) {
          if (uploaded?.url) URL.revokeObjectURL(uploaded.url);
          return;
        }
        if (!uploaded) {
          b.setCommitError(plainLiveBlockCommitError(`Couldn't upload ${file.name || "file"}.`));
          return;
        }
        let mergedUploaded: ChannelAttachment = uploaded;
        if (reusePreviewUrl && pendingLive?.previewUrl) {
          if (uploaded.url && uploaded.url !== pendingLive.previewUrl && uploaded.url.startsWith("blob:")) URL.revokeObjectURL(uploaded.url);
          mergedUploaded = {
            ...uploaded,
            url: pendingLive.previewUrl,
            ...(uploaded.width === undefined && pendingLive.width !== undefined ? { width: pendingLive.width } : {}),
            ...(uploaded.height === undefined && pendingLive.height !== undefined ? { height: pendingLive.height } : {}),
          };
        }
        const uploadedKind = detectLiveMediaKind(mergedUploaded);
        const ref = propsRef.current.crdtSession && documentFileReference(mergedUploaded);
        if (uploadedKind === "image" || uploadedKind === "video") b.knownUploadedImagesRef.current.set(mergedUploaded.id, mergedUploaded);
        selectionOrder.set(mergedUploaded, order);
        const nextAttached = [...b.attachedFilesRef.current, mergedUploaded].sort(bySelection);
        b.attachedFilesRef.current = nextAttached;
        b.setAttachedFiles(nextAttached);
        if ((uploadedKind === "image" || uploadedKind === "video") && !view.isDestroyed) {
          const found = findImagePosBySrc(`attachment:${pending.id}`);
          const src = ref || `attachment:${mergedUploaded.id}`;
          const alt = mergedUploaded.name || found?.node.attrs.alt || (uploadedKind === "video" ? "video" : "image");
          if (found) {
            const tr = view.state.tr.setNodeMarkup(found.pos, undefined, {
              ...found.node.attrs,
              src,
              alt,
            }).setMeta("liveBlockSync", true);
            view.dispatch(sealKernelTransaction(tr));
            updateInlineImageIds(view.state.doc);
          } else {
            insertInlineMediaAtCaret([{ src, alt }]);
          }
        } else if (ref && !view.isDestroyed) {
          const link = pageSchema.marks.link.create({ href: ref });
          const label = pageSchema.text(mergedUploaded.name || "Download", [link]);
          view.dispatch(sealKernelTransaction(view.state.tr.replaceSelectionWith(pageSchema.nodes.paragraph.create(null, label), false).scrollIntoView()));
        }
        session.hasUserDocChange = true;
        scheduleAutoCommit();
      }, (error: unknown) => {
        removeInlineImageBySrc(`attachment:${pending.id}`);
        if (!finishPending(false) || pending.controller.signal.aborted || session.dismissed) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        b.setCommitError(
          liveBlockCommitErrorFrom(error, "Couldn't upload the file", {
            accountId: b.authUserRef.current?.id,
            accessToken: b.authAccessTokenRef.current,
          }, false)
          ?? plainLiveBlockCommitError("Couldn't upload the file."),
        );
      });
    }
  };
  b.uploadFilesRef.current = uploadFiles;
  const uploadHandle = propsRef.current.uploadHandleRef;
  const liveUploadHandle: LiveBlockUploadHandle = {
    uploadFiles,
    openPicker: () => b.handleAttachButtonClickRef.current(),
  };
  if (uploadHandle) uploadHandle.current = liveUploadHandle;

  const syncCompletionBlock = (targetView: EditorView) => {
    const snap = activeTextblockSnapshot(targetView.state);
    b.activeCompletionBlockRef.current = snap;
    if (!snap) {
      if (b.completionRef.current.cursor !== -1) b.completionRef.current.setCursor(-1);
      return;
    }
    b.updateCompletionDraft(snap.text, snap.isFirstTopLevelBlock);
    if (b.completionFieldRef.current) b.completionRef.current.syncCursor(b.completionFieldRef.current);
  };

  const updateMentionMenu = (targetView: EditorView = view) => {
    const { selection, doc } = targetView.state;
    if (propsRef.current.completion?.enabled) {
      if (isImeBusy(targetView)) return;
      if (
        !selection.empty
        || isLiveBlockCodeSelection(targetView.state)
        || (!b.anyCompletionPopoverOpenRef.current && !b.completionRef.current.isCompletionOpen && !textblockMayActivateCompletion(targetView.state))
      ) {
        b.activeCompletionBlockRef.current = null;
        if (b.completionRef.current.cursor !== -1) b.completionRef.current.setCursor(-1);
        return;
      }
      syncCompletionBlock(targetView);
      if (b.anyCompletionPopoverOpenRef.current) b.syncCaretRectRef.current();
      return;
    }
    if (!selection.empty || isImeBusy(targetView)) {
      b.setMentionQuery(null);
      clearTokenAnchor(targetView);
      return;
    }
    const found = detectActiveMentionQuery(doc, selection.from);
    b.setMentionQuery(found);
    if (found) {
      pinTokenAnchor(targetView, found.from, found.to, `@${found.query}`);
      b.setMentionIndex(0);
      b.syncCaretRectRef.current();
    } else {
      clearTokenAnchor(targetView);
    }
  };

  const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
    if (!snap) return true;
    const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content).setMeta("liveBlockUndo", true);
    const maxPos = tr.doc.content.size;
    tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos)));
    view.dispatch(sealKernelTransaction(tr));
    return true;
  };

  const confirmEmptyInsert = (): boolean =>
    propsRef.current.mode === "insert" && session.boundBlockId === null && currentMarkdown().trim().length === 0 && Boolean(propsRef.current.onEmptyEnter?.());

  const landCommandOnEnter = (): boolean => {
    const { state } = view;
    const commands = commandStateOf(state);
    if (commands.inline.length === 0 && !commands.hasDeletedCommand) return false;
    const text = editableMarkdownOf(state.doc);
    if (!caretLineHoldsEditingCommand(caretLineOf(state), commands.inline, (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text), commands.hasDeletedCommand)) {
      return false;
    }
    if (writeLoop.isInFlight() && writeLoop.queuedShortcutBody() === text.trim()) return false;
    const sendsMessage = propsRef.current.mode === "insert" && session.boundBlockId === null && propsRef.current.onEditBoundBlock === undefined;
    if (commitIfDirty("shortcut", sendsMessage)) {
      if (propsRef.current.completion?.enabled) b.completionRef.current.dismissCompletion();
      return true;
    }
    return session.awaitingConfirmationSync || hasIncompleteAgentDeclaration(text) || writeLoop.isInFlight();
  };

  const confirmOnEnter = (): boolean => {
    if (b.armedDeleteRef.current) {
      b.invocationSpanActionsRef.current.onConfirmDelete(b.armedDeleteRef.current.key);
      return true;
    }
    if (b.mentionOpenRef.current) {
      const picked = b.filteredMentionsRef.current[b.mentionIndexRef.current];
      if (picked) {
        b.applyMentionRef.current(picked);
        return true;
      }
    }
    return landCommandOnEnter() || confirmEmptyInsert();
  };

  const handleSplitEnter = (): boolean => {
    if (isImeBusy()) return false;
    if (propsRef.current.stagedAppendMarkdown && view.state.selection.empty && view.state.selection.from >= Selection.atEnd(view.state.doc).from) {
      if (insertStagedAppendAtEnd(view, "")) {
        scheduleAutoCommit();
        return true;
      }
    }
    return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(view.state, (tr) => view.dispatch(sealKernelTransaction(tr)), view);
  };

  const handleAdjacentInvocationDelete = (direction: "backward" | "forward"): boolean => {
    if (b.armedDeleteRef.current) {
      b.invocationSpanActionsRef.current.onConfirmDelete(b.armedDeleteRef.current.key);
      return true;
    }
    const { selection, doc } = view.state;
    if (!selection.empty || !decoCache || decoCache.doc !== doc || decoCache.invocationSpans.length === 0) return false;
    const adjacent = adjacentInvocationSpanForDelete(decoCache.invocationSpans, selection.from, direction);
    if (!adjacent) return false;
    b.setArmedDeleteState({ key: adjacent.key, byKeyboard: true });
    return true;
  };

  const finishLeaveBlock = (settleBlur: boolean) => {
    if (isPersistentEdit()) {
      settlePersistentIdle(settleBlur);
      return;
    }
    session.dismissed = true;
    clearTimers();
    emitDraft(false, true);
    releaseBoundOwnership();
  };

  const handleBackspace = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("backward")) return true;
    const { selection, doc } = view.state;
    if (!selection.empty || selection.from > Selection.atStart(doc).from || !propsRef.current.onMergeWithPrevious) return false;
    const md = propsRef.current.mode === "insert" && !currentMarkdown().trim() ? "" : currentMarkdown();
    if (propsRef.current.mode === "insert" && (writeLoop.isInFlight() || b.uploadingCountRef.current > 0 || b.attachedFilesRef.current.length > 0)) return true;
    if (!propsRef.current.onMergeWithPrevious(md, session.boundBlockId ?? undefined)) return false;
    session.skipParkOnUnmount = true;
    session.dismissed = true;
    clearTimers();
    emitDraft(false, true);
    return true;
  };

  const handleDelete = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("forward")) return true;
    const { selection, doc } = view.state;
    if (!selection.empty || selection.to < Selection.atEnd(doc).to || !propsRef.current.onMergeWithNext) return false;
    if (!propsRef.current.onMergeWithNext(currentMarkdown())) return false;
    if (!isPersistentEdit()) session.dismissed = true;
    clearTimers();
    emitDraft(false, true);
    return true;
  };

  const handleSelectAll = (): boolean => {
    if (isImeBusy()) return false;
    const { state } = view;
    if (!isFullBlockSelected(state)) {
      view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, Selection.atStart(state.doc).from, Selection.atEnd(state.doc).to)));
      return true;
    }
    if (!propsRef.current.onSelectAllDocument?.()) return true;
    commitIfDirty("navigate", false);
    finishLeaveBlock(true);
    return true;
  };

  const navigateAcrossBoundary = (direction: "up" | "down", goalX: number): boolean => {
    if (!propsRef.current.onNavigateAdjacent) return false;
    const md = currentMarkdown();
    const hasUnsentWork = md.trim().length > 0 || b.attachedFilesRef.current.length > 0 || b.uploadingCountRef.current > 0;
    if (hasUnsentWork && (b.uploadingCountRef.current > 0 || isImeBusy())) return false;
    if (hasUnsentWork) commitIfDirty("navigate", false);
    if (!propsRef.current.onNavigateAdjacent(direction, goalX, md)) return false;
    if (!hasUnsentWork) commitIfDirty("navigate", false);
    finishLeaveBlock(false);
    return true;
  };

  const handleVerticalNav = (direction: "up" | "down"): boolean => {
    if (isImeBusy()) return false;
    if (b.mentionOpenRef.current) {
      const count = b.filteredMentionsRef.current.length;
      if (count > 0) {
        b.setMentionIndex((idx) => (idx + (direction === "down" ? 1 : count - 1)) % count);
        return true;
      }
    }
    if (!propsRef.current.onNavigateAdjacent || !isAtVisualBoundary(view, direction)) return false;
    return navigateAcrossBoundary(direction, view.coordsAtPos(view.state.selection.from).left);
  };

  const handleHorizontalNav = (direction: "left" | "right"): boolean => {
    if (isImeBusy() || b.mentionOpenRef.current) return false;
    const { selection, doc } = view.state;
    if (!selection.empty) return false;
    if (decoCache && decoCache.doc === doc && decoCache.invocationSpans.length > 0) {
      const stepped = stepIntoInvocationSpan(decoCache.invocationSpans, selection.from, direction);
      if (stepped !== null) {
        view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, stepped)));
        return true;
      }
    }
    if (!propsRef.current.onNavigateAdjacent) return false;
    if (direction === "left") return selection.from === TextSelection.atStart(doc).from && navigateAcrossBoundary("up", Number.MAX_SAFE_INTEGER);
    return selection.to === TextSelection.atEnd(doc).to && navigateAcrossBoundary("down", 0);
  };

  let decoBaseCache: {
    doc: DocNode;
    inputs: MentionDecorationInputs;
    landed: string;
    invocationScopeKey: string;
    commands: LiveBlockCommandState;
    allInvocationSpans: readonly LiveBlockInvocationSpan[];
  } | null = null;
  let decoCache: {
    doc: DocNode;
    inputs: MentionDecorationInputs;
    landed: string;
    invocationScopeKey: string;
    revealedMask: string;
    commands: LiveBlockCommandState;
    invocationSpans: readonly LiveBlockInvocationSpan[];
    set: DecorationSet;
  } | null = null;

  const commandStateOf = (state: EditorState): LiveBlockCommandState => {
    const landed = landedMarkdown();
    return decoCache && decoCache.doc === state.doc && decoCache.landed === landed
      ? decoCache.commands
      : liveBlockCommandState(landed, editableMarkdownOf(state.doc));
  };
  const caretLineOf = (state: EditorState) => {
    const { $from } = state.selection;
    const inCode = $from.parent.type.spec.code === true;
    return {
      lineStart: $from.start(),
      lineEnd: $from.end(),
      inCode,
      ...(inCode ? { codeLanguage: String($from.parent.attrs.language ?? ""), codeText: $from.parent.textContent } : {}),
    };
  };
  const mentionDecorations = (state: EditorState): DecorationSet => {
    const inputs = b.decorationInputsRef.current;
    const landed = landedMarkdown();
    const editable = b.viewRef.current ? b.viewRef.current.editable : true;
    const docText = editableMarkdownOf(state.doc);
    const effectiveScope = /[@＠]/u.test(docText)
      ? (b.invocationScopeRef.current ?? (b.localLandedAtRef.current ? buildMentionReadMessageScope({
        displayBody: docText,
        localLandedAt: b.localLandedAtRef.current,
      }) : null))
      : null;
    const invocationScopeKey = effectiveScope
      ? `${effectiveScope.sequence ?? 0}:${effectiveScope.launches?.length ?? 0}:${effectiveScope.rejections?.length ?? 0}:${effectiveScope.continuations?.length ?? 0}:${effectiveScope.stops?.length ?? 0}:${effectiveScope.controls?.length ?? 0}:${effectiveScope.notices?.length ?? 0}:${effectiveScope.interrupts?.length ?? 0}:${effectiveScope.launchStatusUnavailable ? 1 : 0}:${editable ? 1 : 0}`
      : "";
    if (!decoBaseCache || decoBaseCache.doc !== state.doc || decoBaseCache.landed !== landed || decoBaseCache.invocationScopeKey !== invocationScopeKey || decoBaseCache.inputs !== inputs) {
      const commands = liveBlockCommandState(landed, docText);
      const allInvocationSpans = docText && effectiveScope
        ? computeLiveBlockInvocationSpans({
            doc: state.doc,
            text: docText,
            posOf: (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText),
            scope: effectiveScope,
            mentionIndex: inputs.mentionIndex,
            editingCommands: commands.inline,
            selection: { from: -1, to: -1 },
            editable: false,
          })
        : [];
      decoBaseCache = { doc: state.doc, inputs, landed, invocationScopeKey, commands, allInvocationSpans };
    }
    const { commands, allInvocationSpans } = decoBaseCache;
    let revealedMask = "";
    if (editable && allInvocationSpans.length > 0) {
      for (let i = 0; i < allInvocationSpans.length; i += 1) {
        const span = allInvocationSpans[i]!;
        if (selectionEntersInvocationSpan(state.selection, span.from, span.to)) revealedMask += revealedMask ? `,${i}` : `${i}`;
      }
    }
    if (decoCache && decoCache.doc === state.doc && decoCache.landed === landed && decoCache.invocationScopeKey === invocationScopeKey && decoCache.revealedMask === revealedMask && decoCache.inputs === inputs) {
      return decoCache.set;
    }
    const posOf = (offset: number) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText);
    const invocationSpans = editable && revealedMask
      ? allInvocationSpans.filter((span) => !selectionEntersInvocationSpan(state.selection, span.from, span.to))
      : allInvocationSpans;
    const set = docText
      ? buildMentionSpanDecorations(state.doc, docText, posOf, inputs, commands.inline, invocationSpans, b.mentionFacePortals)
        .add(state.doc, [
          ...commandFenceDecorations(state.doc, docText, commands.fences),
          ...(invocationSpans.length > 0 ? buildLiveBlockInvocationDecorations(invocationSpans, b.invocationPortals) : []),
        ])
      : DecorationSet.empty;
    decoCache = {
      doc: state.doc,
      inputs,
      landed,
      invocationScopeKey,
      revealedMask,
      commands,
      invocationSpans,
      set,
    };
    return set;
  };

  const resolveInvocationSpan = (spanKey: string): LiveBlockInvocationSpan | undefined => {
    if (decoCache && decoCache.doc === view.state.doc) {
      const hit = decoCache.invocationSpans.find((span) => span.key === spanKey);
      if (hit) return hit;
    }
    const text = editableMarkdownOf(view.state.doc);
    const scopeNow = b.invocationScopeRef.current;
    if (!text || !scopeNow) return undefined;
    return computeLiveBlockInvocationSpans({
      doc: view.state.doc,
      text,
      posOf: (offset) => proseMirrorPosOfMarkdownOffset(view.state.doc, offset, text),
      scope: scopeNow,
      mentionIndex: b.decorationInputsRef.current.mentionIndex,
      editingCommands: commandStateOf(view.state).inline,
      selection: view.state.selection,
      editable: true,
    }).find((span) => span.key === spanKey);
  };

  b.commandActionsRef.current = {
    onConfirm: () => {
      if (view.isDestroyed || isImeBusy()) return;
      const sendsMessage = propsRef.current.mode === "insert" && session.boundBlockId === null && propsRef.current.onEditBoundBlock === undefined;
      if ((landCommandOnEnter() || commitIfDirty("shortcut", sendsMessage)) && !session.awaitingConfirmationSync && !view.isDestroyed) {
        view.dom.blur();
        const active = view.dom.ownerDocument.activeElement;
        if (active instanceof HTMLElement && b.wrapRef.current?.contains(active)) active.blur();
      }
    },
    onCancel: () => {
      if (view.isDestroyed || isImeBusy()) return;
      const wasFocused = view.hasFocus();
      dropPendingCommands();
      if (wasFocused && !view.isDestroyed) view.focus();
    },
  };

  b.invocationSpanActionsRef.current = {
    onEdit: (spanKey) => {
      if (view.isDestroyed) return;
      const span = resolveInvocationSpan(spanKey);
      if (!span) return;
      b.setArmedDeleteState(null);
      view.focus();
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, Math.min(span.from + 1, span.to))));
    },
    onArmDelete: (spanKey) => { if (!view.isDestroyed) b.setArmedDeleteState({
      key: spanKey,
      byKeyboard: false,
    }); },
    onConfirmDelete: (spanKey) => {
      if (view.isDestroyed) return;
      const span = resolveInvocationSpan(spanKey);
      b.setArmedDeleteState(null);
      if (!span) return;
      const range = computeInvocationSpanRemovalRange(view.state.doc, span.from, span.to);
      view.dispatch(sealKernelTransaction(view.state.tr.delete(range.from, range.to)));
      commitIfDirty("shortcut", false);
    },
    onCancelDelete: () => b.setArmedDeleteState(null),
  };

  const runHistoryStep = (dir: "undo" | "redo") => {
    if (session.crdtAttached) {
      (dir === "undo" ? yUndo : yRedo)(view.state);
      return true;
    }
    const snap = { doc: view.state.doc, from: view.state.selection.from, to: view.state.selection.to };
    return restoreSnapshot(dir === "undo" ? history.undo(snap) : history.redo(snap));
  };

  const composingMentions = new Plugin<DecorationSet | null>({
    state: {
      init: () => null,
      apply(tr, mapped, before) {
        if (!imeGuard.isBusy()) return null;
        if (decoCache?.doc === before.doc) {
          const caret = before.selection;
          mapped = caret.empty && decoCache.invocationSpans.some((span) => span.to === caret.from) ? decoCache.set : null;
        }
        return mapped?.map(tr.mapping, tr.doc) ?? null;
      },
    },
  });

  const buildBasePlugins = (): Plugin[] => [
    composingMentions,
    createTcbInputGuardPlugin({
      isBusy: isImeBusy,
      onKeyDown: (keyView, event) => {
        if (imeGuard.handleKeyDown(event)) return false;
        const plainEnter = event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
        if (isImeBusy()) {
          if (!plainEnter || !event.isTrusted || event.eventPhase === Event.NONE) return false;
          imeGuard.settleForShortcut(keyView);
          return !isImeBusy() && landCommandOnEnter();
        }
        if (propsRef.current.completion?.enabled && b.completionRef.current.isCompletionOpen
          && b.completionRef.current.handleCompletionKeyDown(keyEvent(event))) return true;
        return plainEnter && confirmOnEnter();
      },
    }),
    createTcbTokenPinPlugin(),
    keymap(sealKeymapCommands(buildSharedFormattingBindings({
      "Mod-a": handleSelectAll,
      "Mod-z": () => runHistoryStep("undo"),
      "Mod-Shift-z": () => runHistoryStep("redo"),
      "Mod-y": () => runHistoryStep("redo"),
      "Mod-Enter": () => {
        if (isImeBusy()) return false;
        if (!confirmEmptyInsert()) commitIfDirty("shortcut", true);
        return true;
      },
      Escape: () => {
        if (isImeBusy()) return false;
        if (b.armedDeleteRef.current) {
          b.setArmedDeleteState(null);
          return true;
        }
        if (propsRef.current.completion?.enabled && b.completionRef.current.isCompletionOpen) {
          b.completionRef.current.dismissCompletion();
          scheduleAutoCommit();
          return true;
        }
        if (b.mentionOpenRef.current) {
          b.setMentionQuery(null);
          scheduleAutoCommit();
          return true;
        }
        if (propsRef.current.mode === "insert" && session.boundBlockId === null && (currentMarkdown().trim().length > 0 || b.attachedFilesRef.current.length > 0)) {
          return true;
        }
        if (propsRef.current.mode === "insert" && session.boundBlockId !== null) {
          if (dropPendingCommands()) commitIfDirty("shortcut", true);
          else cancelAndRevertIfBuffered();
          return true;
        }
        escapeEditing();
        return true;
      },
      Tab: () => {
        if (isImeBusy()) return false;
        if (b.mentionOpenRef.current) {
          const picked = b.filteredMentionsRef.current[b.mentionIndexRef.current];
          if (picked) {
            b.applyMentionRef.current(picked);
            return true;
          }
        }
        return chainCommands(goToNextCell(1), sinkListItem(pageSchema.nodes.list_item))(view.state, (tr) => view.dispatch(sealKernelTransaction(tr)));
      },
      "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(pageSchema.nodes.list_item)),
      ArrowUp: () => handleVerticalNav("up"),
      ArrowDown: () => handleVerticalNav("down"),
      ArrowLeft: () => handleHorizontalNav("left"),
      ArrowRight: () => handleHorizontalNav("right"),
    }))),
    ...buildSharedMarkdownPlugins({
      references: () => b.referenceTargetsRef.current,
      preMarkdownPlugins: [keymap(sealKeymapCommands({
        Enter: handleSplitEnter,
        Backspace: handleBackspace,
        Delete: handleDelete,
      }))],
      postMarkdownPlugins: [
        liveBlockPictureRowDecorations(),
        githubFileEmbeds(() => propsRef.current.readGitHubFile),
        flowInlineEmbedsPlugin(() => propsRef.current.inlineEmbeds),
        createLiveBlockCollaborativeOverlayPlugin(
          () => ({
            cursor: propsRef.current.collaborativeCursor,
            selections: propsRef.current.collaborativeSelections,
          }),
          b.collabCursorRegistry,
          () => session.crdtSession?.awareness,
        ),
        taskPlanLivePlugin((doc) => resolveLiveBlockTaskPlanState(doc, propsRef.current.collaborativeCursor, propsRef.current.externalCursors)),
        externalWorkingCursorsPlugin({
          getCursors: () => propsRef.current.externalCursors,
          getMarkdown: (doc) => editableMarkdownOf(doc),
          getOnClick: () => propsRef.current.onExternalCursorClick,
          getYjsAwareness: () => session.crdtSession?.awareness,
        }),
        programChips(
          (conversationId) => propsRef.current.onOpenConversation?.(conversationId),
          () => {},
          (answer) => propsRef.current.onAnswerOpenCard?.(answer) ?? Promise.resolve(undefined),
        ),
      ],
    }),
  ];

  const buildCrdtPlugins = (binding: DocumentEditorBinding): Plugin[] => [
    ...buildSharedYjsCursorPlugins(binding.fragment, binding.awareness, {
      defaultActivity: "editing",
      observeFloatingFlags: !host.closest?.(".app-message-timeline"),
      cursorAppearance: () => (state) => {
        const peerUser = (state as { user?: PageCursorAwarenessUser }).user;
        return peerUser ? propsRef.current.crdtSession?.resolveCursorFace?.(peerUser) : undefined;
      },
    }),
    yUndoPlugin({ undoManager: createChannelBlockLocalUndoManager(binding.fragment) }),
    documentRemoteChanges(binding.fragment, binding.awareness),
  ];

  const swapViewState = (doc: DocNode, plugins: Plugin[], selection?: Selection) => {
    view.updateState(EditorState.create({
      schema: pageSchema,
      doc,
      ...(selection ? { selection } : {}),
      plugins,
    }));
    b.bumpEditorStateVersion();
    if (propsRef.current.programs?.length) view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
  };

  const focusEditorView = () => {
    if (channelEditFocusPreventScroll(
      propsRef.current.mode === "edit",
      propsRef.current.initialCaret?.kind === "coords"
        || (propsRef.current.initialCaret?.kind === "offset" && typeof propsRef.current.initialCaret.anchorViewportTop === "number"),
    )) {
      view.dom.focus({ preventScroll: true });
    }
    view.focus();
  };

  const attachCrdt = () => {
    if (!session.crdtSession || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed) return;
    const preSyncDoc = view.state.doc;
    const preSyncMd = editableMarkdownOf(preSyncDoc);
    const { from, to, head } = view.state.selection;
    const preSyncOffsets = markdownCursorOffsetsOf(preSyncDoc, from, to, head);
    const hadFocus = view.hasFocus();
    const preSyncBaseline = session.baselineMarkdown;
    const preSyncHasUserChange = session.hasUserDocChange;
    const preSyncHasLocalHttpCommit = session.hasLocalHttpCommit;
    const preSyncPreHttpServerBody = session.preHttpCommitServerBody;

    const syncedDoc = session.crdtSession.fragment.length > 0
      ? yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema)
      : preSyncDoc;
    session.crdtAttached = true;
    session.pendingCrdtAttach = false;
    swapViewState(
      syncedDoc,
      [...buildCrdtPlugins(session.crdtSession), ...buildBasePlugins()],
      syncedDoc.eq(preSyncDoc)
        ? TextSelection.create(syncedDoc, Math.max(0, Math.min(from, syncedDoc.content.size)), Math.max(0, Math.min(to, syncedDoc.content.size)))
        : undefined,
    );
    view.dom.dataset.liveBlockCrdt = "active";

    const syncedMd = editableMarkdownOf(view.state.doc);
    landBaseline(syncedMd);
    session.lastConfirmedServerBody = syncedMd;
    if (session.crdtSyncWaitTimer !== null) {
      window.clearTimeout(session.crdtSyncWaitTimer);
      session.crdtSyncWaitTimer = null;
    }
    b.setIsEmptyDoc(!syncedMd.trim());

    const reconciled = reconcileCrdtAttachBody({
      initialOpenBody,
      preSyncBaseline,
      preHttpCommitServerBody: preSyncPreHttpServerBody,
      preSyncMd,
      syncedMd,
      hasUserDocChange: preSyncHasUserChange,
      hasLocalHttpCommit: preSyncHasLocalHttpCommit,
      hasStructuralLocalDiff: !preSyncDoc.eq(syncedDoc),
    });
    if (reconciled.action === "restore_local" || reconciled.action === "merge") {
      const targetDoc = reconciled.action === "restore_local" ? preSyncDoc : preserveLiveEmptyParagraphs(preSyncDoc, buildInitialDoc(reconciled.body));
      const diffTr = minimalDocDiffTransaction(view.state, targetDoc);
      if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockSync", true).setMeta("liveBlockCrdtReconcile", true)));
      if (reconciled.action === "restore_local") session.hasUserDocChange = preSyncHasUserChange;
      b.setIsEmptyDoc(!editableMarkdownOf(view.state.doc).trim());
    } else {
      b.setDraftText(syncedMd);
      if (canPublishDraft()) propsRef.current.onBodyChange?.(syncedMd, b.attachedFilesRef.current);
    }

    let pmStart: number;
    let pmEnd: number;
    if (view.state.doc.eq(preSyncDoc)) {
      pmStart = Math.max(0, Math.min(from, view.state.doc.content.size));
      pmEnd = Math.max(pmStart, Math.min(to, view.state.doc.content.size));
    } else {
      const activeMd = editableMarkdownOf(view.state.doc);
      const mappedStart = remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionStart);
      const mappedEnd = preSyncOffsets.selectionStart === preSyncOffsets.selectionEnd
        ? mappedStart
        : remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionEnd);
      pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, mappedStart, activeMd);
      pmEnd = mappedStart === mappedEnd ? pmStart : proseMirrorPosOfMarkdownOffset(view.state.doc, mappedEnd, activeMd);
    }
    if (view.state.selection.from !== pmStart || view.state.selection.to !== pmEnd) {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd)).setMeta("liveBlockSync", true));
    }
    if (hadFocus && !view.hasFocus()) focusEditorView();
    if (!session.resumeConfirmation(preSyncDoc) && session.hasUserDocChange) scheduleAutoCommit();
  };

  const scheduleCrdtAttach = () => {
    if (!session.crdtSession || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed || !session.crdtSession.synced) return;
    const syncedMd = session.crdtSession.fragment.length > 0
      ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema))
      : editableMarkdownOf(view.state.doc);
    const expectedEntityVersion = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
    const isLagging = expectedEntityVersion > 0 && session.crdtSession.entityVersion > 0
      && session.crdtSession.entityVersion < expectedEntityVersion && syncedMd.trim() !== editableMarkdownOf(view.state.doc).trim();
    const freshTail = propsRef.current.crdtSession?.appendAtTail && !session.boundBlockId
      && session.hasUserDocChange && (!session.crdtSession.fragment.length || !syncedMd.trim());
    const decision = isLagging
      ? { action: "defer" as const, reason: "awaiting_http_sync" as const }
      : decideCrdtAttach({
          composing: isImeBusy() || (!freshTail && imeGuard.isInputProtected(view)),
          committing: writeLoop.isInFlight() || b.uploadingCountRef.current > 0,
          lastUserInputAt: session.lastUserInputAt,
          now: Date.now(),
          quietMs: freshTail ? 0 : LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
          hasLocalHttpCommit: session.hasLocalHttpCommit,
          preHttpCommitServerBody: session.preHttpCommitServerBody,
          lastConfirmedServerBody: session.lastConfirmedServerBody,
          syncedMd,
          hasReceivedPostCommitSync: session.hasReceivedPostCommitSync,
        });
    if (decision.action === "defer") {
      session.pendingCrdtAttach = true;
      if (decision.reason === "quiet_window") {
        if (session.crdtAttachTimer !== null) window.clearTimeout(session.crdtAttachTimer);
        session.crdtAttachTimer = window.setTimeout(() => {
          session.crdtAttachTimer = null;
          scheduleCrdtAttach();
        }, decision.waitMs);
      } else if (decision.reason === "awaiting_http_sync" && session.crdtSyncWaitTimer === null) {
        session.crdtSyncWaitTimer = window.setTimeout(() => {
          session.crdtSyncWaitTimer = null;
          if (session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed) return;
          session.crdtFallback = true;
          session.pendingCrdtAttach = false;
          view.dom.dataset.liveBlockCrdt = "fallback";
          session.crdtUnsubscribe?.();
          session.crdtUnsubscribe = null;
          session.crdtSession?.destroy();
          session.crdtSession = null;
        }, LIVE_BLOCK_CRDT_SYNC_WAIT_MS);
      }
      return;
    }
    if (session.crdtSyncWaitTimer !== null) {
      window.clearTimeout(session.crdtSyncWaitTimer);
      session.crdtSyncWaitTimer = null;
    }
    attachCrdt();
  };
  onUploadsDrained = () => {
    if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach();
  };

  let crdtPoolRef: ChannelBlockYjsPool | null = null;
  let crdtChannelId: string | null = null;
  let crdtBlockId: string | null = null;
  let crdtToken: string | null = null;
  let mountDoc = initialDoc;
  let mountPlugins = buildBasePlugins();

  const acquireCrdtSession = (): DocumentEditorBinding | null => {
    if (session.crdtSession || session.dismissed) return session.crdtSession;
    const blockId = propsRef.current.blockId ?? session.boundBlockId ?? "";
    const crdtConfig = propsRef.current.crdtSession;
    if (!crdtConfig?.channelId || !crdtConfig.token || (!crdtConfig.appendAtTail && (propsRef.current.mode !== "edit" || !blockId))) return null;
    const currentUser = b.authUserRef.current;
    const displayName = currentUser?.name?.trim() || currentUser?.email?.split("@")[0]?.trim() || "You";
    const sessionInput = {
      channelId: crdtConfig.channelId,
      blockId,
      token: crdtConfig.token,
      user: {
        ...(currentUser?.id ? { id: currentUser.id } : {}),
        name: displayName,
        color: crdtConfig.userColor || resolveWorkingCursorColor({
          kind: "user",
          id: currentUser?.id ?? "me",
          name: displayName,
        }),
      },
    };
    crdtChannelId = crdtConfig.channelId;
    crdtBlockId = blockId;
    crdtToken = crdtConfig.token;
    if (crdtConfig.sessionPool) {
      crdtPoolRef = crdtConfig.sessionPool;
      session.crdtSession = crdtConfig.sessionPool.acquire(sessionInput, documentViewFactory()).session;
    } else {
      session.crdtSession = documentViewFactory()(sessionInput);
      session.crdtSession.start();
    }
    session.crdtSession.bindComposingGate(imeGuard.isBusy);
    session.crdtSession.bindInboundDeferGate(() => imeGuard.isInputProtected());
    return session.crdtSession;
  };

  if ((!isPersistentEdit() || propsRef.current.autoFocus !== false || Boolean(propsRef.current.initialDirty)) && propsRef.current.mode === "edit" && propsRef.current.blockId) {
    const initialCrdt = acquireCrdtSession();
    if (initialCrdt) {
      const expected = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
      const isLagging = expected > 0 && initialCrdt.entityVersion > 0 && initialCrdt.entityVersion < expected;
      if (initialCrdt.synced && !initialCrdt.fallback && !isLagging && initialCrdt.fragment.length > 0 && !propsRef.current.initialDirty && propsRef.current.initialBaselineBody === undefined) {
        mountDoc = yXmlFragmentToProseMirrorRootNode(initialCrdt.fragment, pageSchema);
        mountPlugins = [...buildCrdtPlugins(initialCrdt), ...mountPlugins];
        session.crdtAttached = true;
        const frameZeroMd = editableMarkdownOf(mountDoc);
        session.baselineMarkdown = frameZeroMd;
        session.lastConfirmedServerBody = frameZeroMd;
        session.preHttpCommitServerBody = frameZeroMd;
        b.setDraftText(frameZeroMd);
        b.setLandedDraft(frameZeroMd);
        b.setIsEmptyDoc(!frameZeroMd.trim());
      }
    }
  }

  const staticInitialSelection = resolveStaticInitialSelection(mountDoc, propsRef.current.initialCaret, {
    defaultToStart: isPersistentEdit() && propsRef.current.autoFocus === false,
  });
  let mountedEditorDom: HTMLElement | null = null;
  b.decorationInputsRef.current = b.mentionDecorations;
  const syncSelectionBarOnUp = (targetView: EditorView) => {
    b.syncSelectionBarRef.current(targetView);
    if (!targetView.hasFocus()) window.requestAnimationFrame(() => { if (!targetView.isDestroyed) b.syncSelectionBarRef.current(targetView); });
  };
  const view: EditorView = new EditorView((dom) => { mountedEditorDom = dom; }, {
    domParser: liveBlockDOMParser,
    state: EditorState.create({
      schema: pageSchema,
      doc: mountDoc,
      ...(staticInitialSelection ? { selection: staticInitialSelection } : {}),
      plugins: mountPlugins,
    }),
    attributes: {
      class: cn(
        LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS,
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
    nodeViews: createSharedDocumentNodeViews(
      {
        image: liveBlockImageView(
          () => b.imageResolverRef.current,
          b.imageViewsRef.current,
          {
            mount: (el, target) => b.attachmentPortals.mount(el, target),
            unmount: (el) => b.attachmentPortals.unmount(el),
          },
        ),
        code_block: liveBlockCodeBlockView(() => propsRef.current.blockFoldStore),
      },
      { getBlockFoldStore: () => propsRef.current.blockFoldStore },
    ),
    decorations(state) {
      const mentions = (imeGuard.isBusy() && composingMentions.getState(state)) || mentionDecorations(state);
      const comments = b.commentDecorationsRef.current(state.doc);
      return comments.length > 0 ? mentions.add(state.doc, comments) : mentions;
    },
    handleTextInput: (inputView, from, _to, text) => {
      if (isImeBusy(inputView)) return false;
      ensureStagedAppendAnchor(inputView);
      if (propsRef.current.stagedAppendMarkdown && inputView.state.selection.empty && from >= Selection.atEnd(inputView.state.doc).from && text.length > 0) {
        if (insertStagedAppendAtEnd(inputView, text)) {
          scheduleAutoCommit();
          return true;
        }
      }
      return false;
    },
    handlePaste: (pasteView, event) => {
      const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
      if (!uploader) return false;
      const files = extractTransferFiles(event.clipboardData);
      if (files.length === 0) {
        const bridge = getDesktopBridge();
        if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) return false;
        const fallbackPlainText = event.clipboardData ? (event.clipboardData.getData("text/plain") || event.clipboardData.getData("text")) : "";
        event.preventDefault();
        void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles, error }) => {
          if (session.dismissed || pasteView.isDestroyed) return;
          if (nativeFiles.length > 0) uploadFiles(nativeFiles);
          else if (error) b.setCommitError(plainLiveBlockCommitError(error));
          else if (fallbackPlainText) {
            const { from, to } = pasteView.state.selection;
            pasteView.dispatch(sealKernelTransaction(pasteView.state.tr.insertText(fallbackPlainText, from, to)));
          }
        });
        return true;
      }
      const plainText = event.clipboardData?.getData("text/plain").trim() ?? "";
      const names = new Set(files.map((file) => file.name).filter(Boolean));
      if (plainText && !plainText.split(/\r?\n/u).every((line) => names.has(line.trim())) && !files.every((f) => f.type.startsWith("image/"))) {
        return false;
      }
      event.preventDefault();
      uploadFiles(files);
      return true;
    },
    handleDrop: (dropView, event) => {
      const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
      if (!uploader || !event.dataTransfer) return false;
      const files = extractTransferFiles(event.dataTransfer);
      if (files.length === 0) return false;
      const coords = dropView.posAtCoords({ left: event.clientX, top: event.clientY });
      event.preventDefault();
      uploadFiles(files, coords?.pos ?? null);
      return true;
    },
    handleDOMEvents: {
      ...imeGuard.domEvents,
      touchstart: (touchView, event) => {
        if (!isPersistentEdit() || !isTargetOwnedByEditorDom(touchView.dom, event.target)) return false;
        const touch = (event as TouchEvent).touches?.[0];
        armPointerDownEditIntent({
          targetKey: propsRef.current.draftId,
          anchor: null,
          clientX: touch?.clientX ?? 0,
          clientY: touch?.clientY ?? 0,
        }, touchView.dom.ownerDocument);
        return false;
      },
      pointerdown: (ptrView, event) => {
        if (!isTargetOwnedByEditorDom(ptrView.dom, event.target)) return false;
        propsRef.current.onUserInputEngaged?.();
        const pe = event as PointerEvent;
        if (!isPersistentEdit() || pe.button !== 0) return false;
        const target = event.target instanceof Element ? event.target : null;
        session.pointerDownActive = true;
        const clickedCell = !ptrView.hasFocus() ? target?.closest<HTMLElement>("td, th") ?? null : null;
        session.pendingUnfocusedCellClick = clickedCell && ptrView.dom.contains(clickedCell) ? {
          left: pe.clientX,
          top: pe.clientY,
          cell: clickedCell,
        } : null;
        armPointerDownEditIntent({
          targetKey: propsRef.current.draftId,
          anchor: null,
          clientX: pe.clientX,
          clientY: pe.clientY,
        }, ptrView.dom.ownerDocument);
        if (!session.crdtSession) acquireCrdtSession();
        return false;
      },
      click: (clickedView, event) => {
        if (!isTargetOwnedByEditorDom(clickedView.dom, event.target)) return false;
        const target = event.target instanceof Element ? event.target : null;
        const href = target?.closest("a")?.getAttribute("href");
        const download = href?.startsWith("xmatrix:channel-file/") && documentMediaUrl(propsRef.current.crdtSession?.channelId, href);
        if (download) {
          event.preventDefault();
          window.open(download, "_blank", "noopener,noreferrer");
          return true;
        }
        if (isPersistentEdit() && isCrossDocumentPointerIntent(propsRef.current.draftId, clickedView.dom.ownerDocument)) {
          event.preventDefault();
          event.stopPropagation();
          clearPointerDownEditIntent(clickedView.dom.ownerDocument);
          clickedView.dom.blur();
          return true;
        }
        const anchor = target?.closest<HTMLAnchorElement>("a[href]");
        if (!anchor || !clickedView.dom.contains(anchor)) return false;
        event.preventDefault();
        if ((event as MouseEvent).button !== 0 || !clickedView.dom.ownerDocument.getSelection()?.isCollapsed) return true;
        if (!["http:", "https:", "mailto:", "tel:"].includes(anchor.protocol)) return true;
        if (propsRef.current.onOpenInternalAppLink?.(anchor.href)) return true;
        window.open(anchor.href, "_blank", "noopener,noreferrer");
        return true;
      },
      focus: (focusedView) => {
        if (isPersistentEdit() && isCrossDocumentPointerIntent(propsRef.current.draftId, focusedView.dom.ownerDocument)) {
          clearPointerDownEditIntent(focusedView.dom.ownerDocument);
          focusedView.dom.blur();
          return true;
        }
        session.hadFocusSinceMount = true;
        attachActiveWindowListeners();
        ensureKeepaliveTimer();
        b.setEditorFocused(true);
        b.setEditorView((prev) => (prev === focusedView ? prev : focusedView));
        focusedView.dom.dataset.liveBlockFocused = "true";
        propsRef.current.onFocusChange?.(true);
        if (isPersistentEdit() || propsRef.current.crdtSession?.appendAtTail) {
          if (!session.crdtSession) acquireCrdtSession();
          if (!session.pointerDownActive) {
            queueMicrotask(() => { if (!session.dismissed && !view.isDestroyed && view.hasFocus()) session.ensureCrdtSession(); });
          }
          if (propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
            session.reportedEditingCursor = true;
            b.reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
          }
        }
        b.syncSelectionBarRef.current(focusedView);
        const cmds = commandStateOf(focusedView.state);
        if (cmds.inline.length > 0 || cmds.fences.length > 0 || cmds.hasDeletedCommand) focusedView.setProps({});
        return false;
      },
      mouseup: (mouseView, event) => {
        if (!isTargetOwnedByEditorDom(mouseView.dom, event.target)) return false;
        const wasPointerDown = session.pointerDownActive;
        const cellClick = session.pendingUnfocusedCellClick;
        session.pointerDownActive = false;
        session.pendingUnfocusedCellClick = null;
        if (isPersistentEdit() && cellClick && !session.dismissed && !mouseView.isDestroyed) {
          const domSel = mouseView.dom.ownerDocument.getSelection();
          if ((!domSel || domSel.isCollapsed) && mouseView.dom.contains(cellClick.cell)) {
            mouseView.dispatch(mouseView.state.tr.setSelection(resolveInitialSelection(mouseView, {
              kind: "coords",
              left: cellClick.left,
              top: cellClick.top,
            })).setMeta("liveBlockSync", true));
          }
        }
        if (isPersistentEdit() && (wasPointerDown || cellClick)) {
          queueMicrotask(() => { if (!session.dismissed && !mouseView.isDestroyed && mouseView.hasFocus()) session.ensureCrdtSession(); });
        }
        syncSelectionBarOnUp(mouseView);
        return false;
      },
      pointerup: (pointerView, event) => {
        if (isTargetOwnedByEditorDom(pointerView.dom, event.target)) syncSelectionBarOnUp(pointerView);
        return false;
      },
      keyup: (keyView, event) => {
        if (isTargetOwnedByEditorDom(keyView.dom, event.target)) b.syncSelectionBarRef.current(keyView);
        return false;
      },
      blur: (blurView, event) => {
        if (host.closest?.(`[${TIMELINE_HOST_REPARENTING_ATTR}="true"]`)) return false;
        session.cancelConfirmation();
        const nextFocus = (event as FocusEvent).relatedTarget;
        if (isInsideEditorSurface(nextFocus instanceof Node ? nextFocus : null) || keepOpenOnBlur(nextFocus instanceof Node)) return false;
        if (propsRef.current.completion?.enabled) b.completionRef.current.setCursor(-1);
        if (b.armedDeleteRef.current) b.setArmedDeleteState(null);
        b.setMentionQuery(null);
        b.setSelectionBar(null);
        b.setTableToolbarPos(null);
        delete blurView.dom.dataset.liveBlockFocused;
        b.setEditorFocused(false);
        imeGuard.releaseInputProtection(blurView);
        propsRef.current.onFocusChange?.(false);
        session.pendingBlurCommit = true;
        if (!session.pointerDownOutside) scheduleBlurCommit();
        return false;
      },
    },
    dispatchTransaction(this: EditorView, transaction: Transaction) {
      if (imeGuard.deferTransaction(transaction, this, [yCursorPluginKey, referencesKey, programsKey, remoteChangesKey, flowInlineEmbedsKey, externalWorkingCursorsKey, liveBlockCollaborativeOverlayKey, taskPlanLiveKey])) {
        return;
      }
      const applied = applyDocumentTransaction(this, transaction);
      if (!applied) return;
      if ((applied.docChanged || applied.selectionSet) && b.armedDeleteRef.current) b.setArmedDeleteState(null);
      if (applied.docChanged || applied.selectionSet || applied.storedMarksSet) {
        b.localCursorSyncRef.current?.();
        b.syncSelectionBarRef.current(this);
      }
      const { before, next: nextState } = applied;
      if (applied.docChanged) {
        for (const accepted of applied.transactions) if (accepted.docChanged) session.tcbDomEnvelope?.markTransactionApplied(accepted);
        b.notifyCommentDocChangedRef.current(this);
        const ySyncMeta = transaction.getMeta(ySyncPluginKey) as {
          isChangeOrigin?: boolean;
          isUndoRedoOperation?: boolean
        } | undefined;
        const isRemoteYjsChange = Boolean(ySyncMeta?.isChangeOrigin && !ySyncMeta?.isUndoRedoOperation);
        const nextMd = editableMarkdownOf(nextState.doc);
        const nextInlineImageIds = updateInlineImageIds(nextState.doc);
        if (!transaction.getMeta("liveBlockSync")) {
          for (const [pendingId, pendingItem] of activePendingUploads) {
            if ((pendingItem.kind === "image" || pendingItem.kind === "video") && !nextInlineImageIds.has(pendingId)) b.cancelPendingUpload(pendingId);
          }
        }
        const currentAttached = b.attachedFilesRef.current;
        const removedImageIds = new Set<string>();
        for (const item of currentAttached) {
          const kind = detectLiveMediaKind(item);
          if ((kind === "image" || kind === "video") && !nextInlineImageIds.has(item.id)) removedImageIds.add(item.id);
        }
        const restoredImages: ChannelAttachment[] = [];
        for (const id of nextInlineImageIds) {
          const cached = b.knownUploadedImagesRef.current.get(id);
          if (cached && !currentAttached.some((item) => item.id === id) && ![...activeCommittedAttachmentsByPlace.values()].some((item) => item.id === id)) {
            restoredImages.push(cached);
          }
        }
        if (removedImageIds.size > 0 || restoredImages.length > 0) {
          const nextAttached = [...currentAttached.filter((item) => !removedImageIds.has(item.id)), ...restoredImages].sort(bySelection);
          b.attachedFilesRef.current = nextAttached;
          b.setAttachedFiles(nextAttached);
        }
        b.setIsEmptyDoc(!nextMd.trim());
        if (isRemoteYjsChange || transaction.getMeta("liveBlockAttachmentRewrite") || transaction.getMeta("liveBlockCrdtReconcile")) {
          if (isRemoteYjsChange && !session.hasUserDocChange) landBaseline(nextMd, this);
          b.updatePicks(updateComposerInvocationDraft(b.picksRef.current, nextMd));
          b.setDraftText(nextMd);
          if (canPublishDraft()) propsRef.current.onBodyChange?.(nextMd, b.attachedFilesRef.current);
          updateMentionMenu(this);
          return;
        }
        if (transaction.getMeta("liveBlockIdleRefresh")) return;
        session.hasUserDocChange = true;
        session.lastUserInputAt = Date.now();
        if (session.deferComposingDraft(this, composingMentions.getState(nextState) ? before : undefined)) return;
        if (!transaction.getMeta("liveBlockExternal") && !transaction.getMeta("liveBlockSync")) propsRef.current.onUserInputEngaged?.();
        if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach();
        if (!session.crdtAttached && !transaction.getMeta("liveBlockUndo")) {
          history.record({ doc: before.doc, from: before.selection.from, to: before.selection.to });
        }
        if (!transaction.getMeta("liveBlockExternal")) {
          b.updatePicks(updateComposerInvocationDraft(b.picksRef.current, nextMd));
          b.setDraftText(nextMd);
        }
        if (canPublishDraft()) propsRef.current.onBodyChange?.(nextMd, b.attachedFilesRef.current);
        updateMentionMenu(this);
        if (!isImeBusy(this)) {
          emitDraft(true, false, this);
          session.reportConfirmedDraft(this);
          if (transaction.getMeta("liveBlockTaskToggle") && !this.hasFocus()) commitIfDirty("pause", false);
          else scheduleAutoCommit();
        }
      } else if (applied.selectionSet && !transaction.getMeta("liveBlockInit") && !transaction.getMeta("liveBlockSync")) {
        updateMentionMenu(this);
        if (!isImeBusy(this) && (!isPersistentEdit() || this.hasFocus() || session.hasUserDocChange)) {
          emitDraft(true, false, this, true);
        }
      }
    },
  });

  session.attachView(view, scheduleCrdtAttach, updateMentionMenu);
  if (mountedEditorDom) host.appendChild(mountedEditorDom);
  b.viewRef.current = view;
  b.syncedProgramsRef.current = propsRef.current.programs;
  b.syncedReferenceTargetsRef.current = b.referenceTargetsRef.current;
  b.syncedInlineEmbedsRef.current = propsRef.current.inlineEmbeds;
  b.syncedCollabCursorRef.current = propsRef.current.collaborativeCursor;
  b.syncedCollabSelectionsRef.current = propsRef.current.collaborativeSelections;
  b.syncedExternalCursorsRef.current = propsRef.current.externalCursors;
  b.syncedExternalBodyRef.current = propsRef.current.initialBody;
  if (!isPersistentEdit() || propsRef.current.autoFocus !== false || Boolean(propsRef.current.commentAnchors?.length) || Boolean(propsRef.current.focusRequest)) {
    b.setEditorView(view);
  }
  const unregisterLiveView = registerLiveBlockEditorView(view.dom, view);

  (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = createMarkdownBlockComposerField({
    view,
    onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
    onFocusEndWithoutCompletion: () => {
      if (propsRef.current.completion?.enabled) {
        b.completionRef.current.dismissCompletion();
        b.completionRef.current.setCursor(-1);
      }
      b.setMentionQuery(null);
    },
  });
  b.completionFieldRef.current = createTextblockCompletionField({
    view,
    isDisabled: () => false,
    onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
  });

  b.applyExternalDraftRef.current = (nextBlockText, nextCursor, baseBlockText) => {
    if (view.isDestroyed) return null;
    const snap = activeTextblockSnapshot(view.state);
    if (!snap) return null;
    const planned = planTextblockCompletionEdit({ snap, nextBlockText, nextCursor, baseBlockText });
    if (planned.kind !== "apply") {
      return { blockText: snap.text, fullMarkdown: editableMarkdownOf(view.state.doc), allowSlash: snap.isFirstTopLevelBlock };
    }
    const tr = sealKernelTransaction(view.state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo)).setMeta("liveBlockExternal", true);
    if (planned.targetCaretPos !== null) {
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(planned.targetCaretPos, tr.doc.content.size)))));
    }
    view.dispatch(tr);
    view.focus();
    const updatedSnap = activeTextblockSnapshot(view.state);
    b.activeCompletionBlockRef.current = updatedSnap;
    return {
      blockText: updatedSnap?.text ?? nextBlockText,
      fullMarkdown: editableMarkdownOf(view.state.doc),
      allowSlash: updatedSnap?.isFirstTopLevelBlock ?? snap.isFirstTopLevelBlock,
    };
  };

  b.applyMentionRef.current = (candidate: InlineMentionCandidate) => {
    if (!b.mentionQueryRef.current || view.isDestroyed) return;
    const result = dispatchPinnedCompletionFromLiveAnchor(view, `@${candidate.token} `);
    b.setMentionQuery(null);
    view.focus();
    if (result.allowed) scheduleAutoCommit();
  };

  restoreTableScrollOffsets(view.dom, propsRef.current.initialTableScrollOffsets);
  session.tcbDomEnvelope = attachViewTcbDomInputEnvelope(view, {
    applyHistoryIntent: (dir) => { runHistoryStep(dir); },
    onNativeImeCommit: () => {
      if (!view.isDestroyed && !view.composing && !imeGuard.isComposing()) {
        if (propsRef.current.onConfirmedDraftChange) imeGuard.settleNow(view);
        session.crdtSession?.flushPendingIfReady();
      }
    },
    onImeEffect: (effect) => {
      if (effect.kind === "emit_authored_insert" && !view.isDestroyed) scheduleAutoCommit();
    },
  });
  if (propsRef.current.programs?.length) {
    view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
  }
  if (!staticInitialSelection) {
    view.dispatch(view.state.tr.setSelection(resolveInitialSelection(view, propsRef.current.initialCaret)).setMeta("liveBlockInit", true));
  }

  let focusRaf = 0;
  const focused = view.dom.ownerDocument.activeElement;
  const editingElsewhere = propsRef.current.mode === "insert" && focused instanceof HTMLElement && focused !== view.dom
    && (focused.isContentEditable || focused.matches("input, textarea, select"));
  if (propsRef.current.autoFocus !== false && !editingElsewhere) {
    focusEditorView();
    recommitFocusedSelection(view.dom);
    const caret = propsRef.current.initialCaret;
    if (caret?.kind === "offset" && typeof caret.anchorViewportTop === "number") {
      const scrollHost = view.dom.closest<HTMLElement>(".app-message-timeline, [data-virtuoso-scroller]");
      if (scrollHost) {
        try {
          const delta = view.coordsAtPos(view.state.selection.from).top - caret.anchorViewportTop;
          if (Math.abs(delta) >= 0.5 && Math.abs(delta) < 2000) scrollHost.scrollTop = Math.max(0, scrollHost.scrollTop + delta);
        } catch { /* detached/mocked DOM */ }
      }
    }
    focusRaf = window.requestAnimationFrame(() => {
      focusRaf = 0;
      if (session.dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement || (propsRef.current.mode === "insert" && active instanceof HTMLButtonElement)) {
        focusEditorView();
        recommitFocusedSelection(view.dom);
      }
    });
  }
  if (propsRef.current.completion?.enabled) {
    if (propsRef.current.mode === "insert") syncCompletionBlock(view);
    else {
      b.activeCompletionBlockRef.current = null;
      b.completionRef.current.setCursor(-1);
    }
  }
  if (propsRef.current.initialFiles?.length) uploadFiles(propsRef.current.initialFiles);
  if (session.hasUserDocChange) scheduleAutoCommit();

  const bindCrdtEvents = () => {
    if (!session.crdtSession || session.crdtUnsubscribe) return;
    view.dom.dataset.liveBlockCrdt = session.crdtAttached ? "active" : session.crdtSession.fallback ? "fallback" : "connecting";
    session.crdtUnsubscribe = session.crdtSession.on((event) => {
      if (session.dismissed || view.isDestroyed) return;
      switch (event.type) {
        case "synced": {
          const syncedAction = resolveLiveBlockCrdtSyncedAction({
            crdtAttached: session.crdtAttached,
            hasUserDocChange: session.hasUserDocChange,
          });
          if (syncedAction === "attach") scheduleCrdtAttach();
          else if (!session.resumeConfirmation(view.state.doc) && syncedAction === "recommit") {
            session.hasUserDocChange = true;
            scheduleAutoCommit();
          }
          return;
        }
        case "fallback": {
          session.cancelConfirmation();
          const wasAttached = session.crdtAttached;
          session.crdtFallback = true;
          session.pendingCrdtAttach = false;
          if (wasAttached && !view.isDestroyed) {
            const preservedDoc = view.state.doc;
            const { from, to } = view.state.selection;
            session.crdtAttached = false;
            swapViewState(
              preservedDoc,
              buildBasePlugins(),
              TextSelection.create(preservedDoc, Math.max(0, Math.min(from, preservedDoc.content.size)), Math.max(0, Math.min(to, preservedDoc.content.size))),
            );
          }
          if (session.hasUserDocChange) scheduleAutoCommit();
          view.dom.dataset.liveBlockCrdt = "fallback";
          if (event.reason === "lineage_reset" || event.reason === "crdt_epoch_reset") {
            const stale = session.crdtSession;
            session.crdtUnsubscribe?.();
            session.crdtUnsubscribe = null;
            session.crdtSession = null;
            stale?.destroy();
            if (crdtPoolRef && crdtChannelId && crdtBlockId !== null) crdtPoolRef.evict(crdtChannelId, crdtBlockId);
            if (wasAttached && (view.hasFocus() || session.hasUserDocChange) && (propsRef.current.mode !== "insert" || session.boundBlockId !== null)) {
              b.setCommitError(null);
              session.crdtFallback = false;
              queueMicrotask(() => session.ensureCrdtSession());
            }
          }
          return;
        }
        case "committed": {
          const currentMd = currentMarkdown();
          const prevConfirmedBody = session.lastConfirmedServerBody;
          const isStaleCommitNotice =
            (session.hasLocalHttpCommit && !session.hasReceivedPostCommitSync && event.body.trim() !== prevConfirmedBody.trim())
            || (!session.hasUserDocChange && event.body.trim() !== currentMd.trim() && session.baselineMarkdown.trim() === currentMd.trim());
          if (!isStaleCommitNotice) {
            session.lastConfirmedServerBody = event.body;
            if (!session.hasUserDocChange) {
              const alreadyLandedAll = pendingBlockCommands(session.baselineMarkdown, currentMd).length === 0;
              if (!(alreadyLandedAll && pendingBlockCommands(event.body, currentMd).length > 0)) landBaseline(event.body);
            }
          }
          if (!session.crdtAttached && session.pendingCrdtAttach) {
            if (!session.hasLocalHttpCommit || event.body.trim() === prevConfirmedBody.trim()) session.hasReceivedPostCommitSync = true;
            scheduleCrdtAttach();
          }
          propsRef.current.crdtSession?.onCommitted?.(event.body, event.entityVersion);
          return;
        }
        case "external_sync": {
          if (session.crdtAttached) {
            if (!session.hasUserDocChange) {
              const syncedNow = currentMarkdown();
              landBaseline(syncedNow);
              session.lastConfirmedServerBody = syncedNow;
            }
          } else {
            const syncedFragmentMd = session.crdtSession && session.crdtSession.fragment.length > 0
              ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema))
              : "";
            if (!session.hasLocalHttpCommit || syncedFragmentMd.trim() === session.lastConfirmedServerBody.trim()) session.hasReceivedPostCommitSync = true;
            if (session.pendingCrdtAttach) scheduleCrdtAttach();
          }
          propsRef.current.crdtSession?.onExternalSync?.({
            entityVersion: event.entityVersion,
            authorLabel: event.authorLabel,
            hadConflict: event.hadConflict,
          });
          return;
        }
        case "closed": {
          session.cancelConfirmation();
          const accessError = documentAccessError(event.reason);
          if (accessError) {
            session.dismissed = true;
            clearTimers();
            writeLoop.stop();
            view.setProps({ editable: () => false });
            view.dom.dataset.liveBlockCrdt = "read-only";
            b.setCommitError(plainLiveBlockCommitError(accessError.message));
            return;
          }
          if (isPersistentEdit()) {
            session.detachCrdtIfIdle();
            return;
          }
          session.dismissed = true;
          clearTimers();
          emitDraft(false, true);
          propsRef.current.onCancel();
          return;
        }
        case "flush_confirmed": {
          if (event.opId === session.inlineFlushId) {
            if (session.inFlightFlushMd !== null) {
              landBaseline(session.inFlightFlushMd);
              session.inFlightFlushMd = null;
            }
            b.retryCommitRef.current = null;
            b.setCommitError((current) => (current?.flushId === event.opId ? null : current));
          }
          if (session.hasUserDocChange) scheduleAutoCommit();
          return;
        }
        case "error": {
          if (event.opId && event.opId !== session.inlineFlushId) return;
          session.inFlightFlushMd = null;
          if (!session.crdtAttached) {
            session.crdtFallback = true;
            view.dom.dataset.liveBlockCrdt = "fallback";
            if (session.hasUserDocChange) scheduleAutoCommit();
          } else {
            session.hasUserDocChange = true;
            b.retryCommitRef.current = () => {
              if (session.dismissed || view.isDestroyed) return;
              session.hasUserDocChange = true;
              void commitIfDirty("pause", false);
            };
            const baseErr = plainLiveBlockCommitError(event.message);
            b.setCommitError(baseErr ? {
              ...baseErr,
              retryable: true,
              ...(event.opId ? { flushId: event.opId } : {}),
            } : null);
          }
          return;
        }
        default:
          return;
      }
    });
    if (!session.crdtAttached && !session.crdtFallback && session.crdtSession.synced) scheduleCrdtAttach();
  };

  session.ensureCrdtSession = () => {
    if (session.dismissed || view.isDestroyed) return;
    if (!session.crdtSession) acquireCrdtSession();
    if (session.crdtSession?.fallback) session.crdtFallback = true;
    bindCrdtEvents();
  };

  session.detachCrdtIfIdle = () => {
    if (!isPersistentEdit() || view.isDestroyed || !session.crdtSession || view.hasFocus() || session.hasUserDocChange || writeLoop.isInFlight()) return;
    if (session.crdtAttachTimer !== null) {
      window.clearTimeout(session.crdtAttachTimer);
      session.crdtAttachTimer = null;
    }
    if (session.crdtSyncWaitTimer !== null) {
      window.clearTimeout(session.crdtSyncWaitTimer);
      session.crdtSyncWaitTimer = null;
    }
    session.crdtUnsubscribe?.();
    session.crdtUnsubscribe = null;
    if (session.crdtAttached) {
      session.crdtAttached = false;
      swapViewState(view.state.doc, buildBasePlugins());
    }
    session.pendingCrdtAttach = false;
    session.crdtFallback = false;
    delete view.dom.dataset.liveBlockCrdt;
    session.releaseCrdtHandle(crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken, false);
  };

  const composerFocus = propsRef.current.focusComposerRef;
  if (composerFocus) {
    composerFocus.current = () => { if (!view.hasFocus() && !isImeBusy()) b.focusEditorAtRef.current({ kind: "end" }); };
  }
  b.focusEditorAtRef.current = (caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => {
    if (session.dismissed || view.isDestroyed) return;
    if (bodyOverride !== undefined && !session.crdtAttached) {
      const nextDoc = buildInitialDoc(bodyOverride);
      const nextMd = editableMarkdownOf(nextDoc);
      const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
      if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true)));
      const resolvedBase = baselineBody !== undefined ? editableMarkdownOf(buildInitialDoc(baselineBody)) : nextMd;
      landBaseline(resolvedBase);
      session.lastConfirmedServerBody = resolvedBase;
      session.preHttpCommitServerBody = resolvedBase;
      session.hasUserDocChange = nextMd.trim() !== resolvedBase.trim();
      b.setDraftText(nextMd);
      b.setIsEmptyDoc(!nextMd.trim());
    }
    view.dispatch(view.state.tr.setSelection(resolveInitialSelection(view, caret)).setMeta("liveBlockInit", true));
    view.dom.focus({ preventScroll: true });
    view.focus();
    recommitFocusedSelection(view.dom);
    session.ensureCrdtSession();
  };

  b.syncExternalBodyRef.current = (nextBody: string): boolean => {
    if (!isPersistentEdit() || session.dismissed || view.isDestroyed || view.hasFocus() || session.hasUserDocChange || session.crdtAttached || writeLoop.isInFlight()) return false;
    const nextDoc = buildInitialDoc(nextBody, b.docCacheRef.current);
    const nextMd = editableMarkdownOf(nextDoc);
    if (nextMd === editableMarkdownOf(view.state.doc) && nextDoc.eq(view.state.doc)) return true;
    const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
    if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockIdleRefresh", true).setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true)));
    landBaseline(nextMd);
    session.lastConfirmedServerBody = nextMd;
    session.preHttpCommitServerBody = nextMd;
    b.setDraftText(nextMd);
    b.setIsEmptyDoc(!nextMd.trim());
    return true;
  };

  if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
    if (!propsRef.current.suppressChannelPresence && (!isPersistentEdit() || propsRef.current.autoFocus !== false)) {
      session.reportedEditingCursor = true;
      b.reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
    }
    if (session.crdtSession) bindCrdtEvents();
  }
  const unsubscribeAttachmentPicker = subscribeNativeAttachmentPanel(() => {
    if (session.dismissed || view.isDestroyed) return;
    if (isAttachmentPickerActive()) {
      writeLoop.cancelAutoCommit();
      session.pendingBlurCommit = false;
      if (session.blurCommitTimer !== null) {
        window.clearTimeout(session.blurCommitTimer);
        session.blurCommitTimer = null;
      }
      return;
    }
    if (b.uploadingCountRef.current === 0 && session.hasUserDocChange) scheduleAutoCommit();
  });
  if (
    !propsRef.current.suppressChannelPresence
    && (isPersistentEdit()
      ? (propsRef.current.autoFocus !== false || session.hasUserDocChange)
      : (propsRef.current.mode === "edit" || session.hasUserDocChange || currentMarkdown().trim().length > 0))
  ) {
    emitDraft(true, true);
    ensureKeepaliveTimer();
  }

  return {
    unsubscribeAttachmentPicker,
    activePendingUploads,
    activeCommittedAttachmentsByPlace,
    uploadHandle,
    liveUploadHandle,
    unregisterLiveView,
    readViewResources: () => ({ focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken }),
  };
}
