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
import { attachTcbDomInputEnvelope, clearTokenAnchor, createTcbInputGuardPlugin, createTcbTokenPinPlugin, dispatchPinnedCompletionFromLiveAnchor, flatTextOffsetOfProseMirrorPos, pinTokenAnchor, proseMirrorPosOfFlatTextOffset, sealKernelTransaction, sealKeymapCommands } from "./tcb-editor-input-bridge";
import { buildProgramsMap, programChips, programsKey } from "@/components/pages/page-program-chips";
import { activeTextblockSnapshot, createMarkdownBlockComposerField, createTextblockCompletionField, planTextblockCompletionEdit } from "@/components/document/document-textblock-completion";
import { buildSharedFormattingBindings, buildSharedMarkdownPlugins, buildSharedYjsCursorPlugins, createSharedDocumentNodeViews, documentRemoteChanges, remoteChangesKey, taskPlanLiveKey, taskPlanLivePlugin } from "@/components/document/document-editor-plugins";
import { isFullBlockSelected } from "@/components/document/document-flow-continuity";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { recommitFocusedSelection } from "@/lib/recommit-focused-selection";
import { describeError } from "@/lib/user-facing-error";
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
import { decideCrdtAttach, detectActiveMentionQuery, editableMarkdownOf, isLiveBlockCodeSelection, LIVE_BLOCK_CRDT_ATTACH_QUIET_MS, LIVE_BLOCK_CRDT_SYNC_WAIT_MS, markdownCursorOffsetsOf, minimalDocDiffTransaction, proseMirrorPosOfMarkdownOffset, reconcileCrdtAttachBody, remapMarkdownOffsetAcrossDiff, shouldKeepLiveBlockOpenOnBlur, textblockMayActivateCompletion } from "./live-block-editor-helpers";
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
import { plainLiveBlockCommitError, type LiveBlockBindings, type PendingLiveUpload, type LiveBlockUploadHandle, type LiveBlockCaretTarget } from "./live-block-editor";
import { buildLiveBlockMediaInsertTransaction } from "./live-block-media-insert";
import { resolveLiveBlockCrdtSyncedAction } from "./live-block-write-pipeline";
import type { LiveBlockSession } from "./live-block-session";

// Markdown soft breaks are literal LF characters in Flow text nodes. The default
// DOM-change parser turns them into spaces on the next keystroke, so the input
// guard correctly rejects the resulting unrelated edit. Leave clipboard parseSlice alone.
class LiveBlockDOMParser extends ProseMirrorDOMParser {
  override parse(dom: Node, options: ParseOptions = {}) {
    return super.parse(dom, options.preserveWhitespace === true
      ? { ...options, preserveWhitespace: "full" }
      : options);
  }
}

const liveBlockDOMParser = new LiveBlockDOMParser(pageSchema, ProseMirrorDOMParser.fromSchema(pageSchema).rules);

import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./document-prose-typography";
export { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS };

