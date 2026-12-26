"use client";

import {
  activatesDocumentLink, isDirectOpenDocumentLink, isExternalDocumentLinkProtocol,
  reserveLinkPress, resolveDocumentLinkHref,
} from "../document/document-link";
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
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./document-prose-typography";
import {
  viewBuildInvocationScopeKey, viewCanMountCrdtFrameZero, viewDefaultUploadName, viewPlanAnchoredCaretScroll,
  viewPlanBackspaceGuard, viewPlanClickLink, viewPlanCrdtClosedAction, viewPlanCrdtCommittedEvent,
  viewPlanCrdtErrorEvent, viewPlanCrdtExternalSyncEvent, viewPlanCrdtFallbackEvent, viewPlanCrdtFlushConfirmed,
  viewPlanCrdtScheduleGuard, viewPlanCrdtUserDisplayName, viewPlanDetachCrdtIdle, viewPlanDispatchDocChange,
  viewPlanDispatchSelection, viewPlanEscapeKey, viewPlanInitialDraftEmit, viewPlanInlineAttachmentSync,
  viewPlanKeyDown, viewPlanLandCommandOnEnter, viewPlanMentionMenuRoute, viewPlanMountFocus,
  viewPlanUploadComplete, viewPlanVerticalNavIndex, viewShouldPasteTransferFiles,
} from "#mbt/editor_bridge_models";

export { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS };

class LiveBlockDOMParser extends ProseMirrorDOMParser {
  override parse(dom: Node, options: ParseOptions = {}) {
    return super.parse(dom, options.preserveWhitespace === true ? { ...options, preserveWhitespace: "full" } : options);
  }
}

const liveBlockDOMParser = new LiveBlockDOMParser(pageSchema, ProseMirrorDOMParser.fromSchema(pageSchema).rules);

// Blurring an empty tail can remount it while the reader tabs through a Flow row.
// A pointer click on a channel may still hand focus to the newly opened editor.
function hasFlowRowKeyboardFocus(element: Element | null) {
  return element?.matches("[data-channel-row-id] button:focus-visible") ?? false;
}

