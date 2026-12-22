"use client";

import type { Node as DocNode } from "prosemirror-model";
import { hasTrailingIncompleteTrigger, liveInsertAcceptsDraftChange, liveInsertCommitResolvedAction, liveInsertPostCommitAction, liveInsertUnmountFlushAction, liveMediaShouldClearEditorBuffer } from "@xmatrix/core-mbt";
import { channelPresenceInstances, parseBoundCollaboratorDeclarations, writtenBlockCommands, landedCommandProjection, resolveBlockFlushPlan, shouldBufferCollaborationDeclarationEdit, type LiveBlockDraftInput, type ChannelAttachment } from "@xmatrix/protocol";
import { Selection, TextSelection, type EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { isNodeInsideForeignEditorUi } from "@/components/document/editor-foreign-ui";
import { readEditableDomText, sealKernelTransaction, type DomEnvelopeController } from "./tcb-editor-input-bridge";
import { createDocumentImeGuard, dispatchDeferredImeMetas, flushViewDomObserver } from "@/components/document/document-ime-guard";
import { describeError, UserFacingProblem } from "@/lib/user-facing-error";
import type { DocumentEditorBinding } from "./channel-document-window";
import { isAttachmentPickerActive } from "./composer-attachment-picker";
import { type ComposerField } from "./editor-mention-decorations";
import { composerSendDraft, updateComposerInvocationDraft, type ComposerInvocationDraft } from "./composer-invocation-bindings";
import { documentFileReference, channelMediaUrl, countUnplacedAttachments, sentPictures, withoutPendingPictures } from "./inline-attachments";
import { markdownCursorOffsetsOf, editableMarkdownOf, LIVE_BLOCK_BROADCAST_THROTTLE_MS, LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS, LIVE_BLOCK_KEEPALIVE_MS, planReferenceBindingRewrites, proseMirrorPosOfMarkdownOffset, liveBlockPauseLanding, shouldBufferLiveBlockAutoCommit, shouldKeepLiveBlockOpenOnBlur } from "./live-block-editor-helpers";
import { createLiveBlockWriteLoop, planLiveBlockCommit, type LiveBlockCommitRequest } from "./live-block-write-pipeline";
import { BlockHistory, buildInitialDoc, docHasTable, isInsideCompletionSurface } from "./live-block-editor-utils";
import { attachmentIdFromImageSrc, captureTableScrollOffsets } from "./live-block-node-views";
import { plainLiveBlockCommitError, type LiveBlockBindings, type LiveBlockEditorProps, type LiveBlockCommitMeta } from "./live-block-editor";
import { mountLiveBlockView } from "./live-block-view";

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

export type LiveBlockSession = NonNullable<ReturnType<typeof openLiveBlockSession>>["session"];

export function mountLiveBlockEditor(bindings: LiveBlockBindings) {
  return openLiveBlockSession(bindings)?.destroy;
}

// Own one edit lifetime, including dirty baselines, save ordering, IME and teardown.
function openLiveBlockSession(bindings: LiveBlockBindings) {
  const {
    hostRef, propsRef, docCacheRef, authUserRef, authAccessTokenRef, setLandedDraft, viewRef, setBoundBlockIdState, localLandedAtRef,
    setLocalLandedAt, canPublishDraftRef, picksRef, setPicks, setDraftText, setIsEmptyDoc,
    setCommitError, retryCommitRef, wrapRef, menuRef, openDraftImageIdRef, uploadingCountRef, completionRef,
    setMentionQuery, syncMentionDecorations,
    syncSelectionBarRef, imeGuardRef, mentionOpenRef, sendDraftRef, liveChannelRef,
    committedAttachmentsByPlaceRef, attachedFilesRef, setAttachedFiles, updatePicks,
    resumeAutoCommitRef, reportHumanCursorRef, completionFieldRef, activeCompletionBlockRef,
    setEditorView,
  } = bindings;
  const host = hostRef.current;
  if (!host) return;
  if (host.firstChild) host.replaceChildren();

  const history = new BlockHistory();
  const initialDoc = buildInitialDoc(propsRef.current.initialBody, docCacheRef.current);
  const initialOpenBody = editableMarkdownOf(initialDoc);
  const restoredUploads = Boolean(propsRef.current.initialDraftAttachments?.length);
  let baselineMarkdown = propsRef.current.initialBaselineBody !== undefined
    ? editableMarkdownOf(buildInitialDoc(propsRef.current.initialBaselineBody, docCacheRef.current))
    : initialOpenBody;
  // The landed body: commands it holds keep their landed look; any other is drawn editing.
  let commandRefreshQueued = false;
  const syncLandedDraft = () => {
    setLandedDraft(landedMarkdown());
  };
  const landBaseline = (next: string, targetView?: EditorView) => {
    baselineMarkdown = next;
    syncLandedDraft();
    if (commandRefreshQueued) return;
    commandRefreshQueued = true;
    queueMicrotask(() => {
      commandRefreshQueued = false;
      const currentView = targetView ?? viewRef.current;
      if (currentView && !currentView.isDestroyed) currentView.setProps({});
    });
  };
  let lastConfirmedServerBody = baselineMarkdown;
  // Commands compare against what has landed; a fresh insert has landed nothing until
  // its first commit, even while that POST is still on its way to binding the block.
  const landedMarkdown = (): string =>
    propsRef.current.mode === "edit" || boundBlockId !== null || committedOnce ? baselineMarkdown : "";
  let preHttpCommitServerBody = baselineMarkdown;
  let inFlightFlushMd: string | null = null;
  let hasLocalHttpCommit = false;
  let hasReceivedPostCommitSync = false;
  let hasUserDocChange = Boolean(propsRef.current.initialDirty);
  let deferredCommitAfterIme: { reason: LiveBlockCommitMeta["reason"]; closeAfter: boolean } | null = null;
  let dismissed = false;
  let boundBlockId: string | null = propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null;
  setBoundBlockIdState(boundBlockId);
  localLandedAtRef.current = undefined;
  setLocalLandedAt(undefined);
  let latestResolvedBlockId: string | null = boundBlockId;
  type UnmountFlushSnapshot = {
    readonly markdown: string;
    readonly attachments: readonly ChannelAttachment[];
    readonly picks: ComposerInvocationDraft | undefined;
    readonly clearsCaption: boolean;
  };
  let unmountFlushSnapshot: UnmountFlushSnapshot | null = null;
  const committedAttachmentIds = new Set<string>();
  let committedOnce = false;
  // Once an insert editor begins persisting (`committedOnce`) or binds in place
  // (`boundBlockId`), its text belongs to that server block — never re-publish
  // mid-flight edits into the unsent draft store (which would spawn a duplicate block).
  const canPublishDraft = () => liveInsertAcceptsDraftChange(dismissed, boundBlockId !== null || committedOnce);
  canPublishDraftRef.current = canPublishDraft;
  let crdtAttachTimer: number | null = null;
  let crdtSyncWaitTimer: number | null = null;
  let broadcastTimer: number | null = null;
  let keepaliveTimer: number | null = null;
  let blurCommitTimer: number | null = null;
  let pointerDownOutside = false;
  let pendingBlurCommit = false;
  let restoreFocusOnWindowReturn = false;
  let lastBroadcastAt = 0;
  let lastUserInputAt = 0;
  let crdtSession: DocumentEditorBinding | null = null;
  // Inline feedback belongs to the current editor submission only. The
  // persistent observer still receives the outcome of every operation.
  let inlineFlushId: string | undefined;
  let crdtUnsubscribe: (() => void) | null = null;
  let crdtAttached = false;
  let pendingCrdtAttach = false;
  let crdtFallback = false;
  let flushedBeforeDestroy = false;
  let skipParkOnUnmount = false;

  const isCrdtActive = (): boolean => Boolean(
    crdtSession && crdtAttached && !crdtFallback && crdtSession.synced,
  );

  const initialPicks = updateComposerInvocationDraft(propsRef.current.initialInvocationDraft, initialOpenBody);
  const prevPicks = picksRef.current;
  picksRef.current = initialPicks;
  if (
    prevPicks !== initialPicks
    && !(prevPicks?.body === initialPicks?.body && prevPicks?.bindings.length === initialPicks?.bindings.length && initialPicks?.bindings.length === 0)
  ) {
    setPicks(initialPicks);
  }
  setDraftText(initialOpenBody);
  syncLandedDraft();
  setIsEmptyDoc(!initialOpenBody.trim());
  setCommitError(null);
  const isPersistentEdit = () => Boolean(propsRef.current.persistent && propsRef.current.mode === "edit");
  let hadFocusSinceMount = !isPersistentEdit() || propsRef.current.autoFocus !== false;
  let emittedActiveDraft = false;
  let reportedEditingCursor = false;
  let windowListenersAttached = false;

  const clearEditTimers = () => {
    writeLoop.cancelAutoCommit();
    for (const timer of [crdtAttachTimer, broadcastTimer]) {
      if (timer !== null) window.clearTimeout(timer);
    }
    crdtAttachTimer = null;
    broadcastTimer = null;
  };

  const clearTimers = () => {
    clearEditTimers();
    if (crdtSyncWaitTimer !== null) {
      window.clearTimeout(crdtSyncWaitTimer);
      crdtSyncWaitTimer = null;
    }
    if (keepaliveTimer !== null) {
      window.clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
    if (blurCommitTimer !== null) {
      window.clearTimeout(blurCommitTimer);
      blurCommitTimer = null;
    }
  };

  const isAttachTriggerNode = (node: Node | null): boolean => {
    if (!node) return false;
    const el = node instanceof Element ? node : node.parentElement;
    return Boolean(el?.closest('[data-live-block-attach-trigger="true"]'));
  };

  const isOwnHostNode = (node: Node): boolean => {
    if (!host.contains(node)) return false;
    const editorRoot = view && !view.isDestroyed ? view.dom : null;
    return editorRoot && editorRoot.contains(node)
      ? !isNodeInsideForeignEditorUi(editorRoot, node)
      : !isNodeInsideForeignEditorUi(host, node);
  };

  const isInsideEditorSurface = (node: Node | null): boolean => {
    if (!node) return false;
    // Interactive widgets and nested editors mounted inside `view.dom` (inline comments,
    // embedded Memory windows, Norn open cards, GitHub file embeds) belong to their
    // own surface — never treat moving focus into them as staying inside this editor.
    if (host.contains(node)) {
      return isOwnHostNode(node);
    }
    return Boolean(
      wrapRef.current?.contains(node)
      || bindings.commandBarRef.current?.contains(node)
      || menuRef.current?.contains(node)
      || isInsideCompletionSurface(node)
      || isAttachTriggerNode(node)
      || Boolean((node instanceof Element ? node : node.parentElement)?.closest(".app-attachment-lightbox, .app-invocation-popup, .app-invocation-inspector")),
    );
  };

  const scheduleBlurCommit = () => {
    if (blurCommitTimer !== null) {
      window.clearTimeout(blurCommitTimer);
    }
    blurCommitTimer = window.setTimeout(() => {
      blurCommitTimer = null;
      pendingBlurCommit = false;
      if (dismissed || view.isDestroyed) return;
      if (openDraftImageIdRef.current !== null) return;
      if (isInsideEditorSurface(document.activeElement)) return;
      const attachmentPickerOpen = isAttachmentPickerActive();
      if (
        shouldKeepLiveBlockOpenOnBlur({
          hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
          hasRelatedTarget: false,
          pointerDownOutside,
          attachmentPickerOpen,
        })
      ) {
        if (!attachmentPickerOpen) {
          restoreFocusOnWindowReturn = true;
          if (uploadingCountRef.current === 0) {
            commitIfDirty("pause", false);
          }
        }
        return;
      }
      if (propsRef.current.completion?.enabled) {
        completionRef.current.setCursor(-1);
      }
      setMentionQuery(null);
      if (uploadingCountRef.current > 0) return;
      deferredCommitAfterIme = null;
      flushViewDomObserver(view);
      imeGuard.settleNow(view);
      if (dismissed || view.isDestroyed) return;
      commitIfDirty("blur", true);
      if (isPersistentEdit() && !view.hasFocus() && !restoreFocusOnWindowReturn && !hasUserDocChange) {
        detachActiveWindowListeners();
        stopKeepaliveTimer();
      }
    }, 0);
  };

  const onWindowPointerDown = (event: PointerEvent) => {
    const target = event.target instanceof Node ? event.target : null;
    if (isInsideEditorSurface(target)) return;
    restoreFocusOnWindowReturn = false;
    pointerDownOutside = true;
  };
  const onWindowPointerEnd = () => {
    if (!pointerDownOutside) return;
    pointerDownOutside = false;
    if (pendingBlurCommit) {
      scheduleBlurCommit();
    }
  };
  const onWindowFocus = () => {
    if (!restoreFocusOnWindowReturn || dismissed || view.isDestroyed) return;
    restoreFocusOnWindowReturn = false;
    const active = document.activeElement;
    if (
      !active
      || active === document.body
      || active === document.documentElement
      || isOwnHostNode(active)
    ) {
      view.dom.focus({ preventScroll: true });
      view.focus();
    }
  };
  const attachActiveWindowListeners = () => {
    if (windowListenersAttached) return;
    windowListenersAttached = true;
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("pointerup", onWindowPointerEnd, true);
    window.addEventListener("pointercancel", onWindowPointerEnd, true);
    window.addEventListener("blur", onWindowPointerEnd);
    window.addEventListener("focus", onWindowFocus);
  };
  const detachActiveWindowListeners = () => {
    if (!windowListenersAttached) return;
    windowListenersAttached = false;
    window.removeEventListener("pointerdown", onWindowPointerDown, true);
    window.removeEventListener("pointerup", onWindowPointerEnd, true);
    window.removeEventListener("pointercancel", onWindowPointerEnd, true);
    window.removeEventListener("blur", onWindowPointerEnd);
    window.removeEventListener("focus", onWindowFocus);
  };
  const ensureKeepaliveTimer = () => {
    if (keepaliveTimer !== null || dismissed) return;
    keepaliveTimer = window.setInterval(() => {
      if (document.hidden) return;
      if (!dismissed && !view.isDestroyed && !isImeBusy() && (!isPersistentEdit() || view.hasFocus() || hasUserDocChange)) {
        emitDraft(true, true);
      }
    }, LIVE_BLOCK_KEEPALIVE_MS);
  };
  const stopKeepaliveTimer = () => {
    if (keepaliveTimer !== null) {
      window.clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
  };
  if (!isPersistentEdit() || propsRef.current.autoFocus !== false) {
    attachActiveWindowListeners();
  }

  const currentMarkdown = (targetView: EditorView = view) => editableMarkdownOf(targetView.state.doc);
  let stagedAppendAnchorMd: string | null = null;
  let lastSeenStagedAppend: string | null = null;

  const ensureStagedAppendAnchor = (targetView: EditorView = view) => {
    const nextAppend = propsRef.current.stagedAppendMarkdown || null;
    if (nextAppend !== lastSeenStagedAppend) {
      lastSeenStagedAppend = nextAppend;
      stagedAppendAnchorMd = nextAppend ? currentMarkdown(targetView) : null;
    }
  };

  const insertStagedAppendAtEnd = (targetView: EditorView, trailingText = ""): boolean => {
    const appendMd = propsRef.current.stagedAppendMarkdown;
    if (!appendMd || targetView.isDestroyed) return false;
    const baseMd = currentMarkdown(targetView).trimEnd();
    const combined = baseMd
      ? `${baseMd}\n\n${appendMd}${trailingText}`
      : `${appendMd}${trailingText}`;
    const nextDoc = buildInitialDoc(combined);
    const tr = targetView.state.tr.replaceWith(0, targetView.state.doc.content.size, nextDoc.content);
    tr.setSelection(Selection.atEnd(tr.doc));
    tr.setMeta("liveBlockSync", true);
    tr.setMeta("liveBlockExternal", true);
    targetView.dispatch(sealKernelTransaction(tr));
    hasUserDocChange = true;
    setDraftText(editableMarkdownOf(targetView.state.doc));
    setIsEmptyDoc(false);
    stagedAppendAnchorMd = null;
    lastSeenStagedAppend = null;
    propsRef.current.onStagedAppendConsumed?.();
    propsRef.current.onUserInputEngaged?.();
    return true;
  };

  const materializeStagedLeadInView = (targetView: EditorView = view): string | null => {
    const lead = propsRef.current.stagedLeadMarkdown;
    if (!lead || propsRef.current.mode !== "insert" || boundBlockId !== null) return null;
    if (!targetView.isDestroyed) {
      const leadDoc = buildInitialDoc(lead.trimEnd());
      if (leadDoc.content.size > 0) {
        const tr = targetView.state.tr.insert(0, leadDoc.content);
        tr.setMeta("liveBlockSync", true);
        tr.setMeta("liveBlockExternal", true);
        targetView.dispatch(sealKernelTransaction(tr));
        const updatedMd = editableMarkdownOf(targetView.state.doc);
        setDraftText(updatedMd);
        setIsEmptyDoc(updatedMd.trim().length === 0);
      }
    }
    propsRef.current.onStagedLeadConsumed?.();
    return lead;
  };

  const materializeLeadRef = propsRef.current.materializeLeadRef;
  if (materializeLeadRef) {
    materializeLeadRef.current = () => {
      if (dismissed || view.isDestroyed) return false;
      return materializeStagedLeadInView(view) !== null;
    };
  }

  const reportConfirmedDraft = (targetView: EditorView = view) => {
    if (
      dismissed
      || targetView.isDestroyed
      || propsRef.current.mode !== "insert"
      || boundBlockId !== null
      || committedOnce
      || isImeBusy(targetView)
      || !propsRef.current.onConfirmedDraftChange
    ) {
      return;
    }
    const rawMd = currentMarkdown(targetView).trim();
    if (!rawMd) {
      propsRef.current.onConfirmedDraftChange("");
      return;
    }
    const lead = propsRef.current.stagedLeadMarkdown ?? "";
    propsRef.current.onConfirmedDraftChange(lead ? `${lead}${rawMd}` : rawMd);
  };

  let earlyInsertedCount = 0;

  const seedEarlyInputRef = propsRef.current.seedEarlyInputRef;
  if (seedEarlyInputRef) {
    seedEarlyInputRef.current = (text: string, shouldFocus = false, appendAtEnd = false) => {
      if (dismissed || view.isDestroyed || !text) return;
      ensureStagedAppendAnchor(view);
      if (propsRef.current.stagedAppendMarkdown && insertStagedAppendAtEnd(view, text)) {
        if (shouldFocus) {
          view.dom.focus({ preventScroll: true });
          view.focus();
        }
        scheduleAutoCommit();
        return;
      }
      // Initial pre-handoff keystrokes came strictly BEFORE keystrokes typed directly
      // into ProseMirror (`!appendAtEnd`), so insert at the advancing prefix cursor
      // (`startPos + earlyInsertedCount`). Re-captured keystrokes after the composer
      // was already focused once (`appendAtEnd`) append at the caret / end of the doc.
      const startPos = Selection.atStart(view.state.doc).from;
      const endPos = Selection.atEnd(view.state.doc).from;
      const insertPos = appendAtEnd
        ? Math.max(startPos, Math.min(endPos, view.state.selection.to))
        : Math.min(endPos, startPos + earlyInsertedCount);
      const wasAtEnd = view.state.selection.from >= endPos;
      const tr = view.state.tr.insertText(text, insertPos, insertPos);
      if (!appendAtEnd) earlyInsertedCount += text.length;
      if (appendAtEnd) {
        tr.setSelection(TextSelection.create(tr.doc, insertPos + text.length));
      } else if (wasAtEnd || shouldFocus) {
        tr.setSelection(Selection.atEnd(tr.doc));
      }
      view.dispatch(sealKernelTransaction(tr));
      if (shouldFocus) {
        view.dom.focus({ preventScroll: true });
        view.focus();
      }
      reportConfirmedDraft(view);
      scheduleAutoCommit();
    };
  }

  let composingDraft = false;
  const deferComposingDraft = (activeView: EditorView, beforeMentionInput?: EditorState) => {
    if ((!propsRef.current.stagedLeadMarkdown && !beforeMentionInput) || !isImeBusy(activeView)) return false;
    // The portal and its mapped widget must read the same pre-composition
    // declaration. Keep one undo point for the whole local word.
    if (beforeMentionInput && !composingDraft && !crdtAttached) {
      const { doc, selection } = beforeMentionInput;
      history.record({ doc, from: selection.from, to: selection.to });
    }
    composingDraft = true;
    return true;
  };

  const syncUiAfterIme = (activeView: EditorView) => {
    // Browser composition has settled. Presence can repaint even when the
    // input envelope still needs confirmation before publishing the text.
    syncMentionDecorations(activeView);
    if (isImeBusy(activeView)) return;
    if (composingDraft) {
      composingDraft = false;
      // Reparse even when a cancelled composition left the same React inputs.
      activeView.setProps({});
      const confirmed = currentMarkdown(activeView);
      if (confirmed.trim()) propsRef.current.onUserInputEngaged?.();
      setDraftText(confirmed);
      updatePicks(updateComposerInvocationDraft(picksRef.current, confirmed));
      if (canPublishDraft()) propsRef.current.onBodyChange?.(confirmed, attachedFilesRef.current);
    }
    ensureStagedAppendAnchor(activeView);
    const pendingAppend = propsRef.current.stagedAppendMarkdown;
    if (pendingAppend && stagedAppendAnchorMd !== null) {
      const nowMd = currentMarkdown(activeView);
      if (nowMd.length > stagedAppendAnchorMd.length && nowMd.startsWith(stagedAppendAnchorMd)) {
        const added = nowMd.slice(stagedAppendAnchorMd.length);
        if (added.trim().length > 0) {
          const base = stagedAppendAnchorMd.trimEnd();
          const combined = base ? `${base}\n\n${pendingAppend}${added}` : `${pendingAppend}${added}`;
          const nextDoc = buildInitialDoc(combined);
          const tr = activeView.state.tr.replaceWith(0, activeView.state.doc.content.size, nextDoc.content);
          tr.setSelection(Selection.atEnd(tr.doc));
          tr.setMeta("liveBlockSync", true);
          tr.setMeta("liveBlockExternal", true);
          activeView.dispatch(sealKernelTransaction(tr));
          hasUserDocChange = true;
          setDraftText(editableMarkdownOf(activeView.state.doc));
          setIsEmptyDoc(false);
          stagedAppendAnchorMd = null;
          lastSeenStagedAppend = null;
          propsRef.current.onStagedAppendConsumed?.();
        }
      }
    }
    if (deferredCommitAfterIme) {
      const deferred = deferredCommitAfterIme;
      deferredCommitAfterIme = null;
      const committed = commitIfDirty(deferred.reason, deferred.closeAfter);
      if (committed && deferred.closeAfter) return;
    }
    if (pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
      scheduleCrdtAttach();
    }
    updateMentionMenu(activeView);
    syncSelectionBarRef.current(activeView);
    emitDraft(true, false, activeView);
    reportConfirmedDraft(activeView);
    scheduleAutoCommit();
  };
  let tcbDomEnvelope: DomEnvelopeController | null = null;
  const imeGuard = createDocumentImeGuard({
    getCandidatePhase: () => tcbDomEnvelope?.getImeState().core.phase,
    getView: () => viewRef.current,
    onEnterComposition: () => {
      if (propsRef.current.completion?.enabled) {
        completionRef.current.dismissLaunchContinuation();
      }
      clearEditTimers();
      ensureStagedAppendAnchor(view);
    },
    onBareImeKey: () => {
      writeLoop.cancelAutoCommit();
      if (crdtAttachTimer !== null) {
        window.clearTimeout(crdtAttachTimer);
        crdtAttachTimer = null;
      }
    },
    onBareImeKeySettled: (activeView) => {
      if (dismissed) return;
      crdtSession?.flushPendingIfReady();
      syncUiAfterIme(activeView);
    },
    onSettled: (activeView, deferredMetas) => {
      if (dismissed) return;
      crdtSession?.flushPendingIfReady();
      if (deferredMetas.length > 0) {
        dispatchDeferredImeMetas(activeView, deferredMetas);
      }
      syncUiAfterIme(activeView);
    },
    onInputIdle: (activeView, deferredMetas) => {
      if (dismissed) return;
      crdtSession?.flushDeferredInbound();
      if (deferredMetas.length > 0) {
        dispatchDeferredImeMetas(activeView, deferredMetas);
      }
      if (pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
        scheduleCrdtAttach();
      }
    },
  });
  imeGuardRef.current = imeGuard;
  const isImeBusy = (targetView: EditorView = view): boolean => imeGuard.isBusy(targetView);
  const isAnyCompletionOpen = () => Boolean(
    (propsRef.current.completion?.enabled && (completionRef.current.isCompletionOpen || completionRef.current.isCompletionLoading))
    || mentionOpenRef.current,
  );

  const emitDraft = (active: boolean, immediate = false, targetView: EditorView = view, selectionOnly = false) => {
    const p = propsRef.current;
    if (p.suppressChannelPresence) return;
    const sendNow = () => {
      broadcastTimer = null;
      if (targetView.isDestroyed) return;
      // The opening POST owns the insert after it starts. Wait for its block id
      // before publishing further text, so it cannot reappear as a second row.
      if (active && p.mode === "insert" && committedOnce && !boundBlockId) return;
      if (active) emittedActiveDraft = true;
      lastBroadcastAt = Date.now();
      const { from, to, head } = targetView.state.selection;
      const target = p.mode === "insert" && boundBlockId
        ? { ...p, mode: "edit" as const, blockId: boundBlockId }
        : p;
      sendDraftRef.current(buildDraftPayload(target, targetView.state.doc, from, to, head, active));
    };
    if (!active || immediate) {
      if (broadcastTimer !== null) {
        window.clearTimeout(broadcastTimer);
        broadcastTimer = null;
      }
      sendNow();
      return;
    }
    const throttleMs = selectionOnly ? LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS : LIVE_BLOCK_BROADCAST_THROTTLE_MS;
    const elapsed = Date.now() - lastBroadcastAt;
    if (elapsed >= throttleMs) {
      sendNow();
    } else if (broadcastTimer === null) {
      broadcastTimer = window.setTimeout(sendNow, throttleMs - elapsed);
    }
  };

  const buildCommitPayload = (
    rawMd: string,
    reason: LiveBlockCommitMeta["reason"],
    attachments: readonly ChannelAttachment[],
    keepOpen = false,
    rawText?: string,
  ) => {
    const trimmed = rawMd.trim();
    const sent = trimmed ? composerSendDraft(picksRef.current, trimmed) : { body: "" };
    const meta: LiveBlockCommitMeta = {
      reason,
      ...(keepOpen ? { keepOpen } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(rawText !== undefined ? { rawText } : {}),
    };
    return { body: sent.body, meta };
  };

  const isZeroAgentChannel = (): boolean => {
    const live = liveChannelRef.current;
    if (live) return channelPresenceInstances(live.presence).length === 0;
    return Boolean(propsRef.current.startsConversation);
  };

  const buildAttachmentPlaceMap = (
    newAttachments: readonly ChannelAttachment[],
  ): { readonly totalCount: number; readonly placeById: Map<string, number> } => {
    const placeById = new Map<string, number>();
    const existing = propsRef.current.existingAttachments ?? [];
    let totalCount = existing.length;
    for (let i = 0; i < existing.length; i += 1) {
      const id = existing[i]?.id;
      if (id && !placeById.has(id)) placeById.set(id, i + 1);
    }
    for (const [place, item] of committedAttachmentsByPlaceRef.current) {
      if (place > totalCount) totalCount = place;
      if (item.id && !placeById.has(item.id)) placeById.set(item.id, place);
    }
    for (const item of newAttachments) {
      if (!item.id || placeById.has(item.id)) continue;
      totalCount += 1;
      placeById.set(item.id, totalCount);
    }
    return { totalCount, placeById };
  };

  const normalizeAttachmentRefs = (markdown: string, newAttachments: readonly ChannelAttachment[]): string => {
    if (!markdown.includes("](attachment:")) return markdown;
    const { totalCount, placeById } = buildAttachmentPlaceMap(newAttachments);
    if (totalCount === 0) return markdown;
    return sentPictures(
      { body: markdown, selections: [] },
      (ref) => {
        const place = /^[1-9][0-9]*$/u.test(ref) ? Number(ref) : placeById.get(ref);
        if (!place || place > totalCount) return undefined;
        const file = propsRef.current.existingAttachments?.[place - 1]
          ?? committedAttachmentsByPlaceRef.current.get(place)
          ?? newAttachments.find(item => item.id === ref);
        return channelMediaUrl(file) ?? place;
      },
    ).body;
  };

  const rewriteInlineAttachmentRefsInDoc = (placeById: ReadonlyMap<string, number>) => {
    if (view.isDestroyed || placeById.size === 0) return;
    const updates: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
    view.state.doc.descendants((node, pos) => {
      if (node.type.name !== "image") return true;
      const refId = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
      if (!refId || /^[1-9][0-9]*$/u.test(refId)) return true;
      const place = placeById.get(refId);
      if (place === undefined) return true;
      updates.push({
        pos,
        attrs: {
          ...node.attrs,
          src: channelMediaUrl(committedAttachmentsByPlaceRef.current.get(place)) ?? `attachment:${place}`,
        },
      });
      return true;
    });
    if (updates.length === 0) return;
    const tr = view.state.tr;
    for (const update of updates) {
      tr.setNodeMarkup(update.pos, undefined, update.attrs);
    }
    tr.setMeta("liveBlockSync", true);
    tr.setMeta("liveBlockAttachmentRewrite", true);
    view.dispatch(sealKernelTransaction(tr));
  };

  const releaseBoundOwnership = (releasePendingInsert = false) => {
    if (propsRef.current.mode === "insert" && boundBlockId) {
      const released = boundBlockId;
      boundBlockId = null;
      setBoundBlockIdState(null);
      if (!view.isDestroyed) {
        view.dom.setAttribute("data-live-block-editor", propsRef.current.mode);
        if (propsRef.current.blockId) {
          view.dom.setAttribute("data-live-block-id", propsRef.current.blockId);
        } else {
          view.dom.removeAttribute("data-live-block-id");
        }
      }
      propsRef.current.onReleaseBoundBlock?.(released);
    } else if (releasePendingInsert && propsRef.current.mode === "insert" && committedOnce) {
      propsRef.current.onReleaseBoundBlock?.(latestResolvedBlockId ?? undefined);
    }
  };


  let detachCrdtIfIdle: () => void = () => {};
  let ensureCrdtSession: () => void = () => {};
  let pointerDownActive = false;
  let pendingUnfocusedCellClick: { readonly left: number; readonly top: number; readonly cell: HTMLElement } | null = null;

  const settlePersistentIdle = (blurView = false) => {
    clearTimers();
    emitDraft(false, true);
    if (blurView && !view.isDestroyed && view.hasFocus()) {
      view.dom.blur();
    }
    detachCrdtIfIdle();
  };

  const dismissAndClose = () => {
    if (isPersistentEdit()) {
      settlePersistentIdle(true);
      return;
    }
    dismissed = true;
    writeLoop.stop();
    clearTimers();
    emitDraft(false, true);
    releaseBoundOwnership(true);
    propsRef.current.onCancel();
  };

  const recordCommittedAttachments = (
    boundAttachments: readonly ChannelAttachment[],
    placeById: ReadonlyMap<string, number> | null,
    clearEditorBuffer: boolean,
    rewriteInDoc = true,
  ) => {
    const committedIds = new Set(boundAttachments.map((item) => item.id));
    for (const id of committedIds) committedAttachmentIds.add(id);
    if (placeById && boundAttachments.length > 0) {
      for (const item of boundAttachments) {
        const place = placeById.get(item.id);
        if (place !== undefined) {
          committedAttachmentsByPlaceRef.current.set(place, item);
        }
      }
      if (rewriteInDoc) {
        rewriteInlineAttachmentRefsInDoc(placeById);
        landBaseline(normalizeAttachmentRefs(baselineMarkdown, boundAttachments));
      }
    }
    if (clearEditorBuffer && boundAttachments.length > 0) {
      const nextAttached = attachedFilesRef.current.filter((item) => !committedIds.has(item.id));
      attachedFilesRef.current = nextAttached;
      setAttachedFiles(nextAttached);
    }
  };

  const canonicalizeReferenceBindingsInDoc = (): string => {
    const currentMd = currentMarkdown();
    const planned = planReferenceBindingRewrites(currentMd, picksRef.current);
    if (planned.rewritesDescending.length === 0) return currentMd;
    const tr = view.state.tr;
    for (const rewrite of planned.rewritesDescending) {
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.start, currentMd);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.end, currentMd);
      tr.insertText(rewrite.reference, pmFrom, pmTo);
    }
    tr.setMeta("liveBlockSync", true);
    view.dispatch(sealKernelTransaction(tr));
    updatePicks(planned.nextDraft);
    return currentMarkdown();
  };

  let openingCommitNeedsRetry = false;
  let failedDoc: DocNode | undefined;
  const rollbackFailedCommit = (
    error: unknown,
    prevBaseline: string,
    prevDirty: boolean,
    restoreAttachments?: readonly ChannelAttachment[],
    restorePicks?: ComposerInvocationDraft,
    prevLocalLandedAt?: string,
  ) => {
    if (propsRef.current.mode === "insert" && !boundBlockId) committedOnce = false;
    // A failed save is retried by new input or an explicit action, never
    // by its own completion callback in a tight microtask loop.
    failedDoc = view.state.doc;
    writeLoop.clearQueued();
    localLandedAtRef.current = prevLocalLandedAt;
    setLocalLandedAt(prevLocalLandedAt);
    landBaseline(prevBaseline);
    hasUserDocChange = prevDirty || true;
    dismissed = false;
    if (restoreAttachments && restoreAttachments.length > 0) setAttachedFiles([...restoreAttachments]);
    if (restorePicks) updatePicks(restorePicks);
    const failureAction = propsRef.current.mode === "insert" ? "Couldn't send the message" : "That didn't work";
    const described = describeError(error, failureAction);
    setCommitError(described ? {
      text: described.message,
      retryable: described.retryable,
      requiresSignIn: Boolean(described.requiresSignIn),
      ...(described.reference ? { reference: described.reference } : {}),
      ...(described.report ? { report: described.report } : {}),
      canRetryCommit: true,
      failedAccountId: authUserRef.current?.id ?? null,
      failedAccessToken: authAccessTokenRef.current ?? null,
    } : null);
    if (!view.isDestroyed) {
      if (canPublishDraft()) propsRef.current.onBodyChange?.(currentMarkdown(), attachedFilesRef.current);
      emitDraft(true, true);
      view.focus();
    }
  };

  // Only unsent confirmations can wait for this binding. A transmitted FLUSH
  // owns its own receipt and must never be retried here.
  let pendingConfirmation: {
    binding: DocumentEditorBinding;
    doc: DocNode;
    landed: string;
    closeAfter: boolean;
  } | null = null;
  const resumeConfirmation = (beforeSync: DocNode): boolean => {
    const pending = pendingConfirmation;
    pendingConfirmation = null;
    if (!pending || pending.binding !== crdtSession || !isCrdtActive() || dismissed || view.isDestroyed
      || !view.editable || !view.hasFocus() || isImeBusy() || pending.doc !== beforeSync
      || !pending.doc.eq(view.state.doc) || pending.landed !== landedMarkdown()) return false;
    return commitIfDirty("shortcut", pending.closeAfter);
  };

  const executeCommitRequest = (request: LiveBlockCommitRequest): boolean | Promise<void> => {
    const { reason } = request;
    // First reconcile the immutable opening send, then land any later typing
    // as an edit to its block. Closing here would drop that later typing.
    const persistentEdit = isPersistentEdit();
    const closeAfter = request.closeAfter && !openingCommitNeedsRetry && !persistentEdit;
    const shouldSettlePersistentAfter = request.closeAfter && persistentEdit;
    if (dismissed || uploadingCountRef.current > 0 || view.isDestroyed) return false;
    if (openingCommitNeedsRetry && reason !== "shortcut") return false;
    const isBoundInsert = propsRef.current.mode === "insert" && boundBlockId !== null;
    failedDoc = undefined;
    const rawMd = currentMarkdown();
    const allAttachments = attachedFilesRef.current;
    const attachments = isBoundInsert
      ? allAttachments.filter((item) => !committedAttachmentIds.has(item.id))
      : allAttachments;
    const remainingExistingAttachments = (propsRef.current.existingAttachments ?? []).length;
    const unplacedExistingAttachments = countUnplacedAttachments(baselineMarkdown, propsRef.current.existingAttachments ?? []);
    const canDeleteEmpty = Boolean(
      (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
      || (isBoundInsert && propsRef.current.onDeleteBoundBlock),
    );
    const zeroAgentChannel = isZeroAgentChannel();

    const decision = planLiveBlockCommit({
      mode: propsRef.current.mode,
      isBoundInsert,
      committedOnce,
      reason,
      closeAfter,
      rawMd,
      baselineMarkdown,
      landedMarkdown: landedMarkdown(),
      hasUserDocChange,
      initialDirty: Boolean(propsRef.current.initialDirty),
      allowUnchangedShortcutCommit: propsRef.current.allowUnchangedShortcutCommit,
      totalAttachmentCount: allAttachments.length + unplacedExistingAttachments,
      // Restored files are part of the opening draft. A new upload marks
      // hasUserDocChange, but merely mounting or blurring the draft must not send it.
      pendingAttachmentCount: restoredUploads && !hasUserDocChange ? 0 : attachments.length,
      isZeroAgentChannel: zeroAgentChannel,
      canDeleteEmpty,
      startsConversation: Boolean(propsRef.current.startsConversation),
    });

    if (decision.kind === "reject_incomplete") {
      setCommitError(plainLiveBlockCommitError(decision.errorMessage));
      return false;
    }
    if (decision.kind === "noop" || decision.kind === "hold") {
      if (decision.shouldDismiss) dismissAndClose();
      return false;
    }
    if (decision.kind === "delete_empty") {
      const flushReason = reason === "keepup" ? "pause" : reason;
      // Hub's `ChannelBlockSession` DO refuses empty tombstones whenever `hasAttachments` is true,
      // so deleting all inline media of an attachment-bearing block recalls via HTTP `DELETE` instead.
      if (
        remainingExistingAttachments === 0
        && isCrdtActive()
        && propsRef.current.mode === "edit"
        && propsRef.current.onDeleteEmptyBlock
      ) {
        const deleteFlush = crdtSession!.flushDelete(flushReason);
        if (deleteFlush) {
          flushedBeforeDestroy = true;
          skipParkOnUnmount = true;
          dismissed = true;
          writeLoop.stop();
          clearTimers();
          emitDraft(false, true);
          releaseBoundOwnership();
          void propsRef.current.onDeleteEmptyBlock({
            crdtFlushed: true,
            settled: deleteFlush.settled,
            commandId: deleteFlush.commandId,
            ...(deleteFlush.expectedEntityVersion !== undefined
              ? { expectedEntityVersion: deleteFlush.expectedEntityVersion }
              : {}),
          });
          return true;
        }
      }
      const activeBoundId = isBoundInsert ? boundBlockId : null;
      skipParkOnUnmount = true;
      dismissed = true;
      writeLoop.stop();
      clearTimers();
      emitDraft(false, true);
      releaseBoundOwnership();
      if (activeBoundId && propsRef.current.onDeleteBoundBlock) {
        void propsRef.current.onDeleteBoundBlock(activeBoundId);
        return true;
      }
      if (propsRef.current.onDeleteEmptyBlock) {
        void propsRef.current.onDeleteEmptyBlock({ crdtFlushed: false });
        return true;
      }
      propsRef.current.onCancel();
      return true;
    }

    const {
      body: md,
      holdsCommands,
      shouldCloseAfter,
      landsInPlace,
      suppressAutoSummon,
      hasPendingShortcutCommands,
    } = decision;
    if (reason === "shortcut" && propsRef.current.completion?.enabled) {
      completionRef.current.dismissCompletion();
    }

    const prevLocalLandedAt = localLandedAtRef.current;
    const recordCommandLanding = (landedBody: string) => {
      if (holdsCommands || suppressAutoSummon || decision.hasIncompleteCommands) return;
      if (!hasPendingShortcutCommands && !/[@＠]/u.test(landedBody)) return;
      const landedAt = new Date().toISOString();
      localLandedAtRef.current = landedAt;
      setLocalLandedAt(landedAt);
    };

    // Single-writer per-block Y.Doc CRDT flush path: once CRDT is active, ALL edits
    // (prose, #channel/[[page]] references, attachments, and declarative `@` summons)
    // flow strictly through Y.Doc + FLUSH — never a racing HTTP body PATCH.
    const hasReferenceBindings = Boolean(picksRef.current?.bindings.length);
    const addressed = attachments.every(file => {
      const ref = documentFileReference(file);
      return ref && rawMd.includes(ref);
    });
    const canAttachViaCrdt = addressed || Boolean(propsRef.current.crdtSession?.onAttachAttachments);
    const firstAppend = propsRef.current.crdtSession?.appendAtTail && !isBoundInsert && propsRef.current.mode === "insert";
    const appendThroughDocument = firstAppend && addressed && crdtSession?.append && !crdtFallback && !crdtSession.fallback;
    // A reconnecting editor still owns its writes. Do not fall through to HTTP.
    const documentWrite = appendThroughDocument || (!firstAppend && crdtAttached && !crdtFallback && canAttachViaCrdt);
    if (documentWrite && !isCrdtActive()) {
      if (hasPendingShortcutCommands && crdtSession && request.shortcutBody === rawMd.trim()) {
        pendingConfirmation = { binding: crdtSession, doc: view.state.doc, landed: landedMarkdown(), closeAfter: request.closeAfter };
      }
      return false;
    }
    pendingConfirmation = null;
    if (appendThroughDocument && hasReferenceBindings) canonicalizeReferenceBindingsInDoc();
    if (!firstAppend && isCrdtActive() && canAttachViaCrdt) {
      if (!hasUserDocChange && !hasPendingShortcutCommands && attachments.length === 0) {
        if (shouldCloseAfter || shouldSettlePersistentAfter) dismissAndClose();
        return false;
      }
      const flushReason = reason === "keepup" ? "pause" : reason;
      let flushMd = md;
      if (hasReferenceBindings) {
        const canonicalDocMd = canonicalizeReferenceBindingsInDoc();
        const refreshedPlan = resolveBlockFlushPlan(reason, landedMarkdown(), canonicalDocMd);
        flushMd = refreshedPlan.action === "commit" ? refreshedPlan.body : canonicalDocMd;
      }
      const flushId = crypto.randomUUID();
      const finalizeCrdtFlush = (committedBody: string, meta: LiveBlockCommitMeta) => {
        inlineFlushId = flushId;
        if (isBoundInsert) {
          if (shouldCloseAfter) {
            flushedBeforeDestroy = true;
            dismissAndClose();
          }
          return;
        }
        if (shouldCloseAfter) {
          flushedBeforeDestroy = true;
          dismissed = true;
          writeLoop.stop();
          clearTimers();
          emitDraft(false, true);
          return propsRef.current.onCommit(committedBody, { ...meta, flushId });
        }
        if (shouldSettlePersistentAfter) {
          clearTimers();
          emitDraft(false, true);
          const result = propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
          void Promise.resolve(result).finally(() => {
            if (!view.isDestroyed && !view.hasFocus() && !hasUserDocChange) detachCrdtIfIdle();
          });
          return result;
        }
        // Notify parent row immediately on pause/keepup/unmount CRDT flushes so Read mode
        // holds the flushed body even if the user clicks away before Hub's `committed` notice
        // arrives (preventing a flash or apparent loss back to the previous PG snapshot).
        void propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
        return undefined;
      };
      if (attachments.length === 0) {
        const sent = crdtSession!.flush({
          reason: flushReason, commandId: flushId,
        });
        if (sent) {
          recordCommandLanding(flushMd);
          inFlightFlushMd = flushMd;
          hasUserDocChange = holdsCommands;
          setCommitError(null);
          const { body, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
          void finalizeCrdtFlush(body, meta);
          return true;
        }
        // Single-writer invariant: while CRDT is attached, never fall through to a racing
        // HTTP PATCH if FLUSH could not be sent right now (e.g. awaiting epoch handshake).
        // Edits stay safely in Y.Doc until the socket finishes syncing or transitions to fallback.
        return false;
      } else {
        const prevBaseline = baselineMarkdown;
        const prevDirty = hasUserDocChange;
        const prevPicks = picksRef.current;
        const attachmentPlaceMap = buildAttachmentPlaceMap(attachments).placeById;
        const { body: builtBody, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
        const wireBody = normalizeAttachmentRefs(builtBody, attachments);
        recordCommandLanding(flushMd);
        landBaseline(flushMd);
        hasUserDocChange = holdsCommands;
        setCommitError(null);
        return (async () => {
          try {
            if (!addressed) await propsRef.current.crdtSession!.onAttachAttachments!(attachments);
            recordCommittedAttachments(
              attachments,
              attachmentPlaceMap,
              liveMediaShouldClearEditorBuffer(shouldCloseAfter, true),
            );
            if (!dismissed && isCrdtActive()) {
              const sent = crdtSession!.flush({
                reason: flushReason, commandId: flushId,
              });
              if (sent) {
                await finalizeCrdtFlush(wireBody, meta);
                return;
              }
            }
            if (view.isDestroyed) return;
            // XMATRIX-WEB-1F / WEB-1E: a dropped live CRDT socket while uploading attachments
            // is a retryable connection problem, not a client defect.
            throw new UserFacingProblem("The live editing connection dropped before saving. Try again.", true);
          } catch (error: unknown) {
            rollbackFailedCommit(error, prevBaseline, prevDirty, undefined, prevPicks, prevLocalLandedAt);
          }
        })();
      }
    }
    const prevBaseline = baselineMarkdown;
    const prevDirty = hasUserDocChange;
    const prevPicks = picksRef.current;
    const httpBaseBody = lastConfirmedServerBody;
    let consumedStagedLead: string | null = null;
    if (propsRef.current.mode === "insert" && !isBoundInsert && propsRef.current.stagedLeadMarkdown) {
      consumedStagedLead = materializeStagedLeadInView(view);
    }
    const effectiveMd = consumedStagedLead ? `${consumedStagedLead}${md}` : md;
    if (propsRef.current.mode === "edit") {
      hasReceivedPostCommitSync = false;
    }
    if (propsRef.current.mode === "insert" && !isBoundInsert) {
      emitDraft(false, true);
      committedOnce = true;
    }
    recordCommandLanding(effectiveMd);
    landBaseline(effectiveMd);
    hasUserDocChange = holdsCommands;
    setCommitError(null);
    if (shouldCloseAfter) {
      dismissed = true;
      clearTimers();
      emitDraft(false, true);
    }
    const rawBuilt = buildCommitPayload(
      md,
      reason,
      attachments,
      landsInPlace,
      !holdsCommands ? rawMd : undefined,
    );
    const builtBody = consumedStagedLead ? `${consumedStagedLead}${rawBuilt.body}` : rawBuilt.body;
    const meta: LiveBlockCommitMeta = rawBuilt.meta;
    const attachmentPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert) && attachments.length > 0
      ? buildAttachmentPlaceMap(attachments).placeById
      : null;
    const wireBody = isBoundInsert || propsRef.current.mode === "edit"
      ? normalizeAttachmentRefs(builtBody, attachments)
      : builtBody;
    const effectiveMeta: LiveBlockCommitMeta = {
      ...meta,
      ...(shouldSettlePersistentAfter ? { keepOpen: true } : {}),
      ...(suppressAutoSummon && !isBoundInsert && propsRef.current.mode === "insert" ? { launch: false } : {}),
    };
    const commitMeta: LiveBlockCommitMeta =
      propsRef.current.mode === "edit" || isBoundInsert
        ? {
            ...effectiveMeta,
            baseBody: httpBaseBody,
          }
        : effectiveMeta;
    const committedIds = new Set(attachments.map((item) => item.id));
    // Z3-proved media buffer invariant: NEVER clear `attachedFiles` while the
    // editor stays mounted during channel-create / POST / bound edit PATCH.
    if (attachments.length > 0 && liveMediaShouldClearEditorBuffer(shouldCloseAfter, false)) {
      setAttachedFiles((prev) => prev.filter((item) => !committedIds.has(item.id)));
    }
    const activeBoundId = isBoundInsert ? boundBlockId : null;
    const onAppended = appendThroughDocument ? propsRef.current.crdtSession?.captureAppend?.() : undefined;
    const commitPromise = appendThroughDocument
      ? crdtSession!.append!(commitMeta.launch !== false, reason === "keepup" ? "pause" : reason).then(update => update.blockId)
      : activeBoundId && propsRef.current.onEditBoundBlock
      ? Promise.resolve(propsRef.current.onEditBoundBlock(activeBoundId, wireBody, commitMeta)).then((res) => res ?? activeBoundId)
      : Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta));
    if (shouldCloseAfter && activeBoundId) {
      releaseBoundOwnership();
      propsRef.current.onCancel();
    }
    return (async () => {
      let appendedId: string | undefined;
      try {
        const receipt = await commitPromise;
        if (appendThroughDocument && typeof receipt === "string") {
          appendedId = receipt;
          openingCommitNeedsRetry = false;
        }
        const opening = receipt && typeof receipt === "object" ? receipt : null;
        const isOpeningReplayReceipt = Boolean(opening && propsRef.current.mode === "insert" && !isBoundInsert);
        const committedId = opening?.blockId ?? receipt;
        if (isOpeningReplayReceipt && opening) {
          landBaseline(opening.body);
          openingCommitNeedsRetry = false;
        }
        if (typeof committedId === "string" && committedId.length > 0) {
          latestResolvedBlockId = committedId;
        }
        if (appendThroughDocument && view.isDestroyed) return;
        preHttpCommitServerBody = httpBaseBody;
        lastConfirmedServerBody = normalizeAttachmentRefs(
          isOpeningReplayReceipt && opening ? opening.body : wireBody,
          isOpeningReplayReceipt && opening?.attachments ? opening.attachments : attachments,
        );
        const committedLocalAttachments = opening?.attachments ?? attachments;
        const resolvedPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert)
          ? attachmentPlaceMap
          : (committedLocalAttachments.length > 0 ? buildAttachmentPlaceMap(committedLocalAttachments).placeById : null);
        recordCommittedAttachments(
          committedLocalAttachments,
          resolvedPlaceMap,
          propsRef.current.mode === "edit" && liveMediaShouldClearEditorBuffer(shouldCloseAfter, true),
          propsRef.current.mode === "edit" || isBoundInsert,
        );
        if (propsRef.current.mode === "edit") {
          hasLocalHttpCommit = true;
          hasReceivedPostCommitSync = false;
        }
        if (activeBoundId) return;
        const hasBlockId = typeof committedId === "string" && committedId.length > 0 && !view.isDestroyed;
        // A new Flow is activated by onBindBlock. Adopt it before draining
        // a quick Enter, even if it contains exactly the opening text.
        const queuedCloseClean = !propsRef.current.startsConversation && writeLoop.hasQueuedClose()
          && currentMarkdown().trim() === (opening?.body ?? builtBody).trim();
        const resolvedAction = liveInsertCommitResolvedAction({
          isInsert: propsRef.current.mode === "insert",
          closeAfter: shouldCloseAfter,
          dismissed,
          queuedCloseAfter: queuedCloseClean,
          hasBlockId,
          hasBindHandler: Boolean(propsRef.current.onEditBoundBlock),
        });
        if (resolvedAction === "bind_in_place" && hasBlockId) {
          boundBlockId = committedId;
          setBoundBlockIdState(committedId);
          syncLandedDraft();
          if (!view.isDestroyed) {
            view.dom.setAttribute("data-live-block-editor", "edit");
            view.dom.setAttribute("data-live-block-id", committedId);
          }
          propsRef.current.onBindBlock?.(committedId);
          emitDraft(true, true);
        } else if (resolvedAction === "dismiss") {
          dismissAndClose();
        }
      } catch (error: unknown) {
        // Keep uncertain appends recoverable without issuing a fresh send
        // on blur, reconnect or teardown.
        if (appendThroughDocument || (propsRef.current.startsConversation && !shouldCloseAfter && !boundBlockId)) {
          openingCommitNeedsRetry = true;
        }
        rollbackFailedCommit(error, prevBaseline, prevDirty, attachments, prevPicks, prevLocalLandedAt);
      } finally {
        // Refreshing empty history can unmount an unbound tail. Let the
        // editor claim its row first. A detached append still needs refresh.
        if (appendedId) onAppended?.(appendedId);
      }
    })();
  };

  const retryCommit = () => {
    if (dismissed || view.isDestroyed) return;
    setCommitError(null);
    void executeCommitRequest({
      reason: "shortcut",
      closeAfter: false,
    });
    if (!view.isDestroyed) view.focus();
  };
  retryCommitRef.current = retryCommit;

  const flushUnmountSnapshot = (
    targetBlockId: string,
    snapshot: UnmountFlushSnapshot,
  ) => {
    const remainingAttachments = snapshot.attachments.filter((item) => !committedAttachmentIds.has(item.id));
    const trimmedSnapshot = snapshot.markdown.trim();
    if (!trimmedSnapshot && remainingAttachments.length === 0 && !snapshot.clearsCaption) return;
    if (trimmedSnapshot === baselineMarkdown.trim() && remainingAttachments.length === 0) return;
    const landed = landedMarkdown();
    if (liveBlockPauseLanding("edit", landed, snapshot.markdown) === null) return;
    const plan = resolveBlockFlushPlan("blur", landed, snapshot.markdown);
    if (plan.action !== "commit") return;
    if (plan.holdsCommands && remainingAttachments.length === 0 && plan.body.trim() === baselineMarkdown.trim()) {
      return;
    }
    const sent = plan.body.trim()
      ? composerSendDraft(snapshot.picks, plan.body.trim())
      : { body: "" };
    const wireBody = normalizeAttachmentRefs(sent.body, remainingAttachments);
    if (!wireBody.trim() && remainingAttachments.length === 0 && !snapshot.clearsCaption) return;
    const commitMeta: LiveBlockCommitMeta = {
      reason: "blur",
      baseBody: lastConfirmedServerBody,
      ...(snapshot.clearsCaption ? { rawText: snapshot.markdown } : {}),
      ...(remainingAttachments.length > 0 ? { attachments: remainingAttachments } : {}),
    };
    if (propsRef.current.mode === "insert" && propsRef.current.onEditBoundBlock) {
      void Promise.resolve(propsRef.current.onEditBoundBlock(targetBlockId, wireBody, commitMeta)).catch(() => {
        /* best-effort unmount follow-up for in-flight insert */
      });
    } else if (propsRef.current.mode === "edit") {
      void Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta)).catch(() => {
        /* best-effort unmount follow-up for in-flight edit */
      });
    }
  };

  const reconcilePostCommit = () => {
    const docDiverged = !view.isDestroyed && currentMarkdown().trim() !== baselineMarkdown.trim();
    const hasUnsentAttachments = boundBlockId !== null
      ? attachedFilesRef.current.some((item) => !committedAttachmentIds.has(item.id))
      : attachedFilesRef.current.length > 0;
    const targetBlockId = boundBlockId ?? latestResolvedBlockId;
    const hasBoundOrEditTarget = Boolean(
      targetBlockId && (propsRef.current.mode === "edit" || propsRef.current.onEditBoundBlock),
    );
    const action = liveInsertPostCommitAction({
      dismissed,
      hasQueuedCommit: writeLoop.hasQueued(),
      hasUnmountSnapshot: unmountFlushSnapshot !== null,
      docDiverged,
      hasUnsentAttachments,
      hasBoundOrEditTarget,
    });
    if (action === "schedule_auto_commit") {
      if (docDiverged) hasUserDocChange = true;
      if (!openingCommitNeedsRetry) scheduleAutoCommit();
    } else if (action === "flush_unmount_snapshot" && unmountFlushSnapshot && targetBlockId) {
      const snapshot = unmountFlushSnapshot;
      unmountFlushSnapshot = null;
      flushUnmountSnapshot(targetBlockId, snapshot);
    }
    if (!dismissed && pendingCrdtAttach && !crdtAttached && !crdtFallback && crdtSession?.synced) {
      scheduleCrdtAttach();
    }
    if (isPersistentEdit() && !view.isDestroyed && !view.hasFocus() && !hasUserDocChange && !writeLoop.isInFlight()) {
      detachCrdtIfIdle();
    }
  };

  const writeLoop = createLiveBlockWriteLoop({
    execute: executeCommitRequest,
    onQueuedShortcut: () => {
      if (propsRef.current.completion?.enabled) {
        completionRef.current.dismissCompletion();
      }
    },
    onIdle: reconcilePostCommit,
    onSettled: reconcilePostCommit,
  });

  const commitIfDirty = (
    reason: LiveBlockCommitMeta["reason"],
    closeAfter: boolean,
  ): boolean => {
    if (dismissed || uploadingCountRef.current > 0) return false;
    // Never flush uncommitted IME pinyin/pre-edit text to PostgreSQL or wake Agents.
    // Auto-commit pause/keepup ticks are simply skipped (re-scheduled after compositionend);
    // explicit blur/shortcut/navigate commits defer until ProseMirror finishes settling.
    if (isImeBusy()) {
      if (reason !== "pause" && reason !== "keepup") {
        deferredCommitAfterIme = {
          reason,
          closeAfter: closeAfter || Boolean(deferredCommitAfterIme?.closeAfter),
        };
      }
      return false;
    }
    return writeLoop.submit({
      reason,
      closeAfter,
      ...(reason === "shortcut" ? { shortcutBody: currentMarkdown().trim() } : {}),
    });
  };

  const canAutoCommitNow = (): boolean => {
    if (
      dismissed || view.isDestroyed || openingCommitNeedsRetry || failedDoc === view.state.doc
      || writeLoop.isInFlight()
      || isImeBusy()
      || uploadingCountRef.current > 0
      || isAttachmentPickerActive()
      // Two edits sent against the same document revision race. The
      // matching receipt schedules any newer local text immediately.
      || (isCrdtActive() && crdtSession?.hasPendingFlush)
    ) return false;
    const raw = currentMarkdown();
    // The generic trigger scanner considers everything after @ up to a
    // space unfinished. A complete address or prose touching a confirmed
    // summon (e.g. @codex你好) has a boundary even without a space.
    if (hasTrailingIncompleteTrigger(raw) || isAnyCompletionOpen()) {
      const tail = raw.trimEnd();
      const at = Math.max(tail.lastIndexOf("@"), tail.lastIndexOf("＠"));
      if (at < 0 || /\s/u.test(tail.slice(at))) return false;
      // A trailing colon starts an unfinished suffix. The address itself
      // was eligible as soon as its ordinal was complete.
      const addressed = parseBoundCollaboratorDeclarations(tail).some(mention =>
        mention.start === at && tail.slice(mention.headEnd) !== ":");
      if (!addressed) {
        const summon = writtenBlockCommands(tail).find(command => command.start === at && command.kind === "summon");
        if (!summon || summon.end === tail.length || tail[summon.end] === ":"
          || !writtenBlockCommands(landedMarkdown()).some(command => command.key === summon.key)) return false;
      }
    }
    if (shouldBufferLiveBlockAutoCommit("edit", landedMarkdown(), raw)) return false;
    // A fresh tail must not start a different Agent with the prose of an
    // unconfirmed launch. Positioned inserts and edits can save that prose.
    const { mode, underBlockId, afterBlockId } = propsRef.current;
    const freshTail = mode === "insert" && !boundBlockId && !underBlockId && !afterBlockId;
    return !freshTail || liveBlockPauseLanding("insert", "", raw) === raw;
  };

  const scheduleAutoCommit = () => {
    if (dismissed || openingCommitNeedsRetry) return;
    const unsentCount = boundBlockId !== null
      ? attachedFilesRef.current.filter((item) => !committedAttachmentIds.has(item.id)).length
      : attachedFilesRef.current.length;
    if (!hasUserDocChange && unsentCount === 0) return;
    writeLoop.scheduleAutoCommit(() => {
      if (!canAutoCommitNow()) return;
      const closeAfter = propsRef.current.mode === "insert" && !propsRef.current.onEditBoundBlock;
      commitIfDirty("pause", closeAfter);
    });
  };
  resumeAutoCommitRef.current = () => scheduleAutoCommit();

  const cancelAndRevertIfBuffered = () => {
    const effectiveBaseline = (propsRef.current.mode === "edit" || boundBlockId !== null) ? baselineMarkdown : "";
    if (
      hasUserDocChange
      && !view.isDestroyed
      && shouldBufferCollaborationDeclarationEdit(effectiveBaseline, currentMarkdown())
    ) {
      const baselineDoc = buildInitialDoc(effectiveBaseline);
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, baselineDoc.content);
      tr.setMeta("liveBlockExternal", true);
      tr.setMeta("liveBlockSync", true);
      view.dispatch(sealKernelTransaction(tr));
      hasUserDocChange = false;
      setDraftText(effectiveBaseline);
    }
    setCommitError(null);
    dismissAndClose();
  };

  // Esc drops what has not landed of the commands only: an edited command goes
  // back to its landed text, a new one goes away, and the prose stays.
  const dropPendingCommands = (): boolean => {
    if (view.isDestroyed) return false;
    const current = currentMarkdown();
    const landing = landedCommandProjection(landedMarkdown(), current);
    if (landing === null) return false;
    if (landing !== current) {
      const landingDoc = buildInitialDoc(landing);
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, landingDoc.content);
      tr.setMeta("liveBlockExternal", true);
      tr.setMeta("liveBlockSync", true);
      view.dispatch(sealKernelTransaction(tr));
      setDraftText(landing);
    }
    setCommitError(null);
    return true;
  };
  const escapeEditing = () => {
    if (!dropPendingCommands()) {
      cancelAndRevertIfBuffered();
      return;
    }
    if (hasUserDocChange && currentMarkdown().trim() !== baselineMarkdown.trim()) {
      commitIfDirty("shortcut", true);
      if (propsRef.current.persistent && !view.isDestroyed) {
        view.dom.blur();
      }
      return;
    }
    dismissAndClose();
  };

  // Transactions and delayed commits must see the same mutable cells.
  // Focus and initialization can dispatch transactions synchronously during mount.
  let view: EditorView;
  let scheduleCrdtAttach: () => void;
  let updateMentionMenu: (active: EditorView) => void;
  const session = {
    attachView(editor: EditorView, schedule: () => void, updateMenu: (active: EditorView) => void) {
      view = editor;
      scheduleCrdtAttach = schedule;
      updateMentionMenu = updateMenu;
    },
    resumeConfirmation,
    cancelConfirmation() { pendingConfirmation = null; },
    get awaitingConfirmationSync() { return pendingConfirmation !== null; },
    deferComposingDraft, reportConfirmedDraft, scheduleAutoCommit, isImeBusy, writeLoop, commitIfDirty, currentMarkdown, insertStagedAppendAtEnd,
    clearTimers, emitDraft, isPersistentEdit, settlePersistentIdle, releaseBoundOwnership,
    landedMarkdown, dropPendingCommands, history, cancelAndRevertIfBuffered, escapeEditing,
    landBaseline, initialOpenBody, canPublishDraft, initialDoc, imeGuard, ensureStagedAppendAnchor,
    attachActiveWindowListeners, ensureKeepaliveTimer, host, isInsideEditorSurface, scheduleBlurCommit,
    get dismissed() { return dismissed; },
    set dismissed(value: typeof dismissed) { dismissed = value; },
    get hasUserDocChange() { return hasUserDocChange; },
    set hasUserDocChange(value: typeof hasUserDocChange) { hasUserDocChange = value; },
    get boundBlockId() { return boundBlockId; },
    set boundBlockId(value: typeof boundBlockId) { boundBlockId = value; },
    get skipParkOnUnmount() { return skipParkOnUnmount; },
    set skipParkOnUnmount(value: typeof skipParkOnUnmount) { skipParkOnUnmount = value; },
    get crdtAttached() { return crdtAttached; },
    set crdtAttached(value: typeof crdtAttached) { crdtAttached = value; },
    get inlineFlushId() { return inlineFlushId; },
    get crdtSession() { return crdtSession; },
    set crdtSession(value: typeof crdtSession) { crdtSession = value; },
    get crdtFallback() { return crdtFallback; },
    set crdtFallback(value: typeof crdtFallback) { crdtFallback = value; },
    get baselineMarkdown() { return baselineMarkdown; },
    set baselineMarkdown(value: typeof baselineMarkdown) { baselineMarkdown = value; },
    get inFlightFlushMd() { return inFlightFlushMd; },
    set inFlightFlushMd(value: typeof inFlightFlushMd) { inFlightFlushMd = value; },
    get hasLocalHttpCommit() { return hasLocalHttpCommit; },
    set hasLocalHttpCommit(value: typeof hasLocalHttpCommit) { hasLocalHttpCommit = value; },
    get preHttpCommitServerBody() { return preHttpCommitServerBody; },
    set preHttpCommitServerBody(value: typeof preHttpCommitServerBody) { preHttpCommitServerBody = value; },
    get pendingCrdtAttach() { return pendingCrdtAttach; },
    set pendingCrdtAttach(value: typeof pendingCrdtAttach) { pendingCrdtAttach = value; },
    get lastConfirmedServerBody() { return lastConfirmedServerBody; },
    set lastConfirmedServerBody(value: typeof lastConfirmedServerBody) { lastConfirmedServerBody = value; },
    get crdtSyncWaitTimer() { return crdtSyncWaitTimer; },
    set crdtSyncWaitTimer(value: typeof crdtSyncWaitTimer) { crdtSyncWaitTimer = value; },
    get lastUserInputAt() { return lastUserInputAt; },
    set lastUserInputAt(value: typeof lastUserInputAt) { lastUserInputAt = value; },
    get hasReceivedPostCommitSync() { return hasReceivedPostCommitSync; },
    set hasReceivedPostCommitSync(value: typeof hasReceivedPostCommitSync) { hasReceivedPostCommitSync = value; },
    get crdtAttachTimer() { return crdtAttachTimer; },
    set crdtAttachTimer(value: typeof crdtAttachTimer) { crdtAttachTimer = value; },
    get crdtUnsubscribe() { return crdtUnsubscribe; },
    set crdtUnsubscribe(value: typeof crdtUnsubscribe) { crdtUnsubscribe = value; },
    get pointerDownActive() { return pointerDownActive; },
    set pointerDownActive(value: typeof pointerDownActive) { pointerDownActive = value; },
    get pendingUnfocusedCellClick() { return pendingUnfocusedCellClick; },
    set pendingUnfocusedCellClick(value: typeof pendingUnfocusedCellClick) { pendingUnfocusedCellClick = value; },
    get hadFocusSinceMount() { return hadFocusSinceMount; },
    set hadFocusSinceMount(value: typeof hadFocusSinceMount) { hadFocusSinceMount = value; },
    get ensureCrdtSession() { return ensureCrdtSession; },
    set ensureCrdtSession(value: typeof ensureCrdtSession) { ensureCrdtSession = value; },
    get reportedEditingCursor() { return reportedEditingCursor; },
    set reportedEditingCursor(value: typeof reportedEditingCursor) { reportedEditingCursor = value; },
    get pointerDownOutside() { return pointerDownOutside; },
    set pointerDownOutside(value: typeof pointerDownOutside) { pointerDownOutside = value; },
    get restoreFocusOnWindowReturn() { return restoreFocusOnWindowReturn; },
    set restoreFocusOnWindowReturn(value: typeof restoreFocusOnWindowReturn) { restoreFocusOnWindowReturn = value; },
    get pendingBlurCommit() { return pendingBlurCommit; },
    set pendingBlurCommit(value: typeof pendingBlurCommit) { pendingBlurCommit = value; },
    get tcbDomEnvelope() { return tcbDomEnvelope; },
    set tcbDomEnvelope(value: typeof tcbDomEnvelope) { tcbDomEnvelope = value; },
    get detachCrdtIfIdle() { return detachCrdtIfIdle; },
    set detachCrdtIfIdle(value: typeof detachCrdtIfIdle) { detachCrdtIfIdle = value; },
    get flushedBeforeDestroy() { return flushedBeforeDestroy; },
    set flushedBeforeDestroy(value: typeof flushedBeforeDestroy) { flushedBeforeDestroy = value; },
    get blurCommitTimer() { return blurCommitTimer; },
    set blurCommitTimer(value: typeof blurCommitTimer) { blurCommitTimer = value; },
  };
  const {
    unsubscribeAttachmentPicker,
    activePendingUploads, activeCommittedAttachmentsByPlace, uploadHandle, liveUploadHandle,
    unregisterLiveView, readViewResources,
  } = mountLiveBlockView(bindings, session);

  const destroy = () => {
    if (propsRef.current.focusComposerRef) propsRef.current.focusComposerRef.current = null;
    const { focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken } = readViewResources();
    if (materializeLeadRef) {
      materializeLeadRef.current = null;
    }
    if (seedEarlyInputRef) {
      seedEarlyInputRef.current = null;
    }
    if (propsRef.current.onCaptureTableScrollOffsets && docHasTable(view.state.doc)) {
      propsRef.current.onCaptureTableScrollOffsets(captureTableScrollOffsets(view.dom));
    }
    detachActiveWindowListeners();
    unsubscribeAttachmentPicker();
    if (focusRaf) window.cancelAnimationFrame(focusRaf);
    const emptyUntouchedDom =
      !hasUserDocChange
      && baselineMarkdown.length === 0
      && !view.isDestroyed
      && (
        (view.state.doc.childCount === 1
          && Boolean(view.state.doc.firstChild?.isTextblock)
          && view.state.doc.firstChild!.content.size === 0)
        || view.state.doc.textContent.length === 0
      )
      && (view.dom.textContent ?? "").length === 0;
    const untouchedClean =
      !hasUserDocChange
      && (!hadFocusSinceMount || emptyUntouchedDom)
      && attachedFilesRef.current.length === 0;
    const blurredBeforeUnmount =
      pendingBlurCommit
      || deferredCommitAfterIme !== null
      || (!view.isDestroyed && !view.hasFocus());
    const activeImeComposing =
      !untouchedClean
      && !blurredBeforeUnmount
      && (imeGuard.isComposing() || (!view.isDestroyed && view.composing));
    if (!untouchedClean && !view.isDestroyed && !activeImeComposing) {
      // Verify pending DOM batch against the captured trusted `beforeinput` envelope
      // before reading `DOMObserver`, purging any untrusted DOM tamper while preserving
      // finalized trusted user edits.
      tcbDomEnvelope?.verifyDomBatchOrRecover(readEditableDomText(view.dom));
      flushViewDomObserver(view);
    }
    const currentMdOnUnmount = view.isDestroyed || untouchedClean ? baselineMarkdown : currentMarkdown();
    const isBoundOrEdit = propsRef.current.mode === "edit" || boundBlockId !== null;
    const unsentOnUnmount = isBoundOrEdit
      ? attachedFilesRef.current.filter((item) => !committedAttachmentIds.has(item.id))
      : attachedFilesRef.current;
    const unplacedExistingAttachmentsOnUnmount = countUnplacedAttachments(
      baselineMarkdown,
      propsRef.current.existingAttachments ?? [],
    );
    const canDeleteEmptyOnUnmount = Boolean(
      (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
      || (boundBlockId !== null && propsRef.current.onDeleteBoundBlock),
    );
    // A destroyed view also reads as empty. Only capture an actual user edit.
    const clearedBody = isBoundOrEdit && hasUserDocChange && !view.isDestroyed
      && currentMdOnUnmount.trim().length === 0 && unsentOnUnmount.length === 0;
    const clearsCaption = clearedBody && unplacedExistingAttachmentsOnUnmount > 0;
    const hasEmptyDeleteOnUnmount = clearedBody && canDeleteEmptyOnUnmount && unplacedExistingAttachmentsOnUnmount === 0;
    const hasDirtyOnUnmount =
      (currentMdOnUnmount.trim().length > 0 && currentMdOnUnmount.trim() !== baselineMarkdown.trim())
      || unsentOnUnmount.length > 0
      || (hasUserDocChange && (currentMdOnUnmount.trim().length > 0 || unsentOnUnmount.length > 0))
      || clearsCaption
      || hasEmptyDeleteOnUnmount;
    const unmountAction = liveInsertUnmountFlushAction({
      dismissed,
      activeImeComposing,
      uploading: uploadingCountRef.current > 0,
      hasDirtyContent: hasDirtyOnUnmount,
      isBoundOrEdit,
      committing: writeLoop.isInFlight(),
      shouldCommitOnUnmount: propsRef.current.shouldCommitOnUnmount?.() ?? true,
    });
    if (unmountAction === "commit_now") {
      pendingBlurCommit = false;
      imeGuard.destroy();
      crdtSession?.bindComposingGate(null);
      crdtSession?.bindInboundDeferGate(null);
      const flushed = commitIfDirty("blur", propsRef.current.mode === "insert" && boundBlockId === null);
      if (flushed && isCrdtActive()) {
        flushedBeforeDestroy = true;
      }
    } else if (unmountAction === "capture_for_inflight") {
      pendingBlurCommit = false;
      unmountFlushSnapshot = {
        markdown: currentMdOnUnmount,
        clearsCaption,
        attachments: unsentOnUnmount,
        picks: picksRef.current,
      };
    } else {
      if (!dismissed && hasDirtyOnUnmount && canPublishDraft()) {
        const persistedOnUnmount = withoutPendingPictures(currentMdOnUnmount, activePendingUploads);
        // Pending previews die with this view. Keep completed uploads paired
        // with their UUIDs so the next view can preview and serialize them.
        propsRef.current.onBodyChange?.(persistedOnUnmount, unsentOnUnmount);
      }
      if (!activeImeComposing) {
        crdtSession?.bindComposingGate(null);
        crdtSession?.bindInboundDeferGate(null);
      }
    }
    deferredCommitAfterIme = null;
    if (!dismissed) {
      dismissed = true;
      if (emittedActiveDraft) {
        emitDraft(false, true);
      }
    }
    writeLoop.stop();
    clearTimers();
    tcbDomEnvelope?.destroy();
    tcbDomEnvelope = null;
    imeGuard.destroy();
    if (imeGuardRef.current === imeGuard) imeGuardRef.current = null;
    crdtUnsubscribe?.();
    crdtUnsubscribe = null;
    releaseBoundOwnership(true);
    if (reportedEditingCursor && propsRef.current.mode === "edit" && propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
      reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
    }
    const pendingPreviewUrlsToRevoke: string[] = [];
    for (const item of activePendingUploads.values()) {
      item.controller.abort();
      item.request?.abort();
      if (item.previewUrl) pendingPreviewUrlsToRevoke.push(item.previewUrl);
    }
    activePendingUploads.clear();
    activeCommittedAttachmentsByPlace.clear();
    uploadingCountRef.current = 0;
    delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
    if (uploadHandle?.current === liveUploadHandle) {
      uploadHandle.current = null;
    }
    completionFieldRef.current = null;
    activeCompletionBlockRef.current = null;
    if (retryCommitRef.current === retryCommit) retryCommitRef.current = null;
    viewRef.current = null;
    setEditorView(null);
    unregisterLiveView();
    delete view.dom.dataset.liveBlockFocused;
    // Destroy ProseMirror view BEFORE parking and before revoking preview URLs so
    // ySyncPlugin detaches cleanly and `<video>` NodeViews release hardware decoders first.
    const canDeferViewDestroy =
      typeof window !== "undefined"
      && typeof window.requestAnimationFrame === "function"
      && !crdtSession
      && pendingPreviewUrlsToRevoke.length === 0
      && (untouchedClean || !view.dom.querySelector("video, audio"));
    if (canDeferViewDestroy) {
      const domObserver = (view as unknown as {
        domObserver?: { stop?: () => void; observer?: { disconnect?: () => void } };
      }).domObserver;
      if (hasUserDocChange) {
        domObserver?.stop?.();
      } else {
        domObserver?.observer?.disconnect?.();
      }
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          if (!view.isDestroyed) view.destroy();
          if (view.dom.parentNode === host) {
            host.removeChild(view.dom);
          }
        }, 180);
      });
    } else {
      view.destroy();
      if (view.dom.parentNode === host) {
        host.removeChild(view.dom);
      }
    }
    for (const url of pendingPreviewUrlsToRevoke) {
      URL.revokeObjectURL(url);
    }
    if (crdtSession) {
      const shouldDrainFlush = flushedBeforeDestroy || crdtSession.hasPendingFlush;
      if (
        !skipParkOnUnmount
        && crdtPoolRef
        && crdtChannelId
        && crdtBlockId
        && crdtToken
        && !crdtFallback
        && crdtSession.canPark()
      ) {
        crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, crdtSession, {
          drainFlush: shouldDrainFlush,
        });
      } else {
        if (crdtPoolRef && crdtChannelId && crdtBlockId !== null) {
          crdtPoolRef.evict(crdtChannelId, crdtBlockId, { drainFlush: shouldDrainFlush });
        }
        crdtSession.destroy({ drainFlush: shouldDrainFlush });
      }
      crdtSession = null;
    }
  };
  return { session, destroy };
}