// ProseMirror plugins, DOM integration and input handling for one mounted view.
export function mountLiveBlockView(bindings: LiveBlockBindings, session: LiveBlockSession) {
  const {
    pendingUploadsRef, committedAttachmentsByPlaceRef, setInlineImageIds, removeInlineImageBySrcRef,
    propsRef, setCommitError, retryCommitRef, uploadingCountRef, setPendingUploads, refreshImageViews,
    knownUploadedImagesRef, attachedFilesRef, setAttachedFiles, uploadFilesRef,
    handleAttachButtonClickRef, activeCompletionBlockRef, completionRef, updateCompletionDraft,
    completionFieldRef, anyCompletionPopoverOpenRef, syncCaretRectRef, setMentionQuery,
    setMentionIndex, armedDeleteRef, invocationSpanActionsRef, mentionOpenRef, filteredMentionsRef,
    mentionIndexRef, applyMentionRef, setArmedDeleteState, decorationInputsRef, viewRef,
    invocationScopeRef, localLandedAtRef, invocationPortals, mentionFacePortals, commandActionsRef, wrapRef,
    referenceTargetsRef, collabCursorRegistry, setIsEmptyDoc, setDraftText, authUserRef,
    setLandedDraft, imageResolverRef, imageViewsRef, attachmentPortals, commentDecorationsRef,
    setEditorFocused, setEditorView, bumpEditorStateVersion, reportHumanCursorRef, syncSelectionBarRef, setSelectionBar,
    setTableToolbarPos, localCursorSyncRef, notifyCommentDocChangedRef, cancelPendingUpload,
    updatePicks, picksRef, syncedProgramsRef, syncedReferenceTargetsRef, syncedInlineEmbedsRef,
    syncedCollabCursorRef, syncedCollabSelectionsRef, syncedExternalCursorsRef, syncedExternalBodyRef,
    applyExternalDraftRef, mentionQueryRef, focusEditorAtRef,
    syncExternalBodyRef, docCacheRef,
  } = bindings;
  const {
    history, initialDoc, initialOpenBody, host, imeGuard,
    scheduleAutoCommit, isImeBusy, writeLoop, commitIfDirty, currentMarkdown, insertStagedAppendAtEnd,
    clearTimers, emitDraft, isPersistentEdit, settlePersistentIdle, releaseBoundOwnership,
    landedMarkdown, dropPendingCommands, cancelAndRevertIfBuffered, escapeEditing,
    landBaseline, canPublishDraft, ensureStagedAppendAnchor,
    attachActiveWindowListeners, ensureKeepaliveTimer, isInsideEditorSurface, scheduleBlurCommit,
  } = session;
  const activePendingUploads = pendingUploadsRef.current;
  const activeCommittedAttachmentsByPlace = committedAttachmentsByPlaceRef.current;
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
    const uploads = knownUploadedImagesRef.current;
    const nextIds = inlineImageAttachmentIdsOfDoc(doc, uploads.size ? [...uploads.values()] : undefined);
    setInlineImageIds((prev) => (sameStringSet(prev, nextIds) ? prev : nextIds));
    return nextIds;
  };
  const removeInlineImageBySrc = (src: string, at?: number) => {
    const found = findImagePosBySrc(src, at);
    if (!found || view.isDestroyed) return;
    const tr = view.state.tr.delete(found.pos, found.pos + found.node.nodeSize);
    // Only upload cleanup is a sync. A click removes the exact node the
    // user chose and goes through normal upload and draft reconciliation.
    if (at === undefined) tr.setMeta("liveBlockSync", true);
    view.dispatch(sealKernelTransaction(tr));
    updateInlineImageIds(view.state.doc);
  };
  removeInlineImageBySrcRef.current = removeInlineImageBySrc;

  /**
   * Places media as its own top-level paragraph at the caret/selection (or
   * explicit drop position `at`), splitting non-empty paragraphs/lists/quotes
   * in place instead of jumping to the end of the surrounding block.
   */
  const insertInlineMediaAtCaret = (items: ReadonlyArray<{ src: string; alt: string }>, at: number | null = null) => {
    if (view.isDestroyed || items.length === 0) return;
    const tr = buildLiveBlockMediaInsertTransaction(view.state, items, at);
    if (!tr) return;
    view.dispatch(sealKernelTransaction(tr.scrollIntoView()));
    updateInlineImageIds(view.state.doc);
  };
  const insertInlineImageAtCaret = (src: string, alt: string) => {
    insertInlineMediaAtCaret([{ src, alt }]);
  };

  // Attachment numbers follow picker order across overlapping uploads. Files
  // already in the draft keep their positions before this view's selections.
  const selectionOrder = new WeakMap<ChannelAttachment, number>();
  let nextSelection = 0;
  const bySelection = (a: ChannelAttachment, b: ChannelAttachment) =>
    (selectionOrder.get(a) ?? -1) - (selectionOrder.get(b) ?? -1);
  let onUploadsDrained: () => void = () => {};
  const uploadFiles = (files: readonly File[], at: number | null = null) => {
    const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
    if (!uploader || files.length === 0) return;
    setCommitError(null);
    const entries: Array<{ file: File; pending: PendingLiveUpload }> = files.map((file) => {
      const kind = detectLiveMediaKind(file);
      const previewUrl = kind === "video" || kind === "image" ? URL.createObjectURL(file) : null;
      const pending: PendingLiveUpload = {
        id: crypto.randomUUID(),
        name: file.name || (kind === "video" ? "video" : kind === "image" ? "image" : "attachment"),
        kind,
        previewUrl,
        status: "preparing",
        progress: 0,
        controller: new AbortController(),
        request: null,
      };
      pendingUploadsRef.current.set(pending.id, pending);
      return { file, pending };
    });
    uploadingCountRef.current = pendingUploadsRef.current.size;
    setPendingUploads((prev) => [...prev, ...entries.map((item) => item.pending)]);

    const mediaPlaceholders = entries
      .filter(({ pending }) => pending.kind === "image" || pending.kind === "video")
      .map(({ pending }) => ({ src: `attachment:${pending.id}`, alt: pending.name }));
    if (mediaPlaceholders.length > 0 && !view.isDestroyed) {
      insertInlineMediaAtCaret(mediaPlaceholders, at);
    }

    for (const { file, pending } of entries) {
      const order = nextSelection++;
      const updatePending = (patch: Partial<Pick<PendingLiveUpload, "status" | "progress" | "width" | "height">>) => {
        const live = pendingUploadsRef.current.get(pending.id);
        if (!live || live.controller.signal.aborted || session.dismissed) return;
        const next: PendingLiveUpload = { ...live, ...patch };
        pendingUploadsRef.current.set(pending.id, next);
        // Media tiles render inside ProseMirror NodeViews rather than React file chips;
        // updating them directly avoids re-rendering the entire editor on every 1% tick.
        if (next.kind === "file") {
          setPendingUploads((prev) => prev.map((item) => (item.id === pending.id ? next : item)));
        } else {
          refreshImageViews();
        }
      };
      const finishPending = (keepPreviewUrl = false) => {
        const existing = pendingUploadsRef.current.get(pending.id);
        if (!existing) return false;
        pendingUploadsRef.current.delete(pending.id);
        uploadingCountRef.current = pendingUploadsRef.current.size;
        if (existing.previewUrl && liveMediaCanRevokeLocalUrl(keepPreviewUrl, false)) {
          URL.revokeObjectURL(existing.previewUrl);
        }
        setPendingUploads((prev) => prev.filter((item) => item.id !== pending.id));
        if (uploadingCountRef.current === 0 && !keepPreviewUrl) {
          onUploadsDrained();
        }
        return true;
      };

      void uploader(file, {
        signal: pending.controller.signal,
        onProgress: ({ status, progress }) => updatePending({ status, progress }),
        onRequest: (request) => {
          const live = pendingUploadsRef.current.get(pending.id);
          if (!live || live.controller.signal.aborted || session.dismissed) return false;
          live.request = request;
        },
      }).then((uploaded) => {
        const pendingLive = pendingUploadsRef.current.get(pending.id);
        const reusePreviewUrl = Boolean(
          uploaded
          && pendingLive?.previewUrl
          && (pending.kind === "image" || pending.kind === "video")
          && !pending.controller.signal.aborted
          && !session.dismissed,
        );
        const shouldRemoveInline = !pendingLive || !uploaded || pending.controller.signal.aborted || session.dismissed;
        if (shouldRemoveInline) {
          removeInlineImageBySrc(`attachment:${pending.id}`);
        }
        const wasActive = finishPending(reusePreviewUrl);
        if (!wasActive || pending.controller.signal.aborted || session.dismissed) {
          if (uploaded?.url) URL.revokeObjectURL(uploaded.url);
          return;
        }
        if (!uploaded) {
          setCommitError(plainLiveBlockCommitError(`Couldn't upload ${file.name || "file"}.`));
          return;
        }
        // Preserve the live preview blob URL so <img>/<video> elements stay mounted
        // on the exact same URL string with zero reload or flicker.
        let mergedUploaded: ChannelAttachment = uploaded;
        if (reusePreviewUrl && pendingLive?.previewUrl) {
          if (uploaded.url && uploaded.url !== pendingLive.previewUrl && uploaded.url.startsWith("blob:")) {
            URL.revokeObjectURL(uploaded.url);
          }
          mergedUploaded = {
            ...uploaded,
            url: pendingLive.previewUrl,
            ...(uploaded.width === undefined && pendingLive.width !== undefined ? { width: pendingLive.width } : {}),
            ...(uploaded.height === undefined && pendingLive.height !== undefined ? { height: pendingLive.height } : {}),
          };
        }
        const uploadedKind = detectLiveMediaKind(mergedUploaded);
        const ref = propsRef.current.crdtSession && documentFileReference(mergedUploaded);
        if (uploadedKind === "image" || uploadedKind === "video") {
          knownUploadedImagesRef.current.set(mergedUploaded.id, mergedUploaded);
        }
        selectionOrder.set(mergedUploaded, order);
        const nextAttached = [...attachedFilesRef.current, mergedUploaded].sort(bySelection);
        attachedFilesRef.current = nextAttached;
        setAttachedFiles(nextAttached);
        if ((uploadedKind === "image" || uploadedKind === "video") && !view.isDestroyed) {
          const pendingSrc = `attachment:${pending.id}`;
          const found = findImagePosBySrc(pendingSrc);
          if (found) {
            const tr = view.state.tr.setNodeMarkup(found.pos, undefined, {
              ...found.node.attrs,
              src: ref || `attachment:${mergedUploaded.id}`,
              alt: mergedUploaded.name || found.node.attrs.alt || (uploadedKind === "video" ? "video" : "image"),
            });
            tr.setMeta("liveBlockSync", true);
            view.dispatch(sealKernelTransaction(tr));
            updateInlineImageIds(view.state.doc);
          } else {
            insertInlineImageAtCaret(
              ref || `attachment:${mergedUploaded.id}`,
              mergedUploaded.name || (uploadedKind === "video" ? "video" : "image"),
            );
          }
        } else if (ref && !view.isDestroyed) {
          const link = pageSchema.marks.link.create({ href: ref });
          const label = pageSchema.text(mergedUploaded.name || "Download", [link]);
          const tr = view.state.tr.replaceSelectionWith(pageSchema.nodes.paragraph.create(null, label), false);
          view.dispatch(sealKernelTransaction(tr.scrollIntoView()));
        }
        session.hasUserDocChange = true;
        scheduleAutoCommit();
      }, (error: unknown) => {
        // Tear down `<video>` before revoking the blob URL so hardware decoders release cleanly.
        removeInlineImageBySrc(`attachment:${pending.id}`);
        const wasActive = finishPending(false);
        if (!wasActive || pending.controller.signal.aborted || session.dismissed) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        const described = describeError(error, "Couldn't upload the file");
        setCommitError(described ? {
          text: described.message,
          retryable: described.retryable,
          requiresSignIn: Boolean(described.requiresSignIn),
          ...(described.reference ? { reference: described.reference } : {}),
          ...(described.report ? { report: described.report } : {}),
          canRetryCommit: false,
          failedAccountId: authUserRef.current?.id ?? null,
          failedAccessToken: bindings.authAccessTokenRef.current ?? null,
        } : plainLiveBlockCommitError("Couldn't upload the file."));
      });
    }
  };
  uploadFilesRef.current = uploadFiles;
  const uploadHandle = propsRef.current.uploadHandleRef;
  const liveUploadHandle: LiveBlockUploadHandle = {
    uploadFiles,
    openPicker: () => handleAttachButtonClickRef.current(),
  };
  if (uploadHandle) {
    uploadHandle.current = liveUploadHandle;
  }

  const syncCompletionBlock = (targetView: EditorView) => {
    const snap = activeTextblockSnapshot(targetView.state);
    activeCompletionBlockRef.current = snap;
    if (!snap) { if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1); return; }
    updateCompletionDraft(snap.text, snap.isFirstTopLevelBlock);
    if (completionFieldRef.current) completionRef.current.syncCursor(completionFieldRef.current);
  };

  const updateMentionMenu = (targetView: EditorView = view) => {
    const { selection, doc } = targetView.state;
    if (propsRef.current.completion?.enabled) {
      // Pause completion churn while IME composes so intermediate pinyin
      // letters never flash the `@` dropdown; `compositionend` syncs once settled.
      if (isImeBusy(targetView)) return;
      if (!selection.empty || isLiveBlockCodeSelection(targetView.state)) {
        activeCompletionBlockRef.current = null;
        if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1);
        return;
      }
      if (
        !anyCompletionPopoverOpenRef.current
        && !completionRef.current.isCompletionOpen
        && !textblockMayActivateCompletion(targetView.state)
      ) {
        activeCompletionBlockRef.current = null;
        if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1);
        return;
      }
      syncCompletionBlock(targetView);
      if (anyCompletionPopoverOpenRef.current) syncCaretRectRef.current();
      return;
    }
    if (!selection.empty || isImeBusy(targetView)) {
      setMentionQuery(null);
      clearTokenAnchor(targetView);
      return;
    }
    const found = detectActiveMentionQuery(doc, selection.from);
    setMentionQuery(found);
    if (found) {
      pinTokenAnchor(targetView, found.from, found.to, `@${found.query}`);
      setMentionIndex(0);
      syncCaretRectRef.current();
    } else {
      clearTokenAnchor(targetView);
    }
  };

  const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
    if (!snap) return true;
    const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content);
    const maxPos = tr.doc.content.size;
    tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos)));
    tr.setMeta("liveBlockUndo", true);
    view.dispatch(sealKernelTransaction(tr));
    return true;
  };

  const confirmEmptyInsert = (): boolean => propsRef.current.mode === "insert"
    && session.boundBlockId === null
    && currentMarkdown().trim().length === 0
    && Boolean(propsRef.current.onEmptyEnter?.());

  // Confirmation belongs to an explicit shortcut, never a paragraph edit.
  const confirmOnEnter = (): boolean => {
    if (armedDeleteRef.current) {
      invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key);
      return true;
    }
    if (mentionOpenRef.current) {
      const picked = filteredMentionsRef.current[mentionIndexRef.current];
      if (picked) {
        applyMentionRef.current(picked);
        return true;
      }
    }
    return landCommandOnEnter() || confirmEmptyInsert();
  };

  // `↵` on a line holding a command that has not landed lands it and keeps the
  // caret where it is, so the next `↵` (nothing left to land) writes a new line.
  // Anywhere else (prose, a code block) `↵` writes a new line at once. A fresh
  // message that is not bound to a block yet is sent, as ⌘↵ sends it.
  // Runs only once the completion menu and the mention picker have let `↵` through:
  // a passive launch-field hint left open after a pick must not stop the command landing.
  const landCommandOnEnter = (): boolean => {
    const { state } = view;
    const commands = commandStateOf(state);
    if (commands.inline.length === 0 && !commands.hasDeletedCommand) return false;
    const text = editableMarkdownOf(state.doc);
    const holds = caretLineHoldsEditingCommand(
      caretLineOf(state),
      commands.inline,
      (offset) => proseMirrorPosOfMarkdownOffset(state.doc, offset, text),
      commands.hasDeletedCommand,
    );
    if (!holds) return false;
    // If an earlier Enter already queued a shortcut landing for this exact body
    // while a prior HTTP commit was in flight, let the next Enter split the line
    // instead of swallowing keystrokes until the network finishes.
    if (writeLoop.isInFlight() && writeLoop.queuedShortcutBody() === text.trim()) {
      return false;
    }
    const sendsMessage = propsRef.current.mode === "insert" && session.boundBlockId === null
      && propsRef.current.onEditBoundBlock === undefined;
    if (commitIfDirty("shortcut", sendsMessage)) {
      if (propsRef.current.completion?.enabled) {
        completionRef.current.dismissCompletion();
      }
      return true;
    }
    // An unsent confirmation waiting for the document binding still owns Enter.
    return session.awaitingConfirmationSync || hasIncompleteAgentDeclaration(text) || writeLoop.isInFlight();
  };

  const handleSplitEnter = (): boolean => {
    if (isImeBusy()) return false;
    if (propsRef.current.stagedAppendMarkdown && view.state.selection.empty && view.state.selection.from >= Selection.atEnd(view.state.doc).from) {
      if (insertStagedAppendAtEnd(view, "")) {
        scheduleAutoCommit();
        return true;
      }
    }
    return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(
      view.state,
      (tr) => view.dispatch(sealKernelTransaction(tr)),
      view,
    );
  };

  const handleAdjacentInvocationDelete = (direction: "backward" | "forward"): boolean => {
    if (armedDeleteRef.current) {
      invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key);
      return true;
    }
    const { selection, doc } = view.state;
    if (!selection.empty) return false;
    if (decoCache && decoCache.doc === doc && decoCache.invocationSpans.length > 0) {
      const adjacent = adjacentInvocationSpanForDelete(decoCache.invocationSpans, selection.from, direction);
      if (adjacent) {
        setArmedDeleteState({ key: adjacent.key, byKeyboard: true });
        return true;
      }
    }
    return false;
  };

  const handleBackspace = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("backward")) return true;
    const { state } = view;
    const { selection, doc } = state;
    if (!selection.empty) return false;
    const atStart = selection.from <= Selection.atStart(doc).from;
    if (!atStart || !propsRef.current.onMergeWithPrevious) return false;
    const md = propsRef.current.mode === "insert" && currentMarkdown().trim().length === 0
      ? ""
      : currentMarkdown();
    // An insert can already be a server block even while its editor still
    // owns the draft slot. Do not move text while its identity is unresolved,
    // or move a caption without the attachments it belongs to.
    if (propsRef.current.mode === "insert" && (
      writeLoop.isInFlight() || uploadingCountRef.current > 0 || attachedFilesRef.current.length > 0
    )) return true;
    const handled = propsRef.current.onMergeWithPrevious(md, session.boundBlockId ?? undefined);
    if (!handled) return false;
    session.skipParkOnUnmount = true;
    session.dismissed = true;
    clearTimers();
    emitDraft(false, true);
    return true;
  };

  const handleDelete = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("forward")) return true;
    const { state } = view;
    const { selection, doc } = state;
    if (!selection.empty) return false;
    const atEnd = selection.to >= Selection.atEnd(doc).to;
    if (!atEnd || !propsRef.current.onMergeWithNext) return false;
    const handled = propsRef.current.onMergeWithNext(currentMarkdown());
    if (!handled) return false;
    if (!isPersistentEdit()) session.dismissed = true;
    clearTimers();
    emitDraft(false, true);
    return true;
  };

  const handleSelectAll = (): boolean => {
    if (isImeBusy()) return false;
    const { state } = view;
    if (!isFullBlockSelected(state)) {
      const start = Selection.atStart(state.doc).from;
      const end = Selection.atEnd(state.doc).to;
      view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start, end)));
      return true;
    }
    if (!propsRef.current.onSelectAllDocument?.()) return true;
    commitIfDirty("navigate", false);
    if (isPersistentEdit()) {
      settlePersistentIdle(true);
    } else {
      session.dismissed = true;
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
    }
    return true;
  };

  const navigateAcrossBoundary = (direction: "up" | "down", goalX: number): boolean => {
    if (!propsRef.current.onNavigateAdjacent) return false;
    const md = currentMarkdown();
    const hasUnsentWork = md.trim().length > 0 || attachedFilesRef.current.length > 0 || uploadingCountRef.current > 0;
    if (hasUnsentWork && (uploadingCountRef.current > 0 || isImeBusy())) {
      return false;
    }
    if (hasUnsentWork) {
      commitIfDirty("navigate", false);
    }
    const moved = propsRef.current.onNavigateAdjacent(direction, goalX, md);
    if (!moved) return false;
    if (!hasUnsentWork) {
      commitIfDirty("navigate", false);
    }
    if (isPersistentEdit()) {
      settlePersistentIdle(false);
    } else {
      session.dismissed = true;
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
    }
    return true;
  };

  const handleVerticalNav = (direction: "up" | "down"): boolean => {
    if (isImeBusy()) return false;
    if (mentionOpenRef.current) {
      const count = filteredMentionsRef.current.length;
      if (count > 0) {
        setMentionIndex((idx) => (idx + (direction === "down" ? 1 : count - 1)) % count);
        return true;
      }
    }
    if (!propsRef.current.onNavigateAdjacent || !isAtVisualBoundary(view, direction)) return false;
    const coords = view.coordsAtPos(view.state.selection.from);
    return navigateAcrossBoundary(direction, coords.left);
  };

  const handleHorizontalNav = (direction: "left" | "right"): boolean => {
    if (isImeBusy() || mentionOpenRef.current) return false;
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
    if (direction === "left") {
      if (selection.from !== TextSelection.atStart(doc).from) return false;
      return navigateAcrossBoundary("up", Number.MAX_SAFE_INTEGER);
    }
    if (selection.to !== TextSelection.atEnd(doc).to) return false;
    return navigateAcrossBoundary("down", 0);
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
    if (decoCache && decoCache.doc === state.doc && decoCache.landed === landed) return decoCache.commands;
    return liveBlockCommandState(landed, editableMarkdownOf(state.doc));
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
    const inputs = decorationInputsRef.current;
    const landed = landedMarkdown();
    const currentView = viewRef.current;
    const editable = currentView ? currentView.editable : true;
    const docText = editableMarkdownOf(state.doc);
    const hasAt = /[@＠]/u.test(docText);
    const scopeNow = invocationScopeRef.current;
    const effectiveScope = hasAt
      ? (scopeNow
        ?? (localLandedAtRef.current
          ? buildMentionReadMessageScope({ displayBody: docText, localLandedAt: localLandedAtRef.current })
          : null))
      : null;
    const invocationScopeKey = effectiveScope
      ? `${effectiveScope.sequence ?? 0}:${effectiveScope.launches?.length ?? 0}:${effectiveScope.rejections?.length ?? 0}:${effectiveScope.continuations?.length ?? 0}:${effectiveScope.stops?.length ?? 0}:${effectiveScope.controls?.length ?? 0}:${effectiveScope.notices?.length ?? 0}:${effectiveScope.interrupts?.length ?? 0}:${effectiveScope.launchStatusUnavailable ? 1 : 0}:${editable ? 1 : 0}`
      : "";
    if (
      !decoBaseCache
      || decoBaseCache.doc !== state.doc
      || decoBaseCache.landed !== landed
      || decoBaseCache.invocationScopeKey !== invocationScopeKey
      || decoBaseCache.inputs !== inputs
    ) {
      const commands = liveBlockCommandState(landed, docText);
      const posOf = (offset: number) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText);
      const allInvocationSpans = docText && effectiveScope
        ? computeLiveBlockInvocationSpans({
            doc: state.doc,
            text: docText,
            posOf,
            scope: effectiveScope,
            mentionIndex: inputs.mentionIndex,
            editingCommands: commands.inline,
            selection: { from: -1, to: -1 },
            editable: false,
          })
        : [];
      decoBaseCache = {
        doc: state.doc,
        inputs,
        landed,
        invocationScopeKey,
        commands,
        allInvocationSpans,
      };
    }
    const { commands, allInvocationSpans } = decoBaseCache;
    let revealedMask = "";
    if (editable && allInvocationSpans.length > 0) {
      for (let i = 0; i < allInvocationSpans.length; i += 1) {
        const span = allInvocationSpans[i]!;
        if (selectionEntersInvocationSpan(state.selection, span.from, span.to)) {
          revealedMask += revealedMask ? `,${i}` : `${i}`;
        }
      }
    }
    let set: DecorationSet;
    if (
      decoCache &&
      decoCache.doc === state.doc &&
      decoCache.landed === landed &&
      decoCache.invocationScopeKey === invocationScopeKey &&
      decoCache.revealedMask === revealedMask &&
      decoCache.inputs === inputs
    ) {
      set = decoCache.set;
    } else {
      const posOf = (offset: number) => proseMirrorPosOfMarkdownOffset(state.doc, offset, docText);
      const invocationSpans = editable && revealedMask
        ? allInvocationSpans.filter((span) => !selectionEntersInvocationSpan(state.selection, span.from, span.to))
        : allInvocationSpans;
      const invocationDecorations = invocationSpans.length > 0
        ? buildLiveBlockInvocationDecorations(invocationSpans, invocationPortals)
        : [];
      set = docText
        ? buildMentionSpanDecorations(state.doc, docText, posOf, inputs, commands.inline, invocationSpans, mentionFacePortals)
          .add(state.doc, [
            ...commandFenceDecorations(state.doc, docText, commands.fences),
            ...invocationDecorations,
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
    }
    return set;
  };

  const resolveInvocationSpan = (spanKey: string): LiveBlockInvocationSpan | undefined => {
    if (decoCache && decoCache.doc === view.state.doc) {
      const hit = decoCache.invocationSpans.find((span) => span.key === spanKey);
      if (hit) return hit;
    }
    const text = editableMarkdownOf(view.state.doc);
    const scopeNow = invocationScopeRef.current;
    if (!text || !scopeNow) return undefined;
    const spans = computeLiveBlockInvocationSpans({
      doc: view.state.doc,
      text,
      posOf: (offset) => proseMirrorPosOfMarkdownOffset(view.state.doc, offset, text),
      scope: scopeNow,
      mentionIndex: decorationInputsRef.current.mentionIndex,
      editingCommands: commandStateOf(view.state).inline,
      selection: view.state.selection,
      editable: true,
    });
    return spans.find((span) => span.key === spanKey);
  };

  commandActionsRef.current = {
    onConfirm: () => {
      // Never queue a tap against a candidate for execution after it settles.
      if (view.isDestroyed || isImeBusy()) return;
      let committed = landCommandOnEnter();
      if (!committed) {
        const sendsMessage = propsRef.current.mode === "insert" && session.boundBlockId === null
          && propsRef.current.onEditBoundBlock === undefined;
        committed = commitIfDirty("shortcut", sendsMessage);
      }
      if (committed && !session.awaitingConfirmationSync && !view.isDestroyed) {
        view.dom.blur();
        const active = view.dom.ownerDocument.activeElement;
        if (active instanceof HTMLElement && wrapRef.current?.contains(active)) {
          active.blur();
        }
      }
    },
    onCancel: () => {
      if (view.isDestroyed || isImeBusy()) return;
      const wasFocused = view.hasFocus();
      dropPendingCommands();
      if (wasFocused && !view.isDestroyed) {
        view.focus();
      }
    },
  };

  invocationSpanActionsRef.current = {
    onEdit: (spanKey: string) => {
      if (view.isDestroyed) return;
      const span = resolveInvocationSpan(spanKey);
      if (!span) return;
      setArmedDeleteState(null);
      const targetPos = Math.min(span.from + 1, span.to);
      view.focus();
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, targetPos)));
    },
    onArmDelete: (spanKey: string) => {
      if (view.isDestroyed) return;
      setArmedDeleteState({ key: spanKey, byKeyboard: false });
    },
    onConfirmDelete: (spanKey: string) => {
      if (view.isDestroyed) return;
      const span = resolveInvocationSpan(spanKey);
      setArmedDeleteState(null);
      if (!span) return;
      const range = computeInvocationSpanRemovalRange(view.state.doc, span.from, span.to);
      const tr = sealKernelTransaction(view.state.tr.delete(range.from, range.to));
      view.dispatch(tr);
      commitIfDirty("shortcut", false);
    },
    onCancelDelete: () => {
      setArmedDeleteState(null);
    },
  };

  const runUndo = () => {
    if (session.crdtAttached) {
      yUndo(view.state);
      return true;
    }
    return restoreSnapshot(history.undo({
      doc: view.state.doc,
      from: view.state.selection.from,
      to: view.state.selection.to,
    }));
  };

  const runRedo = () => {
    if (session.crdtAttached) {
      yRedo(view.state);
      return true;
    }
    return restoreSnapshot(history.redo({
      doc: view.state.doc,
      from: view.state.selection.from,
      to: view.state.selection.to,
    }));
  };

  // Directly after a chip, provisional pinyin (e.g. "@codexni") can look like
  // a new address. Map the existing decorations until the IME commits the word.
  const composingMentions = new Plugin<DecorationSet | null>({
    state: {
      init: () => null,
      apply(tr, mapped, before) {
        if (!imeGuard.isBusy()) return null;
        if (decoCache?.doc === before.doc) {
          const caret = before.selection;
          mapped = caret.empty && decoCache.invocationSpans.some(span => span.to === caret.from)
            ? decoCache.set : null;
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
          // Only a new desktop keydown can finish the settle window. Never
          // accept a stale completion or promote a native paragraph replay.
          if (!plainEnter || !event.isTrusted || event.eventPhase === Event.NONE) return false;
          imeGuard.settleForShortcut(keyView);
          return !isImeBusy() && landCommandOnEnter();
        }
        if (propsRef.current.completion?.enabled && completionRef.current.isCompletionOpen
          && completionRef.current.handleCompletionKeyDown(keyEvent(event))) return true;
        return plainEnter && confirmOnEnter();
      },
    }),
    createTcbTokenPinPlugin(),
    keymap(sealKeymapCommands(buildSharedFormattingBindings({
      "Mod-a": handleSelectAll,
      "Mod-z": runUndo,
      "Mod-Shift-z": runRedo,
      "Mod-y": runRedo,
      "Mod-Enter": () => {
        if (isImeBusy()) return false;
        if (confirmEmptyInsert()) return true;
        commitIfDirty("shortcut", true);
        return true;
      },
      Escape: () => {
        if (isImeBusy()) return false;
        if (armedDeleteRef.current) {
          setArmedDeleteState(null);
          return true;
        }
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
          session.boundBlockId === null &&
          (currentMarkdown().trim().length > 0 || attachedFilesRef.current.length > 0)
        ) {
          return true;
        }
        if (propsRef.current.mode === "insert" && session.boundBlockId !== null) {
          // A command typed after the draft bound to its block is cancelled, never sent.
          if (dropPendingCommands()) commitIfDirty("shortcut", true);
          else cancelAndRevertIfBuffered();
          return true;
        }
        escapeEditing();
        return true;
      },
      Tab: () => {
        if (isImeBusy()) return false;
        if (mentionOpenRef.current) {
          const picked = filteredMentionsRef.current[mentionIndexRef.current];
          if (picked) {
            applyMentionRef.current(picked);
            return true;
          }
        }
        return chainCommands(goToNextCell(1), sinkListItem(pageSchema.nodes.list_item))(
          view.state,
          (tr) => view.dispatch(sealKernelTransaction(tr)),
        );
      },
      "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(pageSchema.nodes.list_item)),
      ArrowUp: () => handleVerticalNav("up"),
      ArrowDown: () => handleVerticalNav("down"),
      ArrowLeft: () => handleHorizontalNav("left"),
      ArrowRight: () => handleHorizontalNav("right"),
    }))),
    ...buildSharedMarkdownPlugins({
      references: () => referenceTargetsRef.current,
      preMarkdownPlugins: [
        keymap(sealKeymapCommands({
          Enter: handleSplitEnter,
          Backspace: handleBackspace,
          Delete: handleDelete,
        })),
      ],
      postMarkdownPlugins: [
        liveBlockPictureRowDecorations(),
        githubFileEmbeds(() => propsRef.current.readGitHubFile),
        flowInlineEmbedsPlugin(() => propsRef.current.inlineEmbeds),
        createLiveBlockCollaborativeOverlayPlugin(
          () => ({
            cursor: propsRef.current.collaborativeCursor,
            selections: propsRef.current.collaborativeSelections,
          }),
          collabCursorRegistry,
          () => session.crdtSession?.awareness,
        ),
        taskPlanLivePlugin((doc) =>
          resolveLiveBlockTaskPlanState(doc, propsRef.current.collaborativeCursor, propsRef.current.externalCursors),
        ),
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

  const buildCrdtPlugins = (session: DocumentEditorBinding): Plugin[] => {
    const undoManager = createChannelBlockLocalUndoManager(session.fragment);
    return [
      ...buildSharedYjsCursorPlugins(session.fragment, session.awareness, {
        defaultActivity: "editing",
        // `new EditorView` is built off-DOM before appending to `host`, so check `host`
        // (already inside `.app-message-timeline`) to avoid starting a duplicate inner observer.
        observeFloatingFlags: !host.closest?.(".app-message-timeline"),
        cursorAppearance: () => (state) => {
          const peerUser = (state as { user?: PageCursorAwarenessUser }).user;
          return peerUser ? propsRef.current.crdtSession?.resolveCursorFace?.(peerUser) : undefined;
        },
      }),
      yUndoPlugin({ undoManager }),
      documentRemoteChanges(session.fragment, session.awareness),
    ];
  };

  const attachCrdt = () => {
    if (!session.crdtSession || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed) return;
    const preSyncDoc = view.state.doc;
    const preSyncMd = editableMarkdownOf(preSyncDoc);
    const preSyncBaseline = session.baselineMarkdown;
    const preSyncHasUserChange = session.hasUserDocChange;
    const preSyncHasLocalHttpCommit = session.hasLocalHttpCommit;
    const preSyncPreHttpServerBody = session.preHttpCommitServerBody;
    const { from, to, head } = view.state.selection;
    const preSyncOffsets = markdownCursorOffsetsOf(preSyncDoc, from, to, head);
    const hadFocus = view.hasFocus();

    const syncedDoc = session.crdtSession.fragment.length > 0
      ? yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema)
      : preSyncDoc;
    const crdtPlugins = buildCrdtPlugins(session.crdtSession);

    session.crdtAttached = true;
    session.pendingCrdtAttach = false;
    const initialCrdtSelection = syncedDoc.eq(preSyncDoc)
      ? TextSelection.create(
          syncedDoc,
          Math.max(0, Math.min(from, syncedDoc.content.size)),
          Math.max(0, Math.min(to, syncedDoc.content.size)),
        )
      : undefined;
    const nextState = EditorState.create({
      schema: pageSchema,
      doc: syncedDoc,
      ...(initialCrdtSelection ? { selection: initialCrdtSelection } : {}),
      plugins: [...crdtPlugins, ...buildBasePlugins()],
    });
    view.updateState(nextState);
    bumpEditorStateVersion();
    if (propsRef.current.programs?.length) {
      view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
    }
    view.dom.dataset.liveBlockCrdt = "active";

    const syncedMd = editableMarkdownOf(view.state.doc);
    landBaseline(syncedMd);
    session.lastConfirmedServerBody = syncedMd;
    if (session.crdtSyncWaitTimer !== null) {
      window.clearTimeout(session.crdtSyncWaitTimer);
      session.crdtSyncWaitTimer = null;
    }
    setIsEmptyDoc(syncedMd.trim().length === 0);

    const hasStructuralLocalDiff = !preSyncDoc.eq(syncedDoc);
    const reconciled = reconcileCrdtAttachBody({
      initialOpenBody,
      preSyncBaseline,
      preHttpCommitServerBody: preSyncPreHttpServerBody,
      preSyncMd,
      syncedMd,
      hasUserDocChange: preSyncHasUserChange,
      hasLocalHttpCommit: preSyncHasLocalHttpCommit,
      hasStructuralLocalDiff,
    });
    if (reconciled.action === "restore_local") {
      const diffTr = minimalDocDiffTransaction(view.state, preSyncDoc);
      if (diffTr) {
        diffTr.setMeta("liveBlockSync", true);
        diffTr.setMeta("liveBlockCrdtReconcile", true);
        view.dispatch(sealKernelTransaction(diffTr));
      }
      session.hasUserDocChange = preSyncHasUserChange;
      setIsEmptyDoc(editableMarkdownOf(view.state.doc).trim().length === 0);
    } else if (reconciled.action === "merge") {
      const reconciledDoc = preserveLiveEmptyParagraphs(preSyncDoc, buildInitialDoc(reconciled.body));
      const diffTr = minimalDocDiffTransaction(view.state, reconciledDoc);
      if (diffTr) {
        diffTr.setMeta("liveBlockSync", true);
        diffTr.setMeta("liveBlockCrdtReconcile", true);
        view.dispatch(sealKernelTransaction(diffTr));
      }
      setIsEmptyDoc(editableMarkdownOf(view.state.doc).trim().length === 0);
    } else {
      setDraftText(syncedMd);
      if (canPublishDraft()) {
        propsRef.current.onBodyChange?.(syncedMd, attachedFilesRef.current);
      }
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
      pmEnd = mappedStart === mappedEnd
        ? pmStart
        : proseMirrorPosOfMarkdownOffset(view.state.doc, mappedEnd, activeMd);
    }
    if (view.state.selection.from !== pmStart || view.state.selection.to !== pmEnd) {
      view.dispatch(
        view.state.tr
          .setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd))
          .setMeta("liveBlockSync", true),
      );
    }
    if (hadFocus && !view.hasFocus()) {
      if (channelEditFocusPreventScroll(
        propsRef.current.mode === "edit",
        propsRef.current.initialCaret?.kind === "coords"
          || (propsRef.current.initialCaret?.kind === "offset"
            && typeof propsRef.current.initialCaret.anchorViewportTop === "number"),
      )) {
        view.dom.focus({ preventScroll: true });
      }
      view.focus();
    }
    if (!session.resumeConfirmation(preSyncDoc) && session.hasUserDocChange) scheduleAutoCommit();
  };

  const scheduleCrdtAttach = () => {
    if (!session.crdtSession || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed || !session.crdtSession.synced) {
      return;
    }
    const syncedMd = session.crdtSession.fragment.length > 0
      ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema))
      : editableMarkdownOf(view.state.doc);
    const expectedEntityVersion = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
    const isLaggingCrdtVersion =
      expectedEntityVersion > 0
      && session.crdtSession.entityVersion > 0
      && session.crdtSession.entityVersion < expectedEntityVersion
      && syncedMd.trim() !== editableMarkdownOf(view.state.doc).trim();
    // A fresh paragraph has no remote content to repaint. Bind as soon
    // as the socket is ready, including during continuous confirmed input.
    const freshTail = propsRef.current.crdtSession?.appendAtTail && !session.boundBlockId
      && session.hasUserDocChange && (!session.crdtSession.fragment.length || !syncedMd.trim());
    const decision = isLaggingCrdtVersion
      ? { action: "defer" as const, reason: "awaiting_http_sync" as const }
      : decideCrdtAttach({
          composing: isImeBusy() || (!freshTail && imeGuard.isInputProtected(view)),
          committing: writeLoop.isInFlight() || uploadingCountRef.current > 0,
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
    if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) {
      scheduleCrdtAttach();
    }
  };

  let crdtPoolRef: ChannelBlockYjsPool | null = null;
  let crdtChannelId: string | null = null;
  let crdtBlockId: string | null = null;
  let crdtToken: string | null = null;
  let mountDoc = initialDoc;
  let mountPlugins = buildBasePlugins();

  const acquireCrdtSession = (): DocumentEditorBinding | null => {
    if (session.crdtSession) return session.crdtSession;
    if (session.dismissed) return null;
    const blockId = propsRef.current.blockId ?? session.boundBlockId ?? "";
    if (!propsRef.current.crdtSession?.appendAtTail && (propsRef.current.mode !== "edit" || !blockId)) return null;
    const crdtConfig = propsRef.current.crdtSession;
    if (!crdtConfig || !crdtConfig.channelId || !crdtConfig.token) return null;
    const currentUser = authUserRef.current;
    const displayName = currentUser?.name?.trim()
      || currentUser?.email?.split("@")[0]?.trim()
      || "You";
    const resolvedColor = crdtConfig.userColor
      || resolveWorkingCursorColor({
        kind: "user",
        id: currentUser?.id ?? "me",
        name: displayName,
      });
    const sessionInput = {
      channelId: crdtConfig.channelId,
      blockId,
      token: crdtConfig.token,
      user: {
        ...(currentUser?.id ? { id: currentUser.id } : {}),
        name: displayName,
        color: resolvedColor,
      },
    };
    crdtChannelId = crdtConfig.channelId;
    crdtBlockId = blockId;
    crdtToken = crdtConfig.token;
    if (crdtConfig.sessionPool) {
      crdtPoolRef = crdtConfig.sessionPool;
      session.crdtSession = crdtConfig.sessionPool.acquire(
        sessionInput,
        documentViewFactory(),
      ).session;
    } else {
      session.crdtSession = documentViewFactory()(sessionInput);
      session.crdtSession.start();
    }
    // The transport checks immediately, even before the EditorView mounts.
    session.crdtSession.bindComposingGate(imeGuard.isBusy);
    session.crdtSession.bindInboundDeferGate(() => imeGuard.isInputProtected());
    return session.crdtSession;
  };

  const shouldEagerlyAcquireCrdt = !isPersistentEdit()
    || propsRef.current.autoFocus !== false
    || Boolean(propsRef.current.initialDirty);

  if (shouldEagerlyAcquireCrdt && propsRef.current.mode === "edit" && propsRef.current.blockId) {
    const initialCrdt = acquireCrdtSession();
    if (initialCrdt) {
      const expectedEntityVersion = propsRef.current.crdtSession?.expectedEntityVersion ?? 0;
      const isFrameZeroLaggingCrdt =
        expectedEntityVersion > 0
        && initialCrdt.entityVersion > 0
        && initialCrdt.entityVersion < expectedEntityVersion;
      const canMountCrdtFrameZero = Boolean(
        initialCrdt.synced
        && !initialCrdt.fallback
        && !isFrameZeroLaggingCrdt
        && initialCrdt.fragment.length > 0
        && !propsRef.current.initialDirty
        && propsRef.current.initialBaselineBody === undefined,
      );
      if (canMountCrdtFrameZero) {
        mountDoc = yXmlFragmentToProseMirrorRootNode(initialCrdt.fragment, pageSchema);
        mountPlugins = [...buildCrdtPlugins(initialCrdt), ...mountPlugins];
        session.crdtAttached = true;
        const frameZeroMd = editableMarkdownOf(mountDoc);
        session.baselineMarkdown = frameZeroMd;
        session.lastConfirmedServerBody = frameZeroMd;
        session.preHttpCommitServerBody = frameZeroMd;
        setDraftText(frameZeroMd);
        setLandedDraft(frameZeroMd);
        setIsEmptyDoc(frameZeroMd.trim().length === 0);
      }
    }
  }

  const staticInitialSelection = resolveStaticInitialSelection(mountDoc, propsRef.current.initialCaret, {
    defaultToStart: isPersistentEdit() && propsRef.current.autoFocus === false,
  });
  // Build ProseMirror's initial DOM (130+ classes, attributes, nodes, syntax inks)
  // detached off-DOM, then attach in one atomic appendChild so Blink never runs
  // per-class style invalidation or MutationObserver floods on a live subtree.
  let mountedEditorDom: HTMLElement | null = null;
  decorationInputsRef.current = bindings.mentionDecorations;
  const view: EditorView = new EditorView((dom) => {
    mountedEditorDom = dom;
  }, {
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
          () => imageResolverRef.current,
          imageViewsRef.current,
          {
            mount: (element, target) => attachmentPortals.mount(element, target),
            unmount: (element) => attachmentPortals.unmount(element),
          },
        ),
        code_block: liveBlockCodeBlockView(() => propsRef.current.blockFoldStore),
      },
      { getBlockFoldStore: () => propsRef.current.blockFoldStore },
    ),
    decorations(state) {
      const composing = imeGuard.isBusy() && composingMentions.getState(state);
      const mentions = composing || mentionDecorations(state);
      const comments = commentDecorationsRef.current(state.doc);
      return comments.length > 0 ? mentions.add(state.doc, comments) : mentions;
    },
    handleTextInput: (inputView, from, _to, text) => {
      if (isImeBusy(inputView)) return false;
      ensureStagedAppendAnchor(inputView);
      if (
        propsRef.current.stagedAppendMarkdown
        && inputView.state.selection.empty
        && from >= Selection.atEnd(inputView.state.doc).from
        && text.length > 0
      ) {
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
        if (!bridge?.getClipboardImages || !shouldQueryNativeClipboardImages(event.clipboardData)) {
          return false;
        }
        const fallbackPlainText = event.clipboardData
          ? (event.clipboardData.getData("text/plain") || event.clipboardData.getData("text"))
          : "";
        event.preventDefault();
        void readNativeClipboardImageFiles(bridge).then(({ files: nativeFiles, error }) => {
          if (session.dismissed || pasteView.isDestroyed) return;
          if (nativeFiles.length > 0) {
            uploadFiles(nativeFiles);
            return;
          }
          if (error) {
            setCommitError(plainLiveBlockCommitError(error));
            return;
          }
          if (fallbackPlainText) {
            const { from, to } = pasteView.state.selection;
            pasteView.dispatch(sealKernelTransaction(pasteView.state.tr.insertText(fallbackPlainText, from, to)));
          }
        });
        return true;
      }
      // Copying files from Finder/Explorer can also put their filenames in text/plain;
      // if clipboard holds unrelated non-filename text alongside a non-image file, paste the text instead.
      const plainText = event.clipboardData?.getData("text/plain").trim() ?? "";
      const names = new Set(files.map((file) => file.name).filter(Boolean));
      if (plainText && !plainText.split(/\r?\n/u).every((line) => names.has(line.trim()))) {
        const allImages = files.every((file) => file.type.startsWith("image/"));
        if (!allImages) return false;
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
        if (!isPersistentEdit()) return false;
        if (!isTargetOwnedByEditorDom(touchView.dom, event.target)) return false;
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
        session.pendingUnfocusedCellClick = clickedCell && ptrView.dom.contains(clickedCell)
          ? { left: pe.clientX, top: pe.clientY, cell: clickedCell }
          : null;
        armPointerDownEditIntent({
          targetKey: propsRef.current.draftId,
          anchor: null,
          clientX: pe.clientX,
          clientY: pe.clientY,
        }, ptrView.dom.ownerDocument);
        // Warm the CRDT transport on pointerdown without mutating EditorState mid-click,
        // so the browser's click caret lands cleanly inside table cells before Yjs attaches.
        if (!session.crdtSession) acquireCrdtSession();
        return false;
      },
      click: (clickedView, event) => {
        if (!isTargetOwnedByEditorDom(clickedView.dom, event.target)) {
          return false;
        }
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
        if ((event as MouseEvent).button !== 0 || !clickedView.dom.ownerDocument.getSelection()?.isCollapsed) {
          return true;
        }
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
        setEditorFocused(true);
        setEditorView((prev) => (prev === focusedView ? prev : focusedView));
        focusedView.dom.dataset.liveBlockFocused = "true";
        propsRef.current.onFocusChange?.(true);
        if (isPersistentEdit() || propsRef.current.crdtSession?.appendAtTail) {
          // If focus came from an active pointer click, wait for pointerup/mouseup so
          // Chromium & ProseMirror finish placing the click caret before Yjs attaches.
          if (!session.crdtSession) acquireCrdtSession();
          if (!session.pointerDownActive) {
            queueMicrotask(() => {
              if (!session.dismissed && !view.isDestroyed && view.hasFocus()) {
                session.ensureCrdtSession();
              }
            });
          }
          if (propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
            session.reportedEditingCursor = true;
            reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
          }
        }
        syncSelectionBarRef.current(focusedView);
        const cmds = commandStateOf(focusedView.state);
        if (cmds.inline.length > 0 || cmds.fences.length > 0 || cmds.hasDeletedCommand) {
          focusedView.setProps({});
        }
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
          // Chrome may have moved the DOM caret into the clicked cell before
          // ProseMirror reads selectionchange. Sync the model before attaching
          // Yjs or its next render can restore the previous paragraph instead.
          if ((!domSel || domSel.isCollapsed) && mouseView.dom.contains(cellClick.cell)) {
            const targetSel = resolveInitialSelection(mouseView, {
              kind: "coords",
              left: cellClick.left,
              top: cellClick.top,
            });
            mouseView.dispatch(
              mouseView.state.tr
                .setSelection(targetSel)
                .setMeta("liveBlockSync", true),
            );
          }
        }
        if (isPersistentEdit() && (wasPointerDown || cellClick)) {
          queueMicrotask(() => {
            if (!session.dismissed && !mouseView.isDestroyed && mouseView.hasFocus()) {
              session.ensureCrdtSession();
            }
          });
        }
        syncSelectionBarRef.current(mouseView);
        if (!mouseView.hasFocus()) {
          window.requestAnimationFrame(() => {
            if (!mouseView.isDestroyed) syncSelectionBarRef.current(mouseView);
          });
        }
        return false;
      },
      pointerup: (pointerView, event) => {
        if (!isTargetOwnedByEditorDom(pointerView.dom, event.target)) return false;
        syncSelectionBarRef.current(pointerView);
        if (!pointerView.hasFocus()) {
          window.requestAnimationFrame(() => {
            if (!pointerView.isDestroyed) syncSelectionBarRef.current(pointerView);
          });
        }
        return false;
      },
      keyup: (keyView, event) => {
        if (!isTargetOwnedByEditorDom(keyView.dom, event.target)) return false;
        syncSelectionBarRef.current(keyView);
        return false;
      },
      blur: (_view, event) => {
        if (host.closest?.(`[${TIMELINE_HOST_REPARENTING_ATTR}="true"]`)) {
          return false;
        }
        session.cancelConfirmation();
        const nextFocus = (event as FocusEvent).relatedTarget;
        if (isInsideEditorSurface(nextFocus instanceof Node ? nextFocus : null)) {
          return false;
        }
        const attachmentPickerOpen = isAttachmentPickerActive();
        if (
          shouldKeepLiveBlockOpenOnBlur({
            hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
            hasRelatedTarget: nextFocus instanceof Node,
            pointerDownOutside: session.pointerDownOutside,
            attachmentPickerOpen,
          })
        ) {
          if (!attachmentPickerOpen) {
            session.restoreFocusOnWindowReturn = true;
            if (uploadingCountRef.current === 0) {
              commitIfDirty("pause", false);
            }
          }
          return false;
        }
        if (propsRef.current.completion?.enabled) {
          completionRef.current.setCursor(-1);
        }
        if (armedDeleteRef.current) setArmedDeleteState(null);
        setMentionQuery(null);
        setSelectionBar(null);
        setTableToolbarPos(null);
        delete _view.dom.dataset.liveBlockFocused;
        setEditorFocused(false);
        imeGuard.releaseInputProtection(_view);
        propsRef.current.onFocusChange?.(false);
        session.pendingBlurCommit = true;
        // While a pointer press is in flight outside this editor, defer
        // closing/shrinking until after pointerup + click so clicking another
        // block or the tail below never gets eaten by a layout shift.
        if (!session.pointerDownOutside) {
          scheduleBlurCommit();
        }
        return false;
      },
    },
    // Called as the view (possibly while it is still being constructed, e.g. when frame-zero
    // warm CRDT mounts ySyncPlugin and its view() lifecycle calls _forceRerender() synchronously).
    dispatchTransaction(this: EditorView, transaction: Transaction) {
      if (imeGuard.deferTransaction(transaction, this, [yCursorPluginKey, referencesKey, programsKey, remoteChangesKey, flowInlineEmbedsKey, externalWorkingCursorsKey, liveBlockCollaborativeOverlayKey, taskPlanLiveKey])) {
        return;
      }
      const applied = applyDocumentTransaction(this, transaction);
      if (!applied) return;
      if ((applied.docChanged || applied.selectionSet) && armedDeleteRef.current) {
        setArmedDeleteState(null);
      }
      if (applied.docChanged || applied.selectionSet || applied.storedMarksSet) {
        localCursorSyncRef.current?.();
        syncSelectionBarRef.current(this);
      }
      const { before, next: nextState } = applied;
      if (applied.docChanged) {
        for (const accepted of applied.transactions) {
          if (accepted.docChanged) session.tcbDomEnvelope?.markTransactionApplied(accepted);
        }
        notifyCommentDocChangedRef.current(this);
        const ySyncMeta = transaction.getMeta(ySyncPluginKey) as
          | { isChangeOrigin?: boolean; isUndoRedoOperation?: boolean }
          | undefined;
        const isRemoteYjsChange = Boolean(ySyncMeta?.isChangeOrigin && !ySyncMeta?.isUndoRedoOperation);
        const nextMd = editableMarkdownOf(nextState.doc);
        const nextInlineImageIds = updateInlineImageIds(nextState.doc);
        if (!transaction.getMeta("liveBlockSync")) {
          for (const [pendingId, pendingItem] of pendingUploadsRef.current) {
            if (
              (pendingItem.kind === "image" || pendingItem.kind === "video")
              && !nextInlineImageIds.has(pendingId)
            ) {
              cancelPendingUpload(pendingId);
            }
          }
        }
        const currentAttached = attachedFilesRef.current;
        const removedImageIds = new Set<string>();
        for (const item of currentAttached) {
          const kind = detectLiveMediaKind(item);
          if ((kind === "image" || kind === "video") && !nextInlineImageIds.has(item.id)) {
            removedImageIds.add(item.id);
          }
        }
        const restoredImages: ChannelAttachment[] = [];
        for (const id of nextInlineImageIds) {
          const cached = knownUploadedImagesRef.current.get(id);
          if (!cached || currentAttached.some(item => item.id === id)) continue;
          // Committed previews remain available without reattaching the file on the next edit.
          if (![...activeCommittedAttachmentsByPlace.values()].some(item => item.id === id)) restoredImages.push(cached);
        }
        if (removedImageIds.size > 0 || restoredImages.length > 0) {
          const nextAttached = [
            ...currentAttached.filter((item) => !removedImageIds.has(item.id)),
            ...restoredImages,
          ].sort(bySelection);
          attachedFilesRef.current = nextAttached;
          setAttachedFiles(nextAttached);
        }
        setIsEmptyDoc(nextMd.trim().length === 0);
        if (isRemoteYjsChange || transaction.getMeta("liveBlockAttachmentRewrite") || transaction.getMeta("liveBlockCrdtReconcile")) {
          if (isRemoteYjsChange && !session.hasUserDocChange) landBaseline(nextMd, this);
          updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd));
          setDraftText(nextMd);
          if (canPublishDraft()) {
            propsRef.current.onBodyChange?.(nextMd, attachedFilesRef.current);
          }
          updateMentionMenu(this);
          return;
        }
        // An idle server refresh is already committed. Treating it as typing
        // would echo it back, pollute undo, and block the next server refresh.
        if (transaction.getMeta("liveBlockIdleRefresh")) return;
        session.hasUserDocChange = true;
        session.lastUserInputAt = Date.now();
        // The IME owns this DOM range until settlement. Persisting each
        // pre-edit in the parent draft can reset the selection mid-word.
        if (session.deferComposingDraft(this, composingMentions.getState(nextState) ? before : undefined)) return;
        if (!transaction.getMeta("liveBlockExternal") && !transaction.getMeta("liveBlockSync")) {
          propsRef.current.onUserInputEngaged?.();
        }
        if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) {
          scheduleCrdtAttach();
        }
        if (!session.crdtAttached && !transaction.getMeta("liveBlockUndo")) {
          history.record({ doc: before.doc, from: before.selection.from, to: before.selection.to });
        }
        if (!transaction.getMeta("liveBlockExternal")) {
          updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd));
          setDraftText(nextMd);
        }
        if (canPublishDraft()) {
          propsRef.current.onBodyChange?.(nextMd, attachedFilesRef.current);
        }
        updateMentionMenu(this);
        if (!isImeBusy(this)) {
          emitDraft(true, false, this);
          session.reportConfirmedDraft(this);
          if (transaction.getMeta("liveBlockTaskToggle") && !this.hasFocus()) {
            commitIfDirty("pause", false);
          } else {
            scheduleAutoCommit();
          }
        }
      } else if (applied.selectionSet) {
        if (!transaction.getMeta("liveBlockInit") && !transaction.getMeta("liveBlockSync")) {
          updateMentionMenu(this);
        }
        if (
          !isImeBusy(this)
          && !transaction.getMeta("liveBlockInit")
          && !transaction.getMeta("liveBlockSync")
          && (!isPersistentEdit() || this.hasFocus() || session.hasUserDocChange)
        ) {
          emitDraft(true, false, this, true);
        }
      }
    },
  });
  session.attachView(view, scheduleCrdtAttach, updateMentionMenu);
  if (mountedEditorDom) {
    host.appendChild(mountedEditorDom);
  }
  viewRef.current = view;
  syncedProgramsRef.current = propsRef.current.programs;
  syncedReferenceTargetsRef.current = referenceTargetsRef.current;
  syncedInlineEmbedsRef.current = propsRef.current.inlineEmbeds;
  syncedCollabCursorRef.current = propsRef.current.collaborativeCursor;
  syncedCollabSelectionsRef.current = propsRef.current.collaborativeSelections;
  syncedExternalCursorsRef.current = propsRef.current.externalCursors;
  syncedExternalBodyRef.current = propsRef.current.initialBody;
  if (
    !isPersistentEdit()
    || propsRef.current.autoFocus !== false
    || Boolean(propsRef.current.commentAnchors?.length)
    || Boolean(propsRef.current.focusRequest)
  ) {
    setEditorView(view);
  }
  const unregisterLiveView = registerLiveBlockEditorView(view.dom, view);

  (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = createMarkdownBlockComposerField({
    view,
    onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
    onFocusEndWithoutCompletion: () => {
      if (propsRef.current.completion?.enabled) {
        completionRef.current.dismissCompletion();
        completionRef.current.setCursor(-1);
      }
      setMentionQuery(null);
    },
  });
  completionFieldRef.current = createTextblockCompletionField({
    view,
    isDisabled: () => false,
    onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
  });

  applyExternalDraftRef.current = (nextBlockText, nextCursor, baseBlockText) => {
    if (view.isDestroyed) return null;
    const snap = activeTextblockSnapshot(view.state);
    if (!snap) return null;
    const planned = planTextblockCompletionEdit({ snap, nextBlockText, nextCursor, baseBlockText });
    if (planned.kind !== "apply") {
      return { blockText: snap.text, fullMarkdown: editableMarkdownOf(view.state.doc), allowSlash: snap.isFirstTopLevelBlock };
    }
    const tr = sealKernelTransaction(view.state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo));
    if (planned.targetCaretPos !== null) {
      const clamped = Math.max(0, Math.min(planned.targetCaretPos, tr.doc.content.size));
      tr.setSelection(TextSelection.near(tr.doc.resolve(clamped)));
    }
    tr.setMeta("liveBlockExternal", true);
    view.dispatch(tr);
    view.focus();
    const updatedSnap = activeTextblockSnapshot(view.state);
    activeCompletionBlockRef.current = updatedSnap;
    const fullMarkdown = editableMarkdownOf(view.state.doc);
    return { blockText: updatedSnap?.text ?? nextBlockText, fullMarkdown, allowSlash: updatedSnap?.isFirstTopLevelBlock ?? snap.isFirstTopLevelBlock };
  };

  applyMentionRef.current = (candidate: InlineMentionCandidate) => {
    if (!mentionQueryRef.current || view.isDestroyed) return;
    const insertText = `@${candidate.token} `;
    const result = dispatchPinnedCompletionFromLiveAnchor(view, insertText);
    setMentionQuery(null);
    view.focus();
    if (result.allowed) scheduleAutoCommit();
  };

  restoreTableScrollOffsets(view.dom, propsRef.current.initialTableScrollOffsets);
  session.tcbDomEnvelope = attachTcbDomInputEnvelope(view.dom, {
    readAuthoritativeText: () => (view.isDestroyed ? "" : view.state.doc.textContent),
    applyTrustedInsert: (from, to, text, txToken) => {
      if (view.isDestroyed || text.length === 0) return;
      // Dedup is enforced by transaction identity (`txToken`) inside `attachTcbDomInputEnvelope`,
      // NEVER by peeking at adjacent characters (so inserting a duplicate "字" at `a|字z` produces `a字字z`).
      const selFrom = view.state.selection.from;
      const pmFrom = from === to && flatTextOffsetOfProseMirrorPos(view.state.doc, selFrom) === from
        ? selFrom
        : proseMirrorPosOfFlatTextOffset(view.state.doc, from, from < to);
      const pmTo = to === from
        ? pmFrom
        : Math.max(pmFrom, proseMirrorPosOfFlatTextOffset(view.state.doc, to, false));
      view.dispatch(
        sealKernelTransaction(
          view.state.tr.insertText(text, pmFrom, pmTo),
          { txToken },
        ),
      );
    },
    applyHistoryIntent: (dir) => {
      if (dir === "undo") runUndo();
      else runRedo();
    },
    reconcileDomFromAuthoritative: () => {
      if (view.isDestroyed) return;
      // Force ProseMirror to re-sync DOM from authoritative `view.state.doc` without altering doc state.
      view.updateState(view.state);
    },
    onNativeImeCommit: () => {
      // Flush the extension outbox before a quick tab close, without cutting
      // short a new composition or a still-active ProseMirror edit.
      if (!view.isDestroyed && !view.composing && !imeGuard.isComposing()) {
        if (propsRef.current.onConfirmedDraftChange) imeGuard.settleNow(view);
        session.crdtSession?.flushPendingIfReady();
      }
    },
    onImeEffect: (effect) => {
      if (effect.kind === "emit_authored_insert" && !view.isDestroyed) {
        scheduleAutoCommit();
      }
    },
  });
  if (propsRef.current.programs?.length) {
    view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
  }
  if (!staticInitialSelection) {
    const initialSelection = resolveInitialSelection(view, propsRef.current.initialCaret);
    view.dispatch(view.state.tr.setSelection(initialSelection).setMeta("liveBlockInit", true));
  }
  const focusEditorView = () => {
    const preventScroll = channelEditFocusPreventScroll(
      propsRef.current.mode === "edit",
      propsRef.current.initialCaret?.kind === "coords"
        || (propsRef.current.initialCaret?.kind === "offset"
          && typeof propsRef.current.initialCaret.anchorViewportTop === "number"),
    );
    if (preventScroll) {
      view.dom.focus({ preventScroll: true });
    }
    view.focus();
  };
  const alignAnchoredCaretViewportTop = () => {
    const caret = propsRef.current.initialCaret;
    if (caret?.kind !== "offset" || typeof caret.anchorViewportTop !== "number") return;
    const scrollHost = view.dom.closest<HTMLElement>(".app-message-timeline, [data-virtuoso-scroller]");
    if (!scrollHost) return;
    try {
      const landed = view.coordsAtPos(view.state.selection.from);
      const residualDelta = landed.top - caret.anchorViewportTop;
      if (Math.abs(residualDelta) >= 0.5 && Math.abs(residualDelta) < 2000) {
        scrollHost.scrollTop = Math.max(0, scrollHost.scrollTop + residualDelta);
      }
    } catch {
      // Ignore coordsAtPos errors on detached/mocked DOM nodes.
    }
  };
  let focusRaf = 0;
  // A delayed insert mount can finish after the user started editing a
  // placed page or a title. Leave that editor's focus and selection intact.
  const focused = view.dom.ownerDocument.activeElement;
  const editingElsewhere = propsRef.current.mode === "insert"
    && focused instanceof HTMLElement
    && focused !== view.dom
    && (focused.isContentEditable || focused.matches("input, textarea, select"));
  if (propsRef.current.autoFocus !== false && !editingElsewhere) {
    focusEditorView();
    recommitFocusedSelection(view.dom);
    alignAnchoredCaretViewportTop();
    focusRaf = window.requestAnimationFrame(() => {
      focusRaf = 0;
      if (session.dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
      const active = document.activeElement;
      if (
        !active
        || active === document.body
        || active === document.documentElement
        || (propsRef.current.mode === "insert" && active instanceof HTMLButtonElement)
      ) {
        focusEditorView();
        recommitFocusedSelection(view.dom);
      }
    });
  }
  if (propsRef.current.completion?.enabled) {
    // Opening an existing block in edit mode (including post-pause promotion
    // from insert -> edit) must never spontaneously pop open `@` completion.
    if (propsRef.current.mode === "insert") {
      syncCompletionBlock(view);
    } else {
      activeCompletionBlockRef.current = null;
      completionRef.current.setCursor(-1);
    }
  }
  if (propsRef.current.initialFiles?.length) {
    uploadFiles(propsRef.current.initialFiles);
  }
  if (session.hasUserDocChange) {
    scheduleAutoCommit();
  }

  const bindCrdtEvents = () => {
    if (!session.crdtSession || session.crdtUnsubscribe) return;
    view.dom.dataset.liveBlockCrdt = session.crdtAttached
      ? "active"
      : session.crdtSession.fallback
        ? "fallback"
        : "connecting";
    session.crdtUnsubscribe = session.crdtSession.on((event) => {
      if (session.dismissed || view.isDestroyed) return;
      if (event.type === "synced") {
        const syncedAction = resolveLiveBlockCrdtSyncedAction({
          crdtAttached: session.crdtAttached,
          hasUserDocChange: session.hasUserDocChange,
        });
        if (syncedAction === "attach") {
          scheduleCrdtAttach();
        } else if (!session.resumeConfirmation(view.state.doc) && syncedAction === "recommit") {
          session.hasUserDocChange = true;
          scheduleAutoCommit();
        }
        return;
      }
      if (event.type === "fallback" || event.type === "closed") session.cancelConfirmation();
      if (event.type === "fallback") {
        const wasAttached = session.crdtAttached;
        session.crdtFallback = true;
        session.pendingCrdtAttach = false;
        if (wasAttached && !view.isDestroyed) {
          const preservedDoc = view.state.doc;
          const { from, to } = view.state.selection;
          session.crdtAttached = false;
          const baseState = EditorState.create({
            schema: pageSchema,
            doc: preservedDoc,
            selection: TextSelection.create(
              preservedDoc,
              Math.max(0, Math.min(from, preservedDoc.content.size)),
              Math.max(0, Math.min(to, preservedDoc.content.size)),
            ),
            plugins: buildBasePlugins(),
          });
          view.updateState(baseState);
          bumpEditorStateVersion();
          if (propsRef.current.programs?.length) {
            view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
          }
        }
        // Includes a first append waiting for the initial socket handshake.
        // Only local input may schedule a write after a fallback.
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
            setCommitError(null);
            session.crdtFallback = false;
            queueMicrotask(() => session.ensureCrdtSession());
          }
        }
        return;
      }
      if (event.type === "committed") {
        const currentMd = currentMarkdown();
        const prevConfirmedBody = session.lastConfirmedServerBody;
        const isStalePreHttpCommit =
          session.hasLocalHttpCommit
          && !session.hasReceivedPostCommitSync
          && event.body.trim() !== prevConfirmedBody.trim();
        const isStaleCommitNotice =
          isStalePreHttpCommit
          || (
            !session.hasUserDocChange
            && event.body.trim() !== currentMd.trim()
            && session.baselineMarkdown.trim() === currentMd.trim()
          );
        if (!isStaleCommitNotice) {
          session.lastConfirmedServerBody = event.body;
          if (!session.hasUserDocChange) {
            const alreadyLandedAll = pendingBlockCommands(session.baselineMarkdown, currentMd).length === 0;
            const stalePauseAck = alreadyLandedAll && pendingBlockCommands(event.body, currentMd).length > 0;
            if (!stalePauseAck) landBaseline(event.body);
          }
        }
        if (!session.crdtAttached && session.pendingCrdtAttach) {
          if (!session.hasLocalHttpCommit || event.body.trim() === prevConfirmedBody.trim()) {
            session.hasReceivedPostCommitSync = true;
          }
          scheduleCrdtAttach();
        }
        propsRef.current.crdtSession?.onCommitted?.(event.body, event.entityVersion);
        return;
      }
      if (event.type === "external_sync") {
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
          if (!session.hasLocalHttpCommit || syncedFragmentMd.trim() === session.lastConfirmedServerBody.trim()) {
            session.hasReceivedPostCommitSync = true;
          }
          if (session.pendingCrdtAttach) {
            scheduleCrdtAttach();
          }
        }
        propsRef.current.crdtSession?.onExternalSync?.({
          entityVersion: event.entityVersion,
          authorLabel: event.authorLabel,
          hadConflict: event.hadConflict,
        });
        return;
      }
      if (event.type === "closed") {
        const accessError = documentAccessError(event.reason);
        if (accessError) {
          // Preserve the local draft for copying but never retry as a legacy write.
          session.dismissed = true;
          clearTimers();
          writeLoop.stop();
          view.setProps({ editable: () => false });
          view.dom.dataset.liveBlockCrdt = "read-only";
          setCommitError(plainLiveBlockCommitError(accessError.message));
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
      if (event.type === "flush_confirmed") {
        if (event.opId === session.inlineFlushId) {
          if (session.inFlightFlushMd !== null) {
            landBaseline(session.inFlightFlushMd);
            session.inFlightFlushMd = null;
          }
          retryCommitRef.current = null;
          setCommitError(current => current?.flushId === event.opId ? null : current);
        }
        if (session.hasUserDocChange) scheduleAutoCommit();
        return;
      }
      if (event.type === "error") {
        if (event.opId && event.opId !== session.inlineFlushId) return;
        session.inFlightFlushMd = null;
        if (!session.crdtAttached) {
          session.crdtFallback = true;
          view.dom.dataset.liveBlockCrdt = "fallback";
          if (session.hasUserDocChange) scheduleAutoCommit();
        } else {
          // Roll back dirty state so subsequent blur / Cmd+Enter / Retry never plans "noop".
          session.hasUserDocChange = true;
          retryCommitRef.current = () => {
            if (session.dismissed || view.isDestroyed) return;
            session.hasUserDocChange = true;
            void commitIfDirty("pause", false);
          };
          const baseErr = plainLiveBlockCommitError(event.message);
          setCommitError(baseErr
            ? { ...baseErr, retryable: true, ...(event.opId ? { flushId: event.opId } : {}) }
            : null);
        }
      }
    });
    if (!session.crdtAttached && !session.crdtFallback && session.crdtSession.synced) {
      scheduleCrdtAttach();
    }
  };

  session.ensureCrdtSession = () => {
    if (session.dismissed || view.isDestroyed) return;
    if (!session.crdtSession) {
      acquireCrdtSession();
    }
    if (session.crdtSession?.fallback) session.crdtFallback = true;
    bindCrdtEvents();
  };

  session.detachCrdtIfIdle = () => {
    if (!isPersistentEdit() || view.isDestroyed || !session.crdtSession) return;
    if (view.hasFocus() || session.hasUserDocChange || writeLoop.isInFlight()) return;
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
      const preservedDoc = view.state.doc;
      session.crdtAttached = false;
      const baseState = EditorState.create({
        schema: pageSchema,
        doc: preservedDoc,
        plugins: buildBasePlugins(),
      });
      view.updateState(baseState);
      bumpEditorStateVersion();
      if (propsRef.current.programs?.length) {
        view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs)));
      }
    }
    session.pendingCrdtAttach = false;
    session.crdtFallback = false;
    delete view.dom.dataset.liveBlockCrdt;
    const sessionToRelease = session.crdtSession;
    session.crdtSession = null;
    sessionToRelease.bindComposingGate(null);
    sessionToRelease.bindInboundDeferGate(null);
    const shouldDrainFlush = session.flushedBeforeDestroy || sessionToRelease.hasPendingFlush;
    if (
      crdtPoolRef
      && crdtChannelId
      && crdtBlockId
      && crdtToken
      && sessionToRelease.canPark()
    ) {
      crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, sessionToRelease, {
        drainFlush: shouldDrainFlush,
      });
    } else {
      if (crdtPoolRef && crdtChannelId && crdtBlockId !== null) {
        crdtPoolRef.evict(crdtChannelId, crdtBlockId, { drainFlush: shouldDrainFlush });
      }
      sessionToRelease.destroy({ drainFlush: shouldDrainFlush });
    }
  };

  const composerFocus = propsRef.current.focusComposerRef;
  if (composerFocus) {
    composerFocus.current = () => {
      if (!view.hasFocus() && !isImeBusy()) focusEditorAtRef.current({ kind: "end" });
    };
  }
  focusEditorAtRef.current = (caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => {
    if (session.dismissed || view.isDestroyed) return;
    if (bodyOverride !== undefined && !session.crdtAttached) {
      const nextDoc = buildInitialDoc(bodyOverride);
      const nextMd = editableMarkdownOf(nextDoc);
      const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
      if (diffTr) {
        diffTr.setMeta("liveBlockSync", true);
        diffTr.setMeta("liveBlockExternal", true);
        view.dispatch(sealKernelTransaction(diffTr));
      }
      const resolvedBase = baselineBody !== undefined ? editableMarkdownOf(buildInitialDoc(baselineBody)) : nextMd;
      landBaseline(resolvedBase);
      session.lastConfirmedServerBody = resolvedBase;
      session.preHttpCommitServerBody = resolvedBase;
      session.hasUserDocChange = nextMd.trim() !== resolvedBase.trim();
      setDraftText(nextMd);
      setIsEmptyDoc(nextMd.trim().length === 0);
    }
    const targetSel = resolveInitialSelection(view, caret);
    view.dispatch(view.state.tr.setSelection(targetSel).setMeta("liveBlockInit", true));
    view.dom.focus({ preventScroll: true });
    view.focus();
    recommitFocusedSelection(view.dom);
    session.ensureCrdtSession();
  };

  syncExternalBodyRef.current = (nextBody: string): boolean => {
    if (!isPersistentEdit() || session.dismissed || view.isDestroyed) return false;
    if (view.hasFocus() || session.hasUserDocChange || session.crdtAttached || writeLoop.isInFlight()) return false;
    const nextDoc = buildInitialDoc(nextBody, docCacheRef.current);
    const nextMd = editableMarkdownOf(nextDoc);
    const currentMd = editableMarkdownOf(view.state.doc);
    if (nextMd === currentMd && nextDoc.eq(view.state.doc)) return true;
    const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
    if (diffTr) {
      diffTr.setMeta("liveBlockIdleRefresh", true);
      diffTr.setMeta("liveBlockSync", true);
      diffTr.setMeta("liveBlockExternal", true);
      view.dispatch(sealKernelTransaction(diffTr));
    }
    landBaseline(nextMd);
    session.lastConfirmedServerBody = nextMd;
    session.preHttpCommitServerBody = nextMd;
    setDraftText(nextMd);
    setIsEmptyDoc(nextMd.trim().length === 0);
    return true;
  };

  if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
    if (!propsRef.current.suppressChannelPresence && (!isPersistentEdit() || propsRef.current.autoFocus !== false)) {
      session.reportedEditingCursor = true;
      reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
    }
    if (session.crdtSession) {
      bindCrdtEvents();
    }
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
    if (uploadingCountRef.current === 0 && session.hasUserDocChange) {
      scheduleAutoCommit();
    }
  });
  if (
    !propsRef.current.suppressChannelPresence
    && (
      isPersistentEdit()
        ? (propsRef.current.autoFocus !== false || session.hasUserDocChange)
        : (propsRef.current.mode === "edit" || session.hasUserDocChange || currentMarkdown().trim().length > 0)
    )
  ) {
    emitDraft(true, true);
    ensureKeepaliveTimer();
  }

  return {
    unsubscribeAttachmentPicker,
    activePendingUploads, activeCommittedAttachmentsByPlace, uploadHandle, liveUploadHandle,
    unregisterLiveView,
    // CRDT may attach or detach after mounting. Read the live handles at teardown.
    readViewResources: () => ({ focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken }),
  };
}