export function mountLiveBlockView(bindings: LiveBlockBindings, session: LiveBlockSession) {
  const {
    pendingUploadsRef, committedAttachmentsByPlaceRef, setInlineImageIds, removeInlineImageBySrcRef,
    propsRef, setCommitError, retryCommitRef, uploadingCountRef, setPendingUploads, refreshImageViews,
    knownUploadedImagesRef, attachedFilesRef, setAttachedFiles, uploadFilesRef, handleAttachButtonClickRef,
    activeCompletionBlockRef, completionRef, updateCompletionDraft, completionFieldRef, anyCompletionPopoverOpenRef,
    syncCaretRectRef, setMentionQuery, setMentionIndex, armedDeleteRef, invocationSpanActionsRef, mentionOpenRef,
    filteredMentionsRef, mentionIndexRef, applyMentionRef, setArmedDeleteState, decorationInputsRef, viewRef,
    invocationScopeRef, localLandedAtRef, invocationPortals, mentionFacePortals, commandActionsRef, wrapRef,
    referenceTargetsRef, collabCursorRegistry, setIsEmptyDoc, setDraftText, authUserRef, setLandedDraft,
    imageResolverRef, imageViewsRef, attachmentPortals, commentDecorationsRef, setEditorFocused, setEditorView,
    bumpEditorStateVersion, reportHumanCursorRef, syncSelectionBarRef, setSelectionBar, setTableToolbarPos,
    localCursorSyncRef, notifyCommentDocChangedRef, cancelPendingUpload, updatePicks, picksRef, syncedProgramsRef,
    syncedReferenceTargetsRef, syncedInlineEmbedsRef, syncedCollabCursorRef, syncedCollabSelectionsRef,
    syncedExternalCursorsRef, syncedExternalBodyRef, applyExternalDraftRef, mentionQueryRef, focusEditorAtRef,
    syncExternalBodyRef, docCacheRef, readerLocaleRef,
  } = bindings;
  const {
    history, initialDoc, initialOpenBody, host, imeGuard, scheduleAutoCommit, isImeBusy, writeLoop, commitIfDirty,
    currentMarkdown, insertStagedAppendAtEnd, clearTimers, emitDraft, isPersistentEdit, settlePersistentIdle,
    releaseBoundOwnership, commandMarkdown, dropPendingCommands, cancelAndRevertIfBuffered, escapeEditing,
    landBaseline, canPublishDraft, ensureStagedAppendAnchor, attachActiveWindowListeners, ensureKeepaliveTimer,
    isInsideEditorSurface, scheduleBlurCommit,
  } = session;
  const activePendingUploads = pendingUploadsRef.current;
  const activeCommittedAttachmentsByPlace = committedAttachmentsByPlaceRef.current;

  const findImagePosBySrc = (src: string, at?: number): { pos: number; node: DocNode } | null => {
    if (view.isDestroyed) return null;
    let found: { pos: number; node: DocNode } | null = null;
    view.state.doc.descendants((node, pos) => {
      if (found) return false;
      if ((at === undefined || pos === at) && node.type.name === "image" && node.attrs.src === src) { found = { pos, node }; return false; }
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
    if (at === undefined) tr.setMeta("liveBlockSync", true);
    view.dispatch(sealKernelTransaction(tr));
    updateInlineImageIds(view.state.doc);
  };
  removeInlineImageBySrcRef.current = removeInlineImageBySrc;

  const insertInlineMediaAtCaret = (items: ReadonlyArray<{ src: string; alt: string }>, at: number | null = null, focusAfter = true) => {
    if (view.isDestroyed || items.length === 0) return;
    const tr = buildLiveBlockMediaInsertTransaction(view.state, items, at);
    if (!tr) return;
    view.dispatch(sealKernelTransaction(tr.scrollIntoView()));
    updateInlineImageIds(view.state.doc);
    if (focusAfter && !view.isDestroyed && view.editable) {
      if (!view.hasFocus()) { view.dom.focus({ preventScroll: true }); view.focus(); }
      recommitFocusedSelection(view.dom);
      localCursorSyncRef.current?.();
    }
  };

  const selectionOrder = new WeakMap<ChannelAttachment, number>();
  let nextSelection = 0;
  const bySelection = (a: ChannelAttachment, b: ChannelAttachment) => (selectionOrder.get(a) ?? -1) - (selectionOrder.get(b) ?? -1);
  let onUploadsDrained: () => void = () => {};

  const uploadFiles = (files: readonly File[], at: number | null = null) => {
    const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
    if (!uploader || files.length === 0) return;
    setCommitError(null);
    const entries = files.map((file) => {
      const kind = detectLiveMediaKind(file);
      const pending: PendingLiveUpload = {
        id: crypto.randomUUID(), name: viewDefaultUploadName(file.name ?? "", kind), kind,
        previewUrl: kind === "video" || kind === "image" ? URL.createObjectURL(file) : null,
        status: "preparing", progress: 0, controller: new AbortController(), request: null,
      };
      pendingUploadsRef.current.set(pending.id, pending);
      return { file, pending };
    });
    uploadingCountRef.current = pendingUploadsRef.current.size;
    setPendingUploads((prev) => [...prev, ...entries.map((item) => item.pending)]);
    const mediaPlaceholders = entries.filter(({ pending }) => pending.kind === "image" || pending.kind === "video").map(({ pending }) => ({ src: `attachment:${pending.id}`, alt: pending.name }));
    if (mediaPlaceholders.length > 0 && !view.isDestroyed) insertInlineMediaAtCaret(mediaPlaceholders, at);

    for (const { file, pending } of entries) {
      const order = nextSelection++;
      const updatePending = (patch: Partial<Pick<PendingLiveUpload, "status" | "progress" | "width" | "height">>) => {
        const live = pendingUploadsRef.current.get(pending.id);
        if (!live || live.controller.signal.aborted || session.dismissed) return;
        const next: PendingLiveUpload = { ...live, ...patch };
        pendingUploadsRef.current.set(pending.id, next);
        if (next.kind === "file") setPendingUploads((prev) => prev.map((i) => (i.id === pending.id ? next : i)));
        else refreshImageViews();
      };
      const finishPending = (keepPreviewUrl = false) => {
        const existing = pendingUploadsRef.current.get(pending.id);
        if (!existing) return false;
        pendingUploadsRef.current.delete(pending.id);
        uploadingCountRef.current = pendingUploadsRef.current.size;
        if (existing.previewUrl && liveMediaCanRevokeLocalUrl(keepPreviewUrl, false)) URL.revokeObjectURL(existing.previewUrl);
        setPendingUploads((prev) => prev.filter((i) => i.id !== pending.id));
        if (uploadingCountRef.current === 0 && !keepPreviewUrl) onUploadsDrained();
        return true;
      };
      void uploader(file, {
        signal: pending.controller.signal,
        onProgress: ({ status, progress }) => updatePending({ status, progress }),
        onRequest: (request) => { const live = pendingUploadsRef.current.get(pending.id); if (!live || live.controller.signal.aborted || session.dismissed) return false; live.request = request; },
      }).then((uploaded) => {
        const pendingLive = pendingUploadsRef.current.get(pending.id);
        const plan = viewPlanUploadComplete(Boolean(pendingLive), Boolean(uploaded), pending.controller.signal.aborted, session.dismissed, pending.kind, Boolean(pendingLive?.previewUrl), pendingLive?.previewUrl ?? "", uploaded?.url ?? "");
        if (plan.should_remove_inline) removeInlineImageBySrc(`attachment:${pending.id}`);
        const wasActive = finishPending(plan.reuse_preview_url);
        if (!wasActive || pending.controller.signal.aborted || session.dismissed) { if (uploaded?.url) URL.revokeObjectURL(uploaded.url); return; }
        if (!uploaded) { setCommitError(plainLiveBlockCommitError(`Couldn't upload ${file.name || "file"}.`)); return; }
        let mergedUploaded: ChannelAttachment = uploaded;
        if (plan.reuse_preview_url && pendingLive?.previewUrl) {
          if (plan.revoke_uploaded_blob && uploaded.url) URL.revokeObjectURL(uploaded.url);
          mergedUploaded = { ...uploaded, url: pendingLive.previewUrl, ...(uploaded.width === undefined && pendingLive.width !== undefined ? { width: pendingLive.width } : {}), ...(uploaded.height === undefined && pendingLive.height !== undefined ? { height: pendingLive.height } : {}) };
        }
        const uploadedKind = detectLiveMediaKind(mergedUploaded);
        const ref = propsRef.current.crdtSession && documentFileReference(mergedUploaded);
        if (uploadedKind === "image" || uploadedKind === "video") knownUploadedImagesRef.current.set(mergedUploaded.id, mergedUploaded);
        selectionOrder.set(mergedUploaded, order);
        const nextAttached = [...attachedFilesRef.current, mergedUploaded].sort(bySelection);
        attachedFilesRef.current = nextAttached; setAttachedFiles(nextAttached);
        if ((uploadedKind === "image" || uploadedKind === "video") && !view.isDestroyed) {
          const found = findImagePosBySrc(`attachment:${pending.id}`);
          const alt = mergedUploaded.name || found?.node.attrs.alt || plan.fallback_alt;
          if (found) {
            view.dispatch(sealKernelTransaction(view.state.tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, src: ref || `attachment:${mergedUploaded.id}`, alt }).setMeta("liveBlockSync", true)));
            updateInlineImageIds(view.state.doc);
          } else { insertInlineMediaAtCaret([{ src: ref || `attachment:${mergedUploaded.id}`, alt }], null, view.hasFocus()); }
        } else if (ref && !view.isDestroyed) {
          const label = pageSchema.text(mergedUploaded.name || "Download", [pageSchema.marks.link.create({ href: ref })]);
          view.dispatch(sealKernelTransaction(view.state.tr.replaceSelectionWith(pageSchema.nodes.paragraph.create(null, label), false).scrollIntoView()));
        }
        session.hasUserDocChange = true; scheduleAutoCommit();
      }, (error: unknown) => {
        removeInlineImageBySrc(`attachment:${pending.id}`);
        const wasActive = finishPending(false);
        if (!wasActive || pending.controller.signal.aborted || session.dismissed || (error instanceof DOMException && error.name === "AbortError")) return;
        const described = describeError(error, "Couldn't upload the file");
        setCommitError(described ? {
          text: described.message, retryable: described.retryable, requiresSignIn: Boolean(described.requiresSignIn),
          ...(described.reference ? { reference: described.reference } : {}), ...(described.report ? { report: described.report } : {}),
          canRetryCommit: false, failedAccountId: authUserRef.current?.id ?? null, failedAccessToken: bindings.authAccessTokenRef.current ?? null,
        } : plainLiveBlockCommitError("Couldn't upload the file."));
      });
    }
  };
  uploadFilesRef.current = uploadFiles;
  const uploadHandle = propsRef.current.uploadHandleRef;
  const liveUploadHandle: LiveBlockUploadHandle = { uploadFiles, openPicker: () => handleAttachButtonClickRef.current() };
  if (uploadHandle) uploadHandle.current = liveUploadHandle;

  const syncCompletionBlock = (targetView: EditorView) => {
    const snap = activeTextblockSnapshot(targetView.state);
    activeCompletionBlockRef.current = snap;
    if (!snap) { if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1); return; }
    updateCompletionDraft(snap.text, snap.isFirstTopLevelBlock);
    if (completionFieldRef.current) completionRef.current.syncCursor(completionFieldRef.current);
  };

  const updateMentionMenu = (targetView: EditorView = view) => {
    const { selection, doc } = targetView.state;
    const enabled = Boolean(propsRef.current.completion?.enabled);
    const route = viewPlanMentionMenuRoute(
      enabled, isImeBusy(targetView), selection.empty, enabled && selection.empty ? isLiveBlockCodeSelection(targetView.state) : false,
      anyCompletionPopoverOpenRef.current, completionRef.current.isCompletionOpen, enabled && selection.empty ? textblockMayActivateCompletion(targetView.state) : false,
    );
    if (route === "skip") return;
    if (route === "clear_completion") { activeCompletionBlockRef.current = null; if (completionRef.current.cursor !== -1) completionRef.current.setCursor(-1); return; }
    if (route === "sync_completion") { syncCompletionBlock(targetView); if (anyCompletionPopoverOpenRef.current) syncCaretRectRef.current(); return; }
    if (route === "clear_mention") { setMentionQuery(null); clearTokenAnchor(targetView); return; }
    const found = detectActiveMentionQuery(doc, selection.from);
    setMentionQuery(found);
    if (found) { pinTokenAnchor(targetView, found.from, found.to, `@${found.query}`); setMentionIndex(0); syncCaretRectRef.current(); }
    else clearTokenAnchor(targetView);
  };

  const restoreSnapshot = (snap: DocSnapshot | undefined): boolean => {
    if (!snap) return true;
    const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, snap.doc.content);
    const maxPos = tr.doc.content.size;
    view.dispatch(sealKernelTransaction(tr.setSelection(TextSelection.create(tr.doc, Math.min(snap.from, maxPos), Math.min(snap.to, maxPos))).setMeta("liveBlockUndo", true)));
    return true;
  };
  const confirmEmptyInsert = () => propsRef.current.mode === "insert" && session.boundBlockId === null && currentMarkdown().trim().length === 0 && Boolean(propsRef.current.onEmptyEnter?.());
  const confirmOnEnter = (): boolean => {
    if (armedDeleteRef.current) { invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key); return true; }
    if (mentionOpenRef.current) { const picked = filteredMentionsRef.current[mentionIndexRef.current]; if (picked) { applyMentionRef.current(picked); return true; } }
    return landCommandOnEnter() || confirmEmptyInsert();
  };
  const landCommandOnEnter = (): boolean => {
    const { state } = view; const commands = commandStateOf(state); const text = editableMarkdownOf(state.doc);
    const holds = (commands.inline.length > 0 || commands.hasDeletedCommand) && caretLineHoldsEditingCommand(caretLineOf(state), commands.inline, (o) => proseMirrorPosOfMarkdownOffset(state.doc, o, text), commands.hasDeletedCommand);
    const plan = viewPlanLandCommandOnEnter(commands.inline.length, commands.hasDeletedCommand, holds, writeLoop.isInFlight(), writeLoop.queuedShortcutBody() ?? "", text.trim(), propsRef.current.mode, session.boundBlockId !== null, propsRef.current.onEditBoundBlock !== undefined);
    if (!plan.should_commit) return false;
    if (commitIfDirty("shortcut", plan.sends_message)) { if (propsRef.current.completion?.enabled) completionRef.current.dismissCompletion(); return true; }
    return session.awaitingConfirmationSync || hasIncompleteAgentDeclaration(text) || writeLoop.isInFlight();
  };
  const handleSplitEnter = (): boolean => {
    if (isImeBusy()) return false;
    if (propsRef.current.stagedAppendMarkdown && view.state.selection.empty && view.state.selection.from >= Selection.atEnd(view.state.doc).from && insertStagedAppendAtEnd(view, "")) { scheduleAutoCommit(); return true; }
    return chainCommands(splitListItem(pageSchema.nodes.list_item), splitBlock)(view.state, (tr) => view.dispatch(sealKernelTransaction(tr)), view);
  };
  const handleAdjacentInvocationDelete = (direction: "backward" | "forward"): boolean => {
    if (armedDeleteRef.current) { invocationSpanActionsRef.current.onConfirmDelete(armedDeleteRef.current.key); return true; }
    const { selection, doc } = view.state;
    if (!selection.empty || !decoCache || decoCache.doc !== doc || decoCache.invocationSpans.length === 0) return false;
    const adjacent = adjacentInvocationSpanForDelete(decoCache.invocationSpans, selection.from, direction);
    if (!adjacent) return false;
    setArmedDeleteState({ key: adjacent.key, byKeyboard: true }); return true;
  };
  const handleBackspace = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("backward")) return true;
    const { selection, doc } = view.state;
    if (!selection.empty || selection.from > Selection.atStart(doc).from || !propsRef.current.onMergeWithPrevious) return false;
    if (viewPlanBackspaceGuard(propsRef.current.mode, writeLoop.isInFlight(), uploadingCountRef.current, attachedFilesRef.current.length)) return true;
    const md = propsRef.current.mode === "insert" && currentMarkdown().trim().length === 0 ? "" : currentMarkdown();
    if (!propsRef.current.onMergeWithPrevious(md, session.boundBlockId ?? undefined)) return false;
    session.skipParkOnUnmount = true; session.dismissed = true; clearTimers(); emitDraft(false, true); return true;
  };
  const handleDelete = (): boolean => {
    if (isImeBusy()) return false;
    if (handleAdjacentInvocationDelete("forward")) return true;
    const { selection, doc } = view.state;
    if (!selection.empty || selection.to < Selection.atEnd(doc).to || !propsRef.current.onMergeWithNext || !propsRef.current.onMergeWithNext(currentMarkdown())) return false;
    if (!isPersistentEdit()) session.dismissed = true;
    clearTimers(); emitDraft(false, true); return true;
  };
  const handleSelectAll = (): boolean => {
    if (isImeBusy()) return false;
    const { state } = view;
    if (!isFullBlockSelected(state)) { view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, Selection.atStart(state.doc).from, Selection.atEnd(state.doc).to))); return true; }
    if (!propsRef.current.onSelectAllDocument?.()) return true;
    commitIfDirty("navigate", false);
    if (isPersistentEdit()) settlePersistentIdle(true); else { session.dismissed = true; clearTimers(); emitDraft(false, true); releaseBoundOwnership(); }
    return true;
  };
  const navigateAcrossBoundary = (direction: "up" | "down", goalX: number): boolean => {
    if (!propsRef.current.onNavigateAdjacent) return false;
    const md = currentMarkdown();
    const hasUnsentWork = md.trim().length > 0 || attachedFilesRef.current.length > 0 || uploadingCountRef.current > 0;
    if (hasUnsentWork && (uploadingCountRef.current > 0 || isImeBusy())) return false;
    if (hasUnsentWork) commitIfDirty("navigate", false);
    if (!propsRef.current.onNavigateAdjacent(direction, goalX, md)) return false;
    if (!hasUnsentWork) commitIfDirty("navigate", false);
    if (isPersistentEdit()) settlePersistentIdle(false); else { session.dismissed = true; clearTimers(); emitDraft(false, true); releaseBoundOwnership(); }
    return true;
  };
  const handleVerticalNav = (direction: "up" | "down"): boolean => {
    if (isImeBusy()) return false;
    if (mentionOpenRef.current && filteredMentionsRef.current.length > 0) { const c = filteredMentionsRef.current.length; setMentionIndex((i) => viewPlanVerticalNavIndex(i, c, direction === "down")); return true; }
    if (!propsRef.current.onNavigateAdjacent || !isAtVisualBoundary(view, direction)) return false;
    return navigateAcrossBoundary(direction, view.coordsAtPos(view.state.selection.from).left);
  };
  const handleHorizontalNav = (direction: "left" | "right"): boolean => {
    if (isImeBusy() || mentionOpenRef.current || !view.state.selection.empty) return false;
    const { selection, doc } = view.state;
    if (decoCache && decoCache.doc === doc && decoCache.invocationSpans.length > 0) {
      const stepped = stepIntoInvocationSpan(decoCache.invocationSpans, selection.from, direction);
      if (stepped !== null) { view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, stepped))); return true; }
    }
    if (!propsRef.current.onNavigateAdjacent) return false;
    return direction === "left" ? (selection.from === TextSelection.atStart(doc).from && navigateAcrossBoundary("up", Number.MAX_SAFE_INTEGER)) : (selection.to === TextSelection.atEnd(doc).to && navigateAcrossBoundary("down", 0));
  };

  let decoBaseCache: { doc: DocNode; inputs: MentionDecorationInputs; landed: string; invocationScopeKey: string; commands: LiveBlockCommandState; allInvocationSpans: readonly LiveBlockInvocationSpan[] } | null = null;
  let decoCache: { doc: DocNode; inputs: MentionDecorationInputs; landed: string; invocationScopeKey: string; revealedMask: string; commands: LiveBlockCommandState; invocationSpans: readonly LiveBlockInvocationSpan[]; set: DecorationSet } | null = null;

  const commandStateOf = (state: EditorState): LiveBlockCommandState => {
    const landed = commandMarkdown();
    return decoCache && decoCache.doc === state.doc && decoCache.landed === landed ? decoCache.commands : liveBlockCommandState(landed, editableMarkdownOf(state.doc));
  };
  const caretLineOf = (state: EditorState) => {
    const { $from } = state.selection; const inCode = $from.parent.type.spec.code === true;
    return { lineStart: $from.start(), lineEnd: $from.end(), inCode, ...(inCode ? { codeLanguage: String($from.parent.attrs.language ?? ""), codeText: $from.parent.textContent } : {}) };
  };

  const mentionDecorations = (state: EditorState): DecorationSet => {
    const inputs = decorationInputsRef.current; const landed = commandMarkdown();
    const editable = viewRef.current ? viewRef.current.editable : true; const docText = editableMarkdownOf(state.doc);
    const effectiveScope = /[@＠]/u.test(docText)
      ? (invocationScopeRef.current ?? (localLandedAtRef.current ? buildMentionReadMessageScope({ displayBody: docText, localLandedAt: localLandedAtRef.current }) : null)) : null;
    const invocationScopeKey = viewBuildInvocationScopeKey(
      Boolean(effectiveScope), effectiveScope?.sequence ?? 0, effectiveScope?.launches?.length ?? 0, effectiveScope?.rejections?.length ?? 0,
      effectiveScope?.continuations?.length ?? 0, effectiveScope?.stops?.length ?? 0, effectiveScope?.controls?.length ?? 0,
      effectiveScope?.notices?.length ?? 0, effectiveScope?.interrupts?.length ?? 0, Boolean(effectiveScope?.launchStatusUnavailable), editable,
    );
    if (!decoBaseCache || decoBaseCache.doc !== state.doc || decoBaseCache.landed !== landed || decoBaseCache.invocationScopeKey !== invocationScopeKey || decoBaseCache.inputs !== inputs) {
      const commands = liveBlockCommandState(landed, docText);
      const allInvocationSpans = docText && effectiveScope
        ? computeLiveBlockInvocationSpans({ doc: state.doc, text: docText, posOf: (o) => proseMirrorPosOfMarkdownOffset(state.doc, o, docText), scope: effectiveScope, mentionIndex: inputs.mentionIndex, editingCommands: commands.inline, selection: { from: -1, to: -1 }, editable: false }) : [];
      decoBaseCache = { doc: state.doc, inputs, landed, invocationScopeKey, commands, allInvocationSpans };
    }
    const { commands, allInvocationSpans } = decoBaseCache;
    let revealedMask = "";
    if (editable && allInvocationSpans.length > 0) {
      for (let i = 0; i < allInvocationSpans.length; i += 1) {
        if (selectionEntersInvocationSpan(state.selection, allInvocationSpans[i]!.from, allInvocationSpans[i]!.to)) revealedMask += revealedMask ? `,${i}` : `${i}`;
      }
    }
    if (decoCache && decoCache.doc === state.doc && decoCache.landed === landed && decoCache.invocationScopeKey === invocationScopeKey && decoCache.revealedMask === revealedMask && decoCache.inputs === inputs) return decoCache.set;
    const posOf = (o: number) => proseMirrorPosOfMarkdownOffset(state.doc, o, docText);
    const invocationSpans = editable && revealedMask ? allInvocationSpans.filter((s) => !selectionEntersInvocationSpan(state.selection, s.from, s.to)) : allInvocationSpans;
    const set = docText
      ? buildMentionSpanDecorations(state.doc, docText, posOf, inputs, commands.inline, invocationSpans, mentionFacePortals)
          .add(state.doc, [...commandFenceDecorations(state.doc, docText, commands.fences), ...(invocationSpans.length > 0 ? buildLiveBlockInvocationDecorations(invocationSpans, invocationPortals) : [])])
      : DecorationSet.empty;
    decoCache = { doc: state.doc, inputs, landed, invocationScopeKey, revealedMask, commands, invocationSpans, set };
    return set;
  };

  const resolveInvocationSpan = (spanKey: string): LiveBlockInvocationSpan | undefined => {
    if (decoCache && decoCache.doc === view.state.doc) { const hit = decoCache.invocationSpans.find((s) => s.key === spanKey); if (hit) return hit; }
    const text = editableMarkdownOf(view.state.doc); const scopeNow = invocationScopeRef.current;
    if (!text || !scopeNow) return undefined;
    return computeLiveBlockInvocationSpans({
      doc: view.state.doc, text, posOf: (o) => proseMirrorPosOfMarkdownOffset(view.state.doc, o, text),
      scope: scopeNow, mentionIndex: decorationInputsRef.current.mentionIndex, editingCommands: commandStateOf(view.state).inline, selection: view.state.selection, editable: true,
    }).find((s) => s.key === spanKey);
  };

  commandActionsRef.current = {
    onConfirm: () => {
      if (view.isDestroyed || isImeBusy()) return;
      const committed = landCommandOnEnter() || commitIfDirty("shortcut", propsRef.current.mode === "insert" && session.boundBlockId === null && propsRef.current.onEditBoundBlock === undefined);
      if (committed && !session.awaitingConfirmationSync && !view.isDestroyed) {
        view.dom.blur();
        const active = view.dom.ownerDocument.activeElement;
        if (active instanceof HTMLElement && wrapRef.current?.contains(active)) active.blur();
      }
    },
    onCancel: () => { if (!view.isDestroyed && !isImeBusy()) { const wasFocused = view.hasFocus(); dropPendingCommands(); if (wasFocused && !view.isDestroyed) view.focus(); } },
  };

  invocationSpanActionsRef.current = {
    onEdit: (spanKey: string) => { const s = !view.isDestroyed ? resolveInvocationSpan(spanKey) : undefined; if (s) { setArmedDeleteState(null); view.focus(); view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, Math.min(s.from + 1, s.to)))); } },
    onArmDelete: (spanKey: string) => { if (!view.isDestroyed) setArmedDeleteState({ key: spanKey, byKeyboard: false }); },
    onConfirmDelete: (spanKey: string) => {
      const s = !view.isDestroyed ? resolveInvocationSpan(spanKey) : undefined; setArmedDeleteState(null);
      if (!s) return;
      const r = computeInvocationSpanRemovalRange(view.state.doc, s.from, s.to);
      view.dispatch(sealKernelTransaction(view.state.tr.delete(r.from, r.to))); commitIfDirty("shortcut", false);
    },
    onCancelDelete: () => setArmedDeleteState(null),
  };

  const runUndo = () => (session.crdtAttached ? (yUndo(view.state), true) : restoreSnapshot(history.undo({ doc: view.state.doc, from: view.state.selection.from, to: view.state.selection.to })));
  const runRedo = () => (session.crdtAttached ? (yRedo(view.state), true) : restoreSnapshot(history.redo({ doc: view.state.doc, from: view.state.selection.from, to: view.state.selection.to })));

  const composingMentions = new Plugin<DecorationSet | null>({
    state: {
      init: () => null,
      apply(tr, mapped, before) {
        if (!imeGuard.isBusy()) return null;
        if (decoCache?.doc === before.doc) mapped = before.selection.empty && decoCache.invocationSpans.some((s) => s.to === before.selection.from) ? decoCache.set : null;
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
        const busy = isImeBusy();
        const kd = viewPlanKeyDown(busy, event.key, event.shiftKey, event.ctrlKey, event.altKey, event.metaKey, event.isTrusted, event.eventPhase === Event.NONE);
        if (busy) { if (!kd.can_settle_ime_shortcut) return false; imeGuard.settleForShortcut(keyView); return !isImeBusy() && landCommandOnEnter(); }
        if (propsRef.current.completion?.enabled && completionRef.current.isCompletionOpen && completionRef.current.handleCompletionKeyDown(keyEvent(event))) return true;
        return kd.is_plain_enter && confirmOnEnter();
      },
    }),
    createTcbTokenPinPlugin(),
    keymap(sealKeymapCommands(buildSharedFormattingBindings({
      "Mod-a": handleSelectAll, "Mod-z": runUndo, "Mod-Shift-z": runRedo, "Mod-y": runRedo,
      "Mod-Enter": () => { if (isImeBusy()) return false; if (confirmEmptyInsert()) return true; commitIfDirty("shortcut", true); return true; },
      Escape: () => {
        const action = viewPlanEscapeKey(isImeBusy(), Boolean(armedDeleteRef.current), Boolean(propsRef.current.completion?.enabled), completionRef.current.isCompletionOpen, mentionOpenRef.current, propsRef.current.mode, session.boundBlockId !== null, currentMarkdown().trim().length > 0, attachedFilesRef.current.length > 0).action;
        if (action === "ignore") return false;
        if (action === "clear_armed_delete") setArmedDeleteState(null);
        else if (action === "dismiss_completion") { completionRef.current.dismissCompletion(); scheduleAutoCommit(); }
        else if (action === "dismiss_mention") { setMentionQuery(null); scheduleAutoCommit(); }
        else if (action === "bound_insert_escape") { if (dropPendingCommands()) commitIfDirty("shortcut", true); else cancelAndRevertIfBuffered(); }
        else if (action === "escape_editing") escapeEditing();
        return true;
      },
      Tab: () => {
        if (isImeBusy()) return false;
        if (mentionOpenRef.current) { const p = filteredMentionsRef.current[mentionIndexRef.current]; if (p) { applyMentionRef.current(p); return true; } }
        return chainCommands(goToNextCell(1), sinkListItem(pageSchema.nodes.list_item))(view.state, (tr) => view.dispatch(sealKernelTransaction(tr)));
      },
      "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(pageSchema.nodes.list_item)),
      ArrowUp: () => handleVerticalNav("up"), ArrowDown: () => handleVerticalNav("down"),
      ArrowLeft: () => handleHorizontalNav("left"), ArrowRight: () => handleHorizontalNav("right"),
    }))),
    ...buildSharedMarkdownPlugins({
      references: () => referenceTargetsRef.current,
      preMarkdownPlugins: [keymap(sealKeymapCommands({ Enter: handleSplitEnter, Backspace: handleBackspace, Delete: handleDelete }))],
      postMarkdownPlugins: [
        liveBlockPictureRowDecorations(), githubFileEmbeds(() => propsRef.current.readGitHubFile), flowInlineEmbedsPlugin(() => propsRef.current.inlineEmbeds),
        createLiveBlockCollaborativeOverlayPlugin(() => ({ cursor: propsRef.current.collaborativeCursor, selections: propsRef.current.collaborativeSelections }), collabCursorRegistry, () => session.crdtSession?.awareness),
        taskPlanLivePlugin((doc) => resolveLiveBlockTaskPlanState(doc, propsRef.current.collaborativeCursor, propsRef.current.externalCursors)),
        externalWorkingCursorsPlugin({ getCursors: () => propsRef.current.externalCursors, getMarkdown: (doc) => editableMarkdownOf(doc), getOnClick: () => propsRef.current.onExternalCursorClick, getYjsAwareness: () => session.crdtSession?.awareness }),
        programChips((cid) => propsRef.current.onOpenConversation?.(cid), () => {}, (a) => propsRef.current.onAnswerOpenCard?.(a) ?? Promise.resolve(undefined), () => readerLocaleRef.current),
      ],
    }),
  ];

  const buildCrdtPlugins = (crdt: DocumentEditorBinding): Plugin[] => [
    ...buildSharedYjsCursorPlugins(crdt.fragment, crdt.awareness, {
      defaultActivity: "editing", observeFloatingFlags: !host.closest?.(".app-message-timeline"),
      cursorAppearance: () => (state) => { const peer = (state as { user?: PageCursorAwarenessUser }).user; return peer ? propsRef.current.crdtSession?.resolveCursorFace?.(peer) : undefined; },
    }),
    yUndoPlugin({ undoManager: createChannelBlockLocalUndoManager(crdt.fragment) }),
    documentRemoteChanges(crdt.fragment, crdt.awareness),
  ];

  const syncProgramsIfPresent = () => { if (propsRef.current.programs?.length) view.dispatch(view.state.tr.setMeta(programsKey, buildProgramsMap(propsRef.current.programs))); };

  const attachCrdt = () => {
    if (!session.crdtSession || !session.crdtSession.synced || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed) return;
    const preSyncDoc = view.state.doc; const preSyncMd = editableMarkdownOf(preSyncDoc);
    const preSyncBaseline = session.baselineMarkdown; const preSyncHasUserChange = session.hasUserDocChange;
    const preSyncHasLocalHttpCommit = session.hasLocalHttpCommit; const preSyncPreHttpServerBody = session.preHttpCommitServerBody;
    const preSyncHasLocalSessionEdits = session.hasLocalSessionEdits;
    const { from, to, head } = view.state.selection;
    const preSyncOffsets = markdownCursorOffsetsOf(preSyncDoc, from, to, head);
    const hadFocus = view.hasFocus();
    const syncedDoc = session.crdtSession.fragment.length > 0 ? yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema) : preSyncDoc;
    session.crdtAttached = true; session.pendingCrdtAttach = false;
    const initialCrdtSelection = syncedDoc.eq(preSyncDoc) ? TextSelection.create(syncedDoc, Math.max(0, Math.min(from, syncedDoc.content.size)), Math.max(0, Math.min(to, syncedDoc.content.size))) : undefined;
    view.updateState(EditorState.create({ schema: pageSchema, doc: syncedDoc, ...(initialCrdtSelection ? { selection: initialCrdtSelection } : {}), plugins: [...buildCrdtPlugins(session.crdtSession), ...buildBasePlugins()] }));
    bumpEditorStateVersion(); syncProgramsIfPresent(); view.dom.dataset.liveBlockCrdt = "active";

    const syncedMd = editableMarkdownOf(view.state.doc);
    landBaseline(syncedMd); session.lastConfirmedServerBody = syncedMd;
    if (session.crdtSyncWaitTimer !== null) { window.clearTimeout(session.crdtSyncWaitTimer); session.crdtSyncWaitTimer = null; }
    setIsEmptyDoc(syncedMd.trim().length === 0);

    const reconciled = reconcileCrdtAttachBody({ initialOpenBody, preSyncBaseline, preHttpCommitServerBody: preSyncPreHttpServerBody, preSyncMd, syncedMd, hasUserDocChange: preSyncHasUserChange, hasLocalHttpCommit: preSyncHasLocalHttpCommit, hasLocalSessionEdits: preSyncHasLocalSessionEdits, hasStructuralLocalDiff: !preSyncDoc.eq(syncedDoc) });
    if (reconciled.action === "restore_local" || reconciled.action === "merge") {
      const diffTr = minimalDocDiffTransaction(view.state, reconciled.action === "restore_local" ? preSyncDoc : preserveLiveEmptyParagraphs(preSyncDoc, buildInitialDoc(reconciled.body)));
      if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockSync", true).setMeta("liveBlockCrdtReconcile", true)));
      const afterMd = editableMarkdownOf(view.state.doc);
      if (afterMd.trim() !== syncedMd.trim() || (reconciled.action === "restore_local" && preSyncHasUserChange)) session.hasUserDocChange = true;
      setIsEmptyDoc(afterMd.trim().length === 0);
    } else {
      setDraftText(syncedMd);
      if (canPublishDraft()) propsRef.current.onBodyChange?.(syncedMd, attachedFilesRef.current);
    }

    let pmStart: number; let pmEnd: number;
    if (view.state.doc.eq(preSyncDoc)) {
      pmStart = Math.max(0, Math.min(from, view.state.doc.content.size)); pmEnd = Math.max(pmStart, Math.min(to, view.state.doc.content.size));
    } else {
      const activeMd = editableMarkdownOf(view.state.doc);
      const ms = remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionStart);
      const me = preSyncOffsets.selectionStart === preSyncOffsets.selectionEnd ? ms : remapMarkdownOffsetAcrossDiff(preSyncMd, activeMd, preSyncOffsets.selectionEnd);
      pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, ms, activeMd); pmEnd = ms === me ? pmStart : proseMirrorPosOfMarkdownOffset(view.state.doc, me, activeMd);
    }
    if (view.state.selection.from !== pmStart || view.state.selection.to !== pmEnd) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd)).setMeta("liveBlockSync", true));
    if (hadFocus && !view.hasFocus()) {
      if (channelEditFocusPreventScroll(propsRef.current.mode === "edit", propsRef.current.initialCaret?.kind === "coords" || (propsRef.current.initialCaret?.kind === "offset" && typeof propsRef.current.initialCaret.anchorViewportTop === "number"))) view.dom.focus({ preventScroll: true });
      view.focus();
    }
    if (!session.resumeConfirmation(preSyncDoc) && session.hasUserDocChange) scheduleAutoCommit();
  };

  const scheduleCrdtAttach = () => {
    if (!session.crdtSession || session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed || !session.crdtSession.synced) return;
    const syncedMd = session.crdtSession.fragment.length > 0 ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema)) : editableMarkdownOf(view.state.doc);
    const guard = viewPlanCrdtScheduleGuard(propsRef.current.crdtSession?.expectedEntityVersion ?? 0, session.crdtSession.entityVersion, syncedMd, editableMarkdownOf(view.state.doc), Boolean(propsRef.current.crdtSession?.appendAtTail), Boolean(session.boundBlockId), session.hasUserDocChange, session.crdtSession.fragment.length);
    const decision = guard.is_lagging_version
      ? { action: "defer" as const, reason: "awaiting_http_sync" as const }
      : decideCrdtAttach({
          composing: isImeBusy() || (!guard.is_fresh_tail && imeGuard.isInputProtected(view)), committing: writeLoop.isInFlight() || uploadingCountRef.current > 0,
          lastUserInputAt: session.lastUserInputAt, now: Date.now(), quietMs: guard.is_fresh_tail ? 0 : LIVE_BLOCK_CRDT_ATTACH_QUIET_MS,
          hasLocalHttpCommit: session.hasLocalHttpCommit, preHttpCommitServerBody: session.preHttpCommitServerBody,
          lastConfirmedServerBody: session.lastConfirmedServerBody, syncedMd, hasReceivedPostCommitSync: session.hasReceivedPostCommitSync,
        });
    if (decision.action === "defer") {
      session.pendingCrdtAttach = true;
      if (decision.reason === "quiet_window") {
        if (session.crdtAttachTimer !== null) window.clearTimeout(session.crdtAttachTimer);
        session.crdtAttachTimer = window.setTimeout(() => { session.crdtAttachTimer = null; scheduleCrdtAttach(); }, decision.waitMs);
      } else if (decision.reason === "awaiting_http_sync" && session.crdtSyncWaitTimer === null) {
        session.crdtSyncWaitTimer = window.setTimeout(() => {
          session.crdtSyncWaitTimer = null;
          if (session.crdtAttached || session.crdtFallback || session.dismissed || view.isDestroyed) return;
          session.crdtFallback = true; session.pendingCrdtAttach = false; view.dom.dataset.liveBlockCrdt = "fallback";
          session.crdtUnsubscribe?.(); session.crdtUnsubscribe = null; session.crdtSession?.destroy(); session.crdtSession = null;
        }, LIVE_BLOCK_CRDT_SYNC_WAIT_MS);
      }
      return;
    }
    if (session.crdtSyncWaitTimer !== null) { window.clearTimeout(session.crdtSyncWaitTimer); session.crdtSyncWaitTimer = null; }
    attachCrdt();
  };
  onUploadsDrained = () => { if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach(); };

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
    const crdtConfig = propsRef.current.crdtSession;
    if ((!crdtConfig?.appendAtTail && (propsRef.current.mode !== "edit" || !blockId)) || !crdtConfig?.channelId || !crdtConfig.token) return null;
    const currentUser = authUserRef.current;
    const displayName = viewPlanCrdtUserDisplayName(currentUser?.name ?? "", currentUser?.email ?? "");
    const sessionInput = {
      channelId: crdtConfig.channelId, blockId, token: crdtConfig.token,
      user: { ...(currentUser?.id ? { id: currentUser.id } : {}), name: displayName, color: crdtConfig.userColor || resolveWorkingCursorColor({ kind: "user", id: currentUser?.id ?? "me", name: displayName }) },
    };
    crdtChannelId = crdtConfig.channelId; crdtBlockId = blockId; crdtToken = crdtConfig.token;
    if (crdtConfig.sessionPool) { crdtPoolRef = crdtConfig.sessionPool; session.crdtSession = crdtConfig.sessionPool.acquire(sessionInput, documentViewFactory()).session; }
    else { session.crdtSession = documentViewFactory()(sessionInput); session.crdtSession.start(); }
    session.crdtSession.bindComposingGate(imeGuard.isBusy); session.crdtSession.bindInboundDeferGate(() => imeGuard.isInputProtected());
    return session.crdtSession;
  };

  if ((!isPersistentEdit() || propsRef.current.autoFocus !== false || Boolean(propsRef.current.initialDirty)) && propsRef.current.mode === "edit" && propsRef.current.blockId) {
    const initialCrdt = acquireCrdtSession();
    // A cold section has no fragment until its first successful sync.
    if (initialCrdt && viewCanMountCrdtFrameZero(initialCrdt.synced, initialCrdt.fallback, propsRef.current.crdtSession?.expectedEntityVersion ?? 0, initialCrdt.entityVersion, initialCrdt.synced ? initialCrdt.fragment.length : 0, Boolean(propsRef.current.initialDirty), propsRef.current.initialBaselineBody !== undefined)) {
      mountDoc = yXmlFragmentToProseMirrorRootNode(initialCrdt.fragment, pageSchema);
      mountPlugins = [...buildCrdtPlugins(initialCrdt), ...mountPlugins];
      session.crdtAttached = true;
      const frameZeroMd = editableMarkdownOf(mountDoc);
      session.baselineMarkdown = frameZeroMd; session.lastConfirmedServerBody = frameZeroMd; session.preHttpCommitServerBody = frameZeroMd;
      setDraftText(frameZeroMd); setLandedDraft(frameZeroMd); setIsEmptyDoc(frameZeroMd.trim().length === 0);
    }
  }

  const staticInitialSelection = resolveStaticInitialSelection(mountDoc, propsRef.current.initialCaret, { defaultToStart: isPersistentEdit() && propsRef.current.autoFocus === false });
  let mountedEditorDom: HTMLElement | null = null;
  decorationInputsRef.current = bindings.mentionDecorations;
  const view: EditorView = new EditorView((dom) => { mountedEditorDom = dom; }, {
    domParser: liveBlockDOMParser,
    state: EditorState.create({ schema: pageSchema, doc: mountDoc, ...(staticInitialSelection ? { selection: staticInitialSelection } : {}), plugins: mountPlugins }),
    attributes: {
      class: cn(LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME), role: "textbox", "aria-multiline": "true",
      ...(propsRef.current.ariaLabel ? { "aria-label": propsRef.current.ariaLabel } : {}), spellcheck: "true", "data-live-block-editor": propsRef.current.mode,
      ...(propsRef.current.blockId ? { "data-live-block-id": propsRef.current.blockId } : {}),
      ...(propsRef.current.afterBlockId ? { "data-live-after-block-id": propsRef.current.afterBlockId } : {}),
      ...(propsRef.current.underBlockId ? { "data-live-under-block-id": propsRef.current.underBlockId } : {}),
    },
    nodeViews: createSharedDocumentNodeViews(
      {
        image: liveBlockImageView(() => imageResolverRef.current, imageViewsRef.current, { mount: (el, t) => attachmentPortals.mount(el, t), unmount: (el) => attachmentPortals.unmount(el) }),
        code_block: liveBlockCodeBlockView(() => propsRef.current.blockFoldStore),
      },
      { getBlockFoldStore: () => propsRef.current.blockFoldStore },
    ),
    decorations(state) {
      const mentions = (imeGuard.isBusy() && composingMentions.getState(state)) || mentionDecorations(state);
      const comments = commentDecorationsRef.current(state.doc);
      return comments.length > 0 ? mentions.add(state.doc, comments) : mentions;
    },
    handleTextInput: (inputView, from, _to, text) => {
      if (isImeBusy(inputView)) return false;
      ensureStagedAppendAnchor(inputView);
      if (propsRef.current.stagedAppendMarkdown && inputView.state.selection.empty && from >= Selection.atEnd(inputView.state.doc).from && text.length > 0 && insertStagedAppendAtEnd(inputView, text)) { scheduleAutoCommit(); return true; }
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
          if (nativeFiles.length > 0) { uploadFiles(nativeFiles); return; }
          if (error) { setCommitError(plainLiveBlockCommitError(error)); return; }
          if (fallbackPlainText) { const { from, to } = pasteView.state.selection; pasteView.dispatch(sealKernelTransaction(pasteView.state.tr.insertText(fallbackPlainText, from, to))); }
        });
        return true;
      }
      if (!viewShouldPasteTransferFiles(files.map((f) => f.name).filter(Boolean), files.map((f) => f.type), event.clipboardData?.getData("text/plain") ?? "")) return false;
      event.preventDefault(); uploadFiles(files); return true;
    },
    handleDrop: (dropView, event) => {
      const uploader = propsRef.current.onUploadFile ?? propsRef.current.onUploadImage;
      if (!uploader || !event.dataTransfer) return false;
      const files = extractTransferFiles(event.dataTransfer);
      if (files.length === 0) return false;
      const coords = dropView.posAtCoords({ left: event.clientX, top: event.clientY });
      event.preventDefault(); uploadFiles(files, coords?.pos ?? null); return true;
    },
    handleDOMEvents: {
      ...imeGuard.domEvents,
      mousedown: reserveLinkPress,
      touchstart: (tv, ev) => {
        if (isPersistentEdit() && isTargetOwnedByEditorDom(tv.dom, ev.target)) {
          const touch = (ev as TouchEvent).touches?.[0];
          armPointerDownEditIntent({ targetKey: propsRef.current.draftId, anchor: null, clientX: touch?.clientX ?? 0, clientY: touch?.clientY ?? 0 }, tv.dom.ownerDocument);
        }
        return false;
      },
      pointerdown: (ptrView, event) => {
        if (!isTargetOwnedByEditorDom(ptrView.dom, event.target)) return false;
        const pressedAnchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
        if (pressedAnchor && ptrView.dom.contains(pressedAnchor) && isDirectOpenDocumentLink(pressedAnchor)) return false;
        propsRef.current.onUserInputEngaged?.();
        const pe = event as PointerEvent;
        if (!isPersistentEdit() || pe.button !== 0) return false;
        session.pointerDownActive = true;
        const clickedCell = !ptrView.hasFocus() && event.target instanceof Element ? event.target.closest<HTMLElement>("td, th") : null;
        session.pendingUnfocusedCellClick = clickedCell && ptrView.dom.contains(clickedCell) ? { left: pe.clientX, top: pe.clientY, cell: clickedCell } : null;
        armPointerDownEditIntent({ targetKey: propsRef.current.draftId, anchor: null, clientX: pe.clientX, clientY: pe.clientY }, ptrView.dom.ownerDocument);
        if (!session.crdtSession) acquireCrdtSession();
        return false;
      },
      click: (clickedView, event) => {
        if (!isTargetOwnedByEditorDom(clickedView.dom, event.target)) return false;
        const target = event.target instanceof Element ? event.target : null;
        const href = target?.closest("a")?.getAttribute("href");
        const download = href?.startsWith("xmatrix:channel-file/") && documentMediaUrl(propsRef.current.crdtSession?.channelId, href);
        const anchor = target?.closest<HTMLAnchorElement>("a[href]") ?? null;
        const action = viewPlanClickLink(Boolean(download), isPersistentEdit(), isCrossDocumentPointerIntent(propsRef.current.draftId, clickedView.dom.ownerDocument), Boolean(anchor && clickedView.dom.contains(anchor)), (event as MouseEvent).button, Boolean(clickedView.dom.ownerDocument.getSelection()?.isCollapsed), anchor?.protocol ?? "").action;
        if (action === "download" && download) { event.preventDefault(); window.open(download, "_blank", "noopener,noreferrer"); return true; }
        if (action === "blur_cross_doc") { event.preventDefault(); event.stopPropagation(); clearPointerDownEditIntent(clickedView.dom.ownerDocument); clickedView.dom.blur(); return true; }
        if (action === "ignore") return false;
        event.preventDefault();
        if (action === "open_link" && anchor && (!clickedView.editable || isDirectOpenDocumentLink(anchor) || activatesDocumentLink(event))) {
          const targetHref = resolveDocumentLinkHref(anchor);
          if (!propsRef.current.onOpenInternalAppLink?.(targetHref)
            && isExternalDocumentLinkProtocol(anchor.protocol)) {
            window.open(anchor.href, "_blank", "noopener,noreferrer");
          }
        }
        return true;
      },
      focus: (focusedView) => {
        if (isPersistentEdit() && isCrossDocumentPointerIntent(propsRef.current.draftId, focusedView.dom.ownerDocument)) { clearPointerDownEditIntent(focusedView.dom.ownerDocument); focusedView.dom.blur(); return true; }
        session.hadFocusSinceMount = true; attachActiveWindowListeners(); ensureKeepaliveTimer();
        setEditorFocused(true); setEditorView((prev) => (prev === focusedView ? prev : focusedView));
        focusedView.dom.dataset.liveBlockFocused = "true"; propsRef.current.onFocusChange?.(true);
        if (isPersistentEdit() || propsRef.current.crdtSession?.appendAtTail) {
          if (!session.crdtSession) acquireCrdtSession();
          if (!session.pointerDownActive) queueMicrotask(() => { if (!session.dismissed && !view.isDestroyed && view.hasFocus()) session.ensureCrdtSession(); });
          if (propsRef.current.blockId && !propsRef.current.suppressChannelPresence) { session.reportedEditingCursor = true; reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId }); }
        }
        syncSelectionBarRef.current(focusedView);
        const cmds = commandStateOf(focusedView.state);
        if (cmds.inline.length > 0 || cmds.fences.length > 0 || cmds.hasDeletedCommand) focusedView.setProps({});
        return false;
      },
      mouseup: (mouseView, event) => {
        if (!isTargetOwnedByEditorDom(mouseView.dom, event.target)) return false;
        const wasPointerDown = session.pointerDownActive; const cellClick = session.pendingUnfocusedCellClick;
        session.pointerDownActive = false; session.pendingUnfocusedCellClick = null;
        if (isPersistentEdit() && cellClick && !session.dismissed && !mouseView.isDestroyed) {
          const domSel = mouseView.dom.ownerDocument.getSelection();
          if ((!domSel || domSel.isCollapsed) && mouseView.dom.contains(cellClick.cell)) {
            mouseView.dispatch(mouseView.state.tr.setSelection(resolveInitialSelection(mouseView, { kind: "coords", left: cellClick.left, top: cellClick.top })).setMeta("liveBlockSync", true));
          }
        }
        if (isPersistentEdit() && (wasPointerDown || cellClick)) queueMicrotask(() => { if (!session.dismissed && !mouseView.isDestroyed && mouseView.hasFocus()) session.ensureCrdtSession(); });
        syncSelectionBarRef.current(mouseView);
        if (!mouseView.hasFocus()) window.requestAnimationFrame(() => { if (!mouseView.isDestroyed) syncSelectionBarRef.current(mouseView); });
        return false;
      },
      pointerup: (pv, ev) => {
        if (isTargetOwnedByEditorDom(pv.dom, ev.target)) { syncSelectionBarRef.current(pv); if (!pv.hasFocus()) window.requestAnimationFrame(() => { if (!pv.isDestroyed) syncSelectionBarRef.current(pv); }); }
        return false;
      },
      keyup: (kv, ev) => { if (isTargetOwnedByEditorDom(kv.dom, ev.target)) syncSelectionBarRef.current(kv); return false; },
      blur: (_view, event) => {
        if (host.closest?.(`[${TIMELINE_HOST_REPARENTING_ATTR}="true"]`)) return false;
        const nextFocus = (event as FocusEvent).relatedTarget;
        if (isInsideEditorSurface(nextFocus instanceof Node ? nextFocus : null)) return false;
        const attachmentPickerOpen = isAttachmentPickerActive();
        if (shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true, hasRelatedTarget: nextFocus instanceof Node, pointerDownOutside: session.pointerDownOutside, attachmentPickerOpen })) {
          if (!attachmentPickerOpen) { session.restoreFocusOnWindowReturn = true; if (uploadingCountRef.current === 0) commitIfDirty("pause", false); }
          return false;
        }
        session.cancelConfirmation();
        if (propsRef.current.completion?.enabled) completionRef.current.setCursor(-1);
        if (armedDeleteRef.current) setArmedDeleteState(null);
        setMentionQuery(null); setSelectionBar(null); setTableToolbarPos(null); delete _view.dom.dataset.liveBlockFocused;
        setEditorFocused(false); imeGuard.releaseInputProtection(_view); propsRef.current.onFocusChange?.(false);
        session.pendingBlurCommit = true;
        if (!session.pointerDownOutside) scheduleBlurCommit();
        return false;
      },
    },
    dispatchTransaction(this: EditorView, transaction: Transaction) {
      if (imeGuard.deferTransaction(transaction, this, [yCursorPluginKey, referencesKey, programsKey, remoteChangesKey, flowInlineEmbedsKey, externalWorkingCursorsKey, liveBlockCollaborativeOverlayKey, taskPlanLiveKey])) return;
      const applied = applyDocumentTransaction(this, transaction);
      if (!applied) return;
      if ((applied.docChanged || applied.selectionSet) && armedDeleteRef.current) setArmedDeleteState(null);
      if (applied.docChanged || applied.selectionSet || applied.storedMarksSet) { localCursorSyncRef.current?.(); syncSelectionBarRef.current(this); }
      const { before, next: nextState } = applied;
      if (applied.docChanged) {
        for (const accepted of applied.transactions) if (accepted.docChanged) session.tcbDomEnvelope?.markTransactionApplied(accepted);
        notifyCommentDocChangedRef.current(this);
        const ySyncMeta = transaction.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean; isUndoRedoOperation?: boolean } | undefined;
        const nextMd = editableMarkdownOf(nextState.doc);
        const nextInlineImageIds = updateInlineImageIds(nextState.doc);
        if (!transaction.getMeta("liveBlockSync")) {
          for (const [pendingId, item] of pendingUploadsRef.current) if ((item.kind === "image" || item.kind === "video") && !nextInlineImageIds.has(pendingId)) cancelPendingUpload(pendingId);
        }
        const currentAttached = attachedFilesRef.current;
        const attSync = viewPlanInlineAttachmentSync(
          currentAttached.map((i) => i.id), currentAttached.map((i) => { const k = detectLiveMediaKind(i); return k === "image" || k === "video"; }),
          Array.from(nextInlineImageIds), Array.from(knownUploadedImagesRef.current.keys()), Array.from(activeCommittedAttachmentsByPlace.values(), (i) => i.id),
        );
        if (attSync.changed) {
          const removedSet = new Set(attSync.removed_ids);
          const restored = attSync.restored_ids.map((id) => knownUploadedImagesRef.current.get(id)).filter((x): x is ChannelAttachment => Boolean(x));
          const nextAttached = [...currentAttached.filter((i) => !removedSet.has(i.id)), ...restored].sort(bySelection);
          attachedFilesRef.current = nextAttached; setAttachedFiles(nextAttached);
        }
        setIsEmptyDoc(nextMd.trim().length === 0);
        const plan = viewPlanDispatchDocChange(
          Boolean(ySyncMeta?.isChangeOrigin && !ySyncMeta?.isUndoRedoOperation), Boolean(transaction.getMeta("liveBlockAttachmentRewrite")),
          Boolean(transaction.getMeta("liveBlockCrdtReconcile")), Boolean(transaction.getMeta("liveBlockIdleRefresh")),
          Boolean(transaction.getMeta("liveBlockExternal")), Boolean(transaction.getMeta("liveBlockSync")),
          Boolean(transaction.getMeta("liveBlockUndo")), Boolean(transaction.getMeta("liveBlockTaskToggle")),
          session.hasUserDocChange || session.hasInFlightFlush, session.crdtAttached, session.pendingCrdtAttach, session.crdtFallback,
          Boolean(session.crdtSession?.synced), isImeBusy(this), this.hasFocus(),
        );
        if (plan.route === "remote_or_reconcile") {
          if (plan.land_remote_baseline) landBaseline(nextMd, this);
          updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd)); setDraftText(nextMd);
          if (canPublishDraft()) propsRef.current.onBodyChange?.(nextMd, attachedFilesRef.current);
          updateMentionMenu(this); return;
        }
        if (plan.route === "idle_refresh") return;
        session.onLocalChange(nextState.doc, nextMd);
        session.hasUserDocChange = true; session.hasLocalSessionEdits = true; session.lastUserInputAt = Date.now();
        if (session.deferComposingDraft(this, composingMentions.getState(nextState) ? before : undefined)) return;
        if (plan.notify_user_engaged) propsRef.current.onUserInputEngaged?.();
        if (plan.should_schedule_crdt_attach) scheduleCrdtAttach();
        if (plan.record_history) history.record({ doc: before.doc, from: before.selection.from, to: before.selection.to });
        if (plan.update_picks_and_draft) { updatePicks(updateComposerInvocationDraft(picksRef.current, nextMd)); setDraftText(nextMd); }
        if (canPublishDraft()) propsRef.current.onBodyChange?.(nextMd, attachedFilesRef.current);
        updateMentionMenu(this);
        if (plan.emit_after_local) {
          emitDraft(true, false, this); session.reportConfirmedDraft(this);
          if (plan.commit_task_toggle_pause) commitIfDirty("pause", false); else scheduleAutoCommit();
        }
      } else if (applied.selectionSet) {
        const sp = viewPlanDispatchSelection(Boolean(transaction.getMeta("liveBlockInit")), Boolean(transaction.getMeta("liveBlockSync")), isImeBusy(this), isPersistentEdit(), this.hasFocus(), session.hasUserDocChange);
        if (sp.update_mention) updateMentionMenu(this);
        if (sp.emit_draft) emitDraft(true, false, this, true);
      }
    },
  });

  session.attachView(view, scheduleCrdtAttach, updateMentionMenu);
  if (mountedEditorDom) host.appendChild(mountedEditorDom);
  viewRef.current = view;
  syncedProgramsRef.current = propsRef.current.programs; syncedReferenceTargetsRef.current = referenceTargetsRef.current;
  syncedInlineEmbedsRef.current = propsRef.current.inlineEmbeds; syncedCollabCursorRef.current = propsRef.current.collaborativeCursor;
  syncedCollabSelectionsRef.current = propsRef.current.collaborativeSelections; syncedExternalCursorsRef.current = propsRef.current.externalCursors;
  syncedExternalBodyRef.current = propsRef.current.initialBody;

  const focused = view.dom.ownerDocument.activeElement;
  const mountFocus = viewPlanMountFocus(
    propsRef.current.autoFocus !== false, propsRef.current.mode,
    focused instanceof HTMLElement && focused !== view.dom
      && (focused.isContentEditable || focused.matches("input, textarea, select") || hasFlowRowKeyboardFocus(focused)),
    isPersistentEdit(), Boolean(propsRef.current.commentAnchors?.length), Boolean(propsRef.current.focusRequest),
  );
  if (mountFocus.should_set_editor_view) setEditorView(view);
  const unregisterLiveView = registerLiveBlockEditorView(view.dom, view);

  (view.dom as HTMLElement & { composerField?: ComposerField }).composerField = createMarkdownBlockComposerField({
    view, onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); },
    onFocusEndWithoutCompletion: () => { if (propsRef.current.completion?.enabled) { completionRef.current.dismissCompletion(); completionRef.current.setCursor(-1); } setMentionQuery(null); },
  });
  completionFieldRef.current = createTextblockCompletionField({ view, isDisabled: () => false, onSelectionSync: () => { if (propsRef.current.completion?.enabled) syncCompletionBlock(view); } });

  applyExternalDraftRef.current = (nextBlockText, nextCursor, baseBlockText) => {
    const snap = !view.isDestroyed ? activeTextblockSnapshot(view.state) : null;
    if (!snap) return null;
    const planned = planTextblockCompletionEdit({ snap, nextBlockText, nextCursor, baseBlockText });
    if (planned.kind !== "apply") return { blockText: snap.text, fullMarkdown: editableMarkdownOf(view.state.doc), allowSlash: snap.isFirstTopLevelBlock };
    const tr = sealKernelTransaction(view.state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo));
    if (planned.targetCaretPos !== null) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(planned.targetCaretPos, tr.doc.content.size)))));
    view.dispatch(tr.setMeta("liveBlockExternal", true)); view.focus();
    const updatedSnap = activeTextblockSnapshot(view.state); activeCompletionBlockRef.current = updatedSnap;
    return { blockText: updatedSnap?.text ?? nextBlockText, fullMarkdown: editableMarkdownOf(view.state.doc), allowSlash: updatedSnap?.isFirstTopLevelBlock ?? snap.isFirstTopLevelBlock };
  };

  applyMentionRef.current = (candidate: InlineMentionCandidate) => {
    if (!mentionQueryRef.current || view.isDestroyed) return;
    const result = dispatchPinnedCompletionFromLiveAnchor(view, `@${candidate.token} `);
    setMentionQuery(null); view.focus();
    if (result.allowed) scheduleAutoCommit();
  };

  restoreTableScrollOffsets(view.dom, propsRef.current.initialTableScrollOffsets);
  session.tcbDomEnvelope = attachTcbDomInputEnvelope(view.dom, {
    readAuthoritativeText: () => (view.isDestroyed ? "" : view.state.doc.textContent),
    applyTrustedInsert: (from, to, text, txToken) => {
      if (view.isDestroyed || text.length === 0) return;
      const selFrom = view.state.selection.from;
      const pmFrom = from === to && flatTextOffsetOfProseMirrorPos(view.state.doc, selFrom) === from ? selFrom : proseMirrorPosOfFlatTextOffset(view.state.doc, from, from < to);
      const pmTo = to === from ? pmFrom : Math.max(pmFrom, proseMirrorPosOfFlatTextOffset(view.state.doc, to, false));
      view.dispatch(sealKernelTransaction(view.state.tr.insertText(text, pmFrom, pmTo), { txToken }));
    },
    applyHistoryIntent: (dir) => { if (dir === "undo") runUndo(); else runRedo(); },
    reconcileDomFromAuthoritative: () => { if (!view.isDestroyed) view.updateState(view.state); },
    onNativeImeCommit: () => {
      if (!view.isDestroyed && !view.composing && !imeGuard.isComposing()) { if (propsRef.current.onConfirmedDraftChange) imeGuard.settleNow(view); session.crdtSession?.flushPendingIfReady(); }
    },
    onImeEffect: (effect) => { if (effect.kind === "emit_authored_insert" && !view.isDestroyed) scheduleAutoCommit(); },
  });
  syncProgramsIfPresent();
  if (!staticInitialSelection) view.dispatch(view.state.tr.setSelection(resolveInitialSelection(view, propsRef.current.initialCaret)).setMeta("liveBlockInit", true));
  const focusEditorView = () => {
    if (channelEditFocusPreventScroll(propsRef.current.mode === "edit", propsRef.current.initialCaret?.kind === "coords" || (propsRef.current.initialCaret?.kind === "offset" && typeof propsRef.current.initialCaret.anchorViewportTop === "number"))) view.dom.focus({ preventScroll: true });
    view.focus();
  };
  let focusRaf = 0;
  if (mountFocus.should_auto_focus) {
    focusEditorView(); recommitFocusedSelection(view.dom);
    const caret = propsRef.current.initialCaret;
    if (caret?.kind === "offset" && typeof caret.anchorViewportTop === "number") {
      const scrollHost = view.dom.closest<HTMLElement>(".app-message-timeline, [data-virtuoso-scroller]");
      if (scrollHost) {
        try {
          const sp = viewPlanAnchoredCaretScroll(view.coordsAtPos(view.state.selection.from).top, caret.anchorViewportTop, scrollHost.scrollTop);
          if (sp.should_scroll) scrollHost.scrollTop = sp.next_scroll_top;
        } catch { /* detached DOM */ }
      }
    }
    focusRaf = window.requestAnimationFrame(() => {
      focusRaf = 0;
      if (session.dismissed || view.isDestroyed || propsRef.current.autoFocus === false) return;
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement
        || (propsRef.current.mode === "insert" && active instanceof HTMLButtonElement && !hasFlowRowKeyboardFocus(active))) {
        focusEditorView();
        recommitFocusedSelection(view.dom);
      }
    });
  }
  if (propsRef.current.completion?.enabled) {
    if (propsRef.current.mode === "insert") syncCompletionBlock(view);
    else { activeCompletionBlockRef.current = null; completionRef.current.setCursor(-1); }
  }
  if (propsRef.current.initialFiles?.length) uploadFiles(propsRef.current.initialFiles);
  if (session.hasUserDocChange) scheduleAutoCommit();

  session.completePendingCrdtFallbackDetach = () => {
    const pending = session.pendingCrdtFallbackDetach;
    if (!pending || session.dismissed || view.isDestroyed) return;
    session.pendingCrdtFallbackDetach = null;
    if (session.crdtAttached) {
      const doc = view.state.doc; const { from, to } = view.state.selection;
      session.crdtAttached = false;
      view.updateState(EditorState.create({ schema: pageSchema, doc, selection: TextSelection.create(doc, Math.max(0, Math.min(from, doc.content.size)), Math.max(0, Math.min(to, doc.content.size))), plugins: buildBasePlugins() }));
      bumpEditorStateVersion(); syncProgramsIfPresent();
    }
    if (pending.scheduleCommit) scheduleAutoCommit();
    if (pending.retryEnsure) { setCommitError(null); session.crdtFallback = false; queueMicrotask(() => session.ensureCrdtSession()); }
  };

  const bindCrdtEvents = () => {
    if (!session.crdtSession || session.crdtUnsubscribe) return;
    view.dom.dataset.liveBlockCrdt = session.crdtAttached ? "active" : session.crdtSession.fallback ? "fallback" : "connecting";
    session.crdtUnsubscribe = session.crdtSession.on((event) => {
      if (session.dismissed || view.isDestroyed) return;
      if (event.type === "synced") {
        const syncedAction = resolveLiveBlockCrdtSyncedAction({ crdtAttached: session.crdtAttached, hasUserDocChange: session.hasUserDocChange });
        if (syncedAction === "attach") scheduleCrdtAttach();
        else if (!session.resumeConfirmation(view.state.doc) && syncedAction === "recommit") { session.hasUserDocChange = true; scheduleAutoCommit(); }
        return;
      }
      if (event.type === "fallback" || event.type === "closed") session.cancelConfirmation();
      if (event.type === "fallback") {
        const hadUnconfirmedLocalEdit = session.hasUserDocChange || session.hasInFlightFlush || currentMarkdown().trim() !== session.baselineMarkdown.trim();
        session.settleFlush(false);
        if (hadUnconfirmedLocalEdit) session.hasUserDocChange = true;
        const fb = viewPlanCrdtFallbackEvent(session.crdtAttached, event.reason, view.hasFocus(), hadUnconfirmedLocalEdit, propsRef.current.mode, session.boundBlockId !== null);
        session.crdtFallback = true; session.pendingCrdtAttach = false;
        const deferRecreateForIme = fb.recreate_base_state && !view.isDestroyed && isImeBusy(view);
        if (fb.recreate_base_state && !view.isDestroyed && !deferRecreateForIme) {
          const doc = view.state.doc; const { from, to } = view.state.selection;
          session.crdtAttached = false;
          view.updateState(EditorState.create({ schema: pageSchema, doc, selection: TextSelection.create(doc, Math.max(0, Math.min(from, doc.content.size)), Math.max(0, Math.min(to, doc.content.size))), plugins: buildBasePlugins() }));
          bumpEditorStateVersion(); syncProgramsIfPresent();
        }
        if (fb.schedule_auto_commit && !deferRecreateForIme) scheduleAutoCommit();
        view.dom.dataset.liveBlockCrdt = "fallback";
        if (fb.evict_and_destroy) {
          const stale = session.crdtSession;
          session.crdtUnsubscribe?.(); session.crdtUnsubscribe = null; session.crdtSession = null; stale?.destroy();
          if (crdtPoolRef && crdtChannelId && crdtBlockId !== null) crdtPoolRef.evict(crdtChannelId, crdtBlockId);
          if (fb.retry_ensure_session && !deferRecreateForIme) { setCommitError(null); session.crdtFallback = false; queueMicrotask(() => session.ensureCrdtSession()); }
        }
        if (deferRecreateForIme) {
          session.pendingCrdtFallbackDetach = { retryEnsure: fb.evict_and_destroy && fb.retry_ensure_session, scheduleCommit: fb.schedule_auto_commit };
        }
        return;
      }
      if (event.type === "committed") {
        const currentMd = currentMarkdown();
        const plan = viewPlanCrdtCommittedEvent(
          session.hasLocalHttpCommit, session.hasReceivedPostCommitSync, event.body, session.lastConfirmedServerBody,
          session.hasUserDocChange, currentMd, session.baselineMarkdown, session.crdtAttached, session.pendingCrdtAttach,
          pendingBlockCommands(session.baselineMarkdown, currentMd).length, pendingBlockCommands(event.body, currentMd).length,
        );
        if (!plan.is_stale_notice) { session.lastConfirmedServerBody = event.body; if (plan.land_new_baseline) landBaseline(event.body); }
        if (plan.mark_post_commit_sync) session.hasReceivedPostCommitSync = true;
        if (plan.should_schedule_attach) scheduleCrdtAttach();
        propsRef.current.crdtSession?.onCommitted?.(event.body, event.entityVersion);
        return;
      }
      if (event.type === "external_sync") {
        const syncedFragmentMd = !session.crdtAttached && session.crdtSession?.synced && session.crdtSession.fragment.length > 0 ? editableMarkdownOf(yXmlFragmentToProseMirrorRootNode(session.crdtSession.fragment, pageSchema)) : "";
        const plan = viewPlanCrdtExternalSyncEvent(session.crdtAttached, session.hasUserDocChange || session.hasInFlightFlush, session.hasLocalHttpCommit, syncedFragmentMd, session.lastConfirmedServerBody, session.pendingCrdtAttach);
        if (plan.land_current_as_baseline) { const syncedNow = currentMarkdown(); landBaseline(syncedNow); session.lastConfirmedServerBody = syncedNow; }
        if (plan.mark_post_commit_sync) session.hasReceivedPostCommitSync = true;
        if (plan.should_schedule_attach) scheduleCrdtAttach();
        propsRef.current.crdtSession?.onExternalSync?.({ entityVersion: event.entityVersion, authorLabel: event.authorLabel, hadConflict: event.hadConflict });
        return;
      }
      if (event.type === "closed") {
        const accessError = documentAccessError(event.reason);
        const action = viewPlanCrdtClosedAction(Boolean(accessError), isPersistentEdit());
        if (action === "lock_readonly" && accessError) { session.dismissed = true; clearTimers(); writeLoop.stop(); view.setProps({ editable: () => false }); view.dom.dataset.liveBlockCrdt = "read-only"; setCommitError(plainLiveBlockCommitError(accessError.message)); }
        else if (action === "detach_idle") session.detachCrdtIfIdle();
        else { session.dismissed = true; clearTimers(); emitDraft(false, true); propsRef.current.onCancel(); }
        return;
      }
      if (event.type === "flush_confirmed") {
        const matched = session.hasInFlightFlushOp(event.opId);
        const plan = viewPlanCrdtFlushConfirmed(event.opId, matched ? event.opId : (session.inlineFlushId ?? ""), matched || session.hasInFlightFlush, session.hasUserDocChange);
        if (plan.matches_inline) {
          if (plan.land_in_flight) session.settleFlush(true, event.opId);
          retryCommitRef.current = null; setCommitError((cur) => (cur?.flushId === event.opId ? null : cur));
        }
        if (plan.schedule_auto_commit) scheduleAutoCommit();
        return;
      }
      if (event.type === "error") {
        const matched = Boolean(event.opId && session.hasInFlightFlushOp(event.opId));
        const plan = viewPlanCrdtErrorEvent(Boolean(event.opId), event.opId ?? "", matched ? event.opId! : (session.inlineFlushId ?? ""), session.crdtAttached, session.hasUserDocChange);
        if (plan.ignore) return;
        session.settleFlush(false, event.opId);
        if (plan.set_fallback) { session.crdtFallback = true; view.dom.dataset.liveBlockCrdt = "fallback"; if (plan.schedule_auto_commit) scheduleAutoCommit(); }
        else if (plan.set_retryable_error) {
          session.hasUserDocChange = true;
          retryCommitRef.current = () => { if (!session.dismissed && !view.isDestroyed) { session.hasUserDocChange = true; void commitIfDirty("pause", false); } };
          const baseErr = plainLiveBlockCommitError(event.message);
          setCommitError(baseErr ? { ...baseErr, retryable: true, ...(event.opId ? { flushId: event.opId } : {}) } : null);
        }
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
    const plan = viewPlanDetachCrdtIdle(
      isPersistentEdit(), view.isDestroyed, Boolean(session.crdtSession), !view.isDestroyed && view.hasFocus(),
      session.hasUserDocChange, writeLoop.isInFlight(), Boolean(crdtPoolRef), Boolean(crdtChannelId),
      Boolean(crdtBlockId), Boolean(crdtToken), Boolean(session.crdtSession?.canPark()),
      session.flushedBeforeDestroy, Boolean(session.crdtSession?.hasPendingFlush),
    );
    if (!plan.should_detach || !session.crdtSession) return;
    if (session.crdtAttachTimer !== null) { window.clearTimeout(session.crdtAttachTimer); session.crdtAttachTimer = null; }
    if (session.crdtSyncWaitTimer !== null) { window.clearTimeout(session.crdtSyncWaitTimer); session.crdtSyncWaitTimer = null; }
    session.crdtUnsubscribe?.(); session.crdtUnsubscribe = null;
    if (session.crdtAttached) {
      session.crdtAttached = false;
      view.updateState(EditorState.create({ schema: pageSchema, doc: view.state.doc, plugins: buildBasePlugins() }));
      bumpEditorStateVersion(); syncProgramsIfPresent();
    }
    session.pendingCrdtAttach = false; session.crdtFallback = false; delete view.dom.dataset.liveBlockCrdt;
    const sessionToRelease = session.crdtSession; session.crdtSession = null;
    sessionToRelease.bindComposingGate(null); sessionToRelease.bindInboundDeferGate(null);
    if (plan.pool_action === "park" && crdtPoolRef && crdtChannelId && crdtBlockId && crdtToken) crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, sessionToRelease, { drainFlush: plan.drain_flush });
    else {
      if (plan.pool_action === "evict_and_destroy" && crdtPoolRef && crdtChannelId && crdtBlockId !== null) crdtPoolRef.evict(crdtChannelId, crdtBlockId, { drainFlush: plan.drain_flush });
      sessionToRelease.destroy({ drainFlush: plan.drain_flush });
    }
  };

  const composerFocus = propsRef.current.focusComposerRef;
  if (composerFocus) composerFocus.current = () => { if (!view.hasFocus() && !isImeBusy()) focusEditorAtRef.current({ kind: "end" }); };

  focusEditorAtRef.current = (caret?: LiveBlockCaretTarget, bodyOverride?: string, baselineBody?: string) => {
    if (session.dismissed || view.isDestroyed) return;
    if (bodyOverride !== undefined && !session.crdtAttached) {
      const nextDoc = buildInitialDoc(bodyOverride); const nextMd = editableMarkdownOf(nextDoc);
      const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
      if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true)));
      const resolvedBase = baselineBody !== undefined ? editableMarkdownOf(buildInitialDoc(baselineBody)) : nextMd;
      landBaseline(resolvedBase); session.lastConfirmedServerBody = resolvedBase; session.preHttpCommitServerBody = resolvedBase;
      session.hasUserDocChange = nextMd.trim() !== resolvedBase.trim(); setDraftText(nextMd); setIsEmptyDoc(nextMd.trim().length === 0);
    }
    view.dispatch(view.state.tr.setSelection(resolveInitialSelection(view, caret)).setMeta("liveBlockInit", true));
    view.dom.focus({ preventScroll: true }); view.focus(); recommitFocusedSelection(view.dom); session.ensureCrdtSession();
  };

  syncExternalBodyRef.current = (nextBody: string): boolean => {
    if (!isPersistentEdit() || session.dismissed || view.isDestroyed || view.hasFocus() || session.hasUserDocChange || session.hasInFlightFlush || session.crdtAttached || writeLoop.isInFlight()) return false;
    const nextDoc = buildInitialDoc(nextBody, docCacheRef.current); const nextMd = editableMarkdownOf(nextDoc);
    if (nextMd === editableMarkdownOf(view.state.doc) && nextDoc.eq(view.state.doc)) return true;
    const diffTr = minimalDocDiffTransaction(view.state, nextDoc);
    if (diffTr) view.dispatch(sealKernelTransaction(diffTr.setMeta("liveBlockIdleRefresh", true).setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true)));
    landBaseline(nextMd); session.lastConfirmedServerBody = nextMd; session.preHttpCommitServerBody = nextMd;
    session.hasLocalSessionEdits = false;
    setDraftText(nextMd); setIsEmptyDoc(nextMd.trim().length === 0);
    return true;
  };

  if (propsRef.current.mode === "edit" && propsRef.current.blockId) {
    if (!propsRef.current.suppressChannelPresence && (!isPersistentEdit() || propsRef.current.autoFocus !== false)) {
      session.reportedEditingCursor = true; reportHumanCursorRef.current({ verb: "editing", blockId: propsRef.current.blockId });
    }
    if (session.crdtSession) bindCrdtEvents();
  }
  const unsubscribeAttachmentPicker = subscribeNativeAttachmentPanel(() => {
    if (session.dismissed || view.isDestroyed) return;
    if (isAttachmentPickerActive()) {
      writeLoop.cancelAutoCommit(); session.pendingBlurCommit = false;
      if (session.blurCommitTimer !== null) { window.clearTimeout(session.blurCommitTimer); session.blurCommitTimer = null; }
      return;
    }
    if (uploadingCountRef.current === 0 && session.hasUserDocChange) scheduleAutoCommit();
  });
  if (viewPlanInitialDraftEmit(Boolean(propsRef.current.suppressChannelPresence), isPersistentEdit(), propsRef.current.autoFocus !== false, propsRef.current.mode, session.hasUserDocChange, currentMarkdown())) {
    emitDraft(true, true); ensureKeepaliveTimer();
  }

  return {
    unsubscribeAttachmentPicker, activePendingUploads, activeCommittedAttachmentsByPlace, uploadHandle, liveUploadHandle, unregisterLiveView,
    readViewResources: () => ({ focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken }),
  };
}
