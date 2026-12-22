"use client";

import type { Node as DocNode } from "prosemirror-model";
import { hasTrailingIncompleteTrigger, liveInsertAcceptsDraftChange, liveInsertCommitResolvedAction, liveInsertPostCommitAction, liveInsertUnmountFlushAction, liveMediaShouldClearEditorBuffer } from "@xmatrix/core-mbt";
import { channelPresenceInstances, parseBoundCollaboratorDeclarations, writtenBlockCommands, landedCommandProjection, resolveBlockFlushPlan, shouldBufferCollaborationDeclarationEdit, type LiveBlockDraftInput, type ChannelAttachment } from "@xmatrix/protocol";
import { Selection, TextSelection, type EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { isNodeInsideForeignEditorUi } from "@/components/document/editor-foreign-ui";
import { readEditableDomText, sealKernelTransaction, type DomEnvelopeController } from "./tcb-editor-input-bridge";
import { createDocumentImeGuard, dispatchDeferredImeMetas, flushViewDomObserver } from "@/components/document/document-ime-guard";
import { UserFacingProblem } from "@/lib/user-facing-error";
import type { DocumentEditorBinding } from "./channel-document-window";
import type { ChannelBlockYjsPool } from "./channel-block-yjs-pool";
import { isAttachmentPickerActive } from "./composer-attachment-picker";
import { type ComposerField } from "./editor-mention-decorations";
import { composerSendDraft, updateComposerInvocationDraft, type ComposerInvocationDraft } from "./composer-invocation-bindings";
import { documentFileReference, channelMediaUrl, countUnplacedAttachments, sentPictures, withoutPendingPictures } from "./inline-attachments";
import { markdownCursorOffsetsOf, editableMarkdownOf, LIVE_BLOCK_BROADCAST_THROTTLE_MS, LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS, LIVE_BLOCK_KEEPALIVE_MS, planReferenceBindingRewrites, proseMirrorPosOfMarkdownOffset, liveBlockPauseLanding, shouldBufferLiveBlockAutoCommit, shouldKeepLiveBlockOpenOnBlur } from "./live-block-editor-helpers";
import { createLiveBlockWriteLoop, planLiveBlockCommit, type LiveBlockCommitRequest } from "./live-block-write-pipeline";
import { BlockHistory, buildInitialDoc, docHasTable, isInsideCompletionSurface } from "./live-block-editor-utils";
import { attachmentIdFromImageSrc, captureTableScrollOffsets } from "./live-block-node-views";
import {
  liveBlockCommitErrorFrom,
  plainLiveBlockCommitError,
  type LiveBlockBindings,
  type LiveBlockEditorProps,
  type LiveBlockCommitMeta,
} from "./live-block-editor";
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
function openLiveBlockSession(b: LiveBlockBindings) {
  const host = b.hostRef.current;
  if (!host) return;
  if (host.firstChild) host.replaceChildren();

  const { propsRef } = b;
  const history = new BlockHistory();
  const initialDoc = buildInitialDoc(propsRef.current.initialBody, b.docCacheRef.current);
  const initialOpenBody = editableMarkdownOf(initialDoc);
  const restoredUploads = Boolean(propsRef.current.initialDraftAttachments?.length);
  const initialBaseline = propsRef.current.initialBaselineBody !== undefined
    ? editableMarkdownOf(buildInitialDoc(propsRef.current.initialBaselineBody, b.docCacheRef.current))
    : initialOpenBody;
  const isPersistentEdit = () => Boolean(propsRef.current.persistent && propsRef.current.mode === "edit");

  type UnmountFlushSnapshot = {
    readonly markdown: string;
    readonly attachments: readonly ChannelAttachment[];
    readonly picks: ComposerInvocationDraft | undefined;
    readonly clearsCaption: boolean;
  };

  // Single mutable session state shared directly with `mountLiveBlockView` (zero getter/setter proxies).
  const s = {
    baselineMarkdown: initialBaseline,
    lastConfirmedServerBody: initialBaseline,
    preHttpCommitServerBody: initialBaseline,
    inFlightFlushMd: null as string | null,
    hasLocalHttpCommit: false,
    hasReceivedPostCommitSync: false,
    hasUserDocChange: Boolean(propsRef.current.initialDirty),
    dismissed: false,
    boundBlockId: (propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null) as string | null,
    crdtAttachTimer: null as number | null,
    crdtSyncWaitTimer: null as number | null,
    blurCommitTimer: null as number | null,
    pointerDownOutside: false,
    pendingBlurCommit: false,
    restoreFocusOnWindowReturn: false,
    lastUserInputAt: 0,
    crdtSession: null as DocumentEditorBinding | null,
    inlineFlushId: undefined as string | undefined,
    crdtUnsubscribe: null as (() => void) | null,
    crdtAttached: false,
    pendingCrdtAttach: false,
    crdtFallback: false,
    flushedBeforeDestroy: false,
    skipParkOnUnmount: false,
    hadFocusSinceMount: !isPersistentEdit() || propsRef.current.autoFocus !== false,
    reportedEditingCursor: false,
    pointerDownActive: false,
    pendingUnfocusedCellClick: null as {
      readonly left: number;
      readonly top: number;
      readonly cell: HTMLElement
    } | null,
    tcbDomEnvelope: null as DomEnvelopeController | null,
    detachCrdtIfIdle: () => {},
    ensureCrdtSession: () => {},
  };

  let commandRefreshQueued = false;
  let deferredCommitAfterIme: {
    reason: LiveBlockCommitMeta["reason"];
    closeAfter: boolean
  } | null = null;
  let latestResolvedBlockId: string | null = s.boundBlockId;
  let unmountFlushSnapshot: UnmountFlushSnapshot | null = null;
  const committedAttachmentIds = new Set<string>();
  let committedOnce = false;
  let broadcastTimer: number | null = null;
  let keepaliveTimer: number | null = null;
  let lastBroadcastAt = 0;
  let emittedActiveDraft = false;
  let windowListenersAttached = false;
  let stagedAppendAnchorMd: string | null = null;
  let lastSeenStagedAppend: string | null = null;
  let earlyInsertedCount = 0;
  let composingDraft = false;
  let openingCommitNeedsRetry = false;
  let failedDoc: DocNode | undefined;
  let pendingConfirmation: {
    binding: DocumentEditorBinding;
    doc: DocNode;
    landed: string;
    closeAfter: boolean
  } | null = null;

  let view: EditorView;
  let scheduleCrdtAttach: () => void;
  let updateMentionMenu: (active: EditorView) => void;

  const landedMarkdown = (): string =>
    propsRef.current.mode === "edit" || s.boundBlockId !== null || committedOnce ? s.baselineMarkdown : "";
  const syncLandedDraft = () => b.setLandedDraft(landedMarkdown());
  const landBaseline = (next: string, targetView?: EditorView) => {
    s.baselineMarkdown = next;
    syncLandedDraft();
    if (commandRefreshQueued) return;
    commandRefreshQueued = true;
    queueMicrotask(() => {
      commandRefreshQueued = false;
      const currentView = targetView ?? b.viewRef.current;
      if (currentView && !currentView.isDestroyed) currentView.setProps({});
    });
  };
  const canPublishDraft = () => liveInsertAcceptsDraftChange(s.dismissed, s.boundBlockId !== null || committedOnce);
  b.canPublishDraftRef.current = canPublishDraft;
  b.setBoundBlockIdState(s.boundBlockId);
  b.localLandedAtRef.current = undefined;
  b.setLocalLandedAt(undefined);

  const initialPicks = updateComposerInvocationDraft(propsRef.current.initialInvocationDraft, initialOpenBody);
  const prevPicks = b.picksRef.current;
  b.picksRef.current = initialPicks;
  if (prevPicks !== initialPicks && !(prevPicks?.body === initialPicks?.body && prevPicks?.bindings.length === initialPicks?.bindings.length && initialPicks?.bindings.length === 0)) {
    b.setPicks(initialPicks);
  }
  b.setDraftText(initialOpenBody);
  syncLandedDraft();
  b.setIsEmptyDoc(!initialOpenBody.trim());
  b.setCommitError(null);

  const isCrdtActive = (): boolean => Boolean(s.crdtSession && s.crdtAttached && !s.crdtFallback && s.crdtSession.synced);
  const unsentAttachmentsOf = (all: readonly ChannelAttachment[] = b.attachedFilesRef.current) =>
    s.boundBlockId !== null ? all.filter((item) => !committedAttachmentIds.has(item.id)) : all;

  const clearEditTimers = () => {
    writeLoop.cancelAutoCommit();
    if (s.crdtAttachTimer !== null) {
      window.clearTimeout(s.crdtAttachTimer);
      s.crdtAttachTimer = null;
    }
    if (broadcastTimer !== null) {
      window.clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
  };
  const clearTimers = () => {
    clearEditTimers();
    if (s.crdtSyncWaitTimer !== null) {
      window.clearTimeout(s.crdtSyncWaitTimer);
      s.crdtSyncWaitTimer = null;
    }
    if (keepaliveTimer !== null) {
      window.clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
    if (s.blurCommitTimer !== null) {
      window.clearTimeout(s.blurCommitTimer);
      s.blurCommitTimer = null;
    }
  };

  const isOwnHostNode = (node: Node): boolean => {
    if (!host.contains(node)) return false;
    const root = view && !view.isDestroyed && view.dom.contains(node) ? view.dom : host;
    return !isNodeInsideForeignEditorUi(root, node);
  };

  const isInsideEditorSurface = (node: Node | null): boolean => {
    if (!node) return false;
    if (host.contains(node)) return isOwnHostNode(node);
    const el = node instanceof Element ? node : node.parentElement;
    return Boolean(
      b.wrapRef.current?.contains(node)
      || b.commandBarRef.current?.contains(node)
      || b.menuRef.current?.contains(node)
      || isInsideCompletionSurface(node)
      || el?.closest('[data-live-block-attach-trigger="true"], .app-attachment-lightbox, .app-invocation-popup, .app-invocation-inspector'),
    );
  };

  const keepOpenOnBlur = (hasRelatedTarget: boolean): boolean => {
    const attachmentPickerOpen = isAttachmentPickerActive();
    if (!shouldKeepLiveBlockOpenOnBlur({
      hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
      hasRelatedTarget,
      pointerDownOutside: s.pointerDownOutside,
      attachmentPickerOpen,
    })) {
      return false;
    }
    if (!attachmentPickerOpen) {
      s.restoreFocusOnWindowReturn = true;
      if (b.uploadingCountRef.current === 0) commitIfDirty("pause", false);
    }
    return true;
  };

  const scheduleBlurCommit = () => {
    if (s.blurCommitTimer !== null) window.clearTimeout(s.blurCommitTimer);
    s.blurCommitTimer = window.setTimeout(() => {
      s.blurCommitTimer = null;
      s.pendingBlurCommit = false;
      if (s.dismissed || view.isDestroyed || b.openDraftImageIdRef.current !== null || isInsideEditorSurface(document.activeElement)) return;
      if (keepOpenOnBlur(false)) return;
      if (propsRef.current.completion?.enabled) b.completionRef.current.setCursor(-1);
      b.setMentionQuery(null);
      if (b.uploadingCountRef.current > 0) return;
      deferredCommitAfterIme = null;
      flushViewDomObserver(view);
      imeGuard.settleNow(view);
      if (s.dismissed || view.isDestroyed) return;
      commitIfDirty("blur", true);
      if (isPersistentEdit() && !view.hasFocus() && !s.restoreFocusOnWindowReturn && !s.hasUserDocChange) {
        detachActiveWindowListeners();
        stopKeepaliveTimer();
      }
    }, 0);
  };

  const onWindowPointerDown = (event: PointerEvent) => {
    if (isInsideEditorSurface(event.target instanceof Node ? event.target : null)) return;
    s.restoreFocusOnWindowReturn = false;
    s.pointerDownOutside = true;
  };
  const onWindowPointerEnd = () => {
    if (!s.pointerDownOutside) return;
    s.pointerDownOutside = false;
    if (s.pendingBlurCommit) scheduleBlurCommit();
  };
  const onWindowFocus = () => {
    if (!s.restoreFocusOnWindowReturn || s.dismissed || view.isDestroyed) return;
    s.restoreFocusOnWindowReturn = false;
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement || isOwnHostNode(active)) {
      view.dom.focus({ preventScroll: true });
      view.focus();
    }
  };
  const toggleWindowListeners = (attach: boolean) => {
    if (windowListenersAttached === attach) return;
    windowListenersAttached = attach;
    const fn = attach ? window.addEventListener.bind(window) : window.removeEventListener.bind(window);
    fn("pointerdown", onWindowPointerDown as EventListener, true);
    fn("pointerup", onWindowPointerEnd, true);
    fn("pointercancel", onWindowPointerEnd, true);
    fn("blur", onWindowPointerEnd);
    fn("focus", onWindowFocus);
  };
  const attachActiveWindowListeners = () => toggleWindowListeners(true);
  const detachActiveWindowListeners = () => toggleWindowListeners(false);
  const ensureKeepaliveTimer = () => {
    if (keepaliveTimer !== null || s.dismissed) return;
    keepaliveTimer = window.setInterval(() => {
      if (!document.hidden && !s.dismissed && !view.isDestroyed && !isImeBusy() && (!isPersistentEdit() || view.hasFocus() || s.hasUserDocChange)) {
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
  if (!isPersistentEdit() || propsRef.current.autoFocus !== false) attachActiveWindowListeners();

  const currentMarkdown = (targetView: EditorView = view) => editableMarkdownOf(targetView.state.doc);

  const replaceDocWithMarkdown = (targetView: EditorView, markdown: string, selectEnd = false) => {
    const nextDoc = buildInitialDoc(markdown);
    const tr = targetView.state.tr.replaceWith(0, targetView.state.doc.content.size, nextDoc.content);
    if (selectEnd) tr.setSelection(Selection.atEnd(tr.doc));
    tr.setMeta("liveBlockSync", true);
    tr.setMeta("liveBlockExternal", true);
    targetView.dispatch(sealKernelTransaction(tr));
    const md = editableMarkdownOf(targetView.state.doc);
    b.setDraftText(md);
    return md;
  };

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
    replaceDocWithMarkdown(targetView, baseMd ? `${baseMd}\n\n${appendMd}${trailingText}` : `${appendMd}${trailingText}`, true);
    s.hasUserDocChange = true;
    b.setIsEmptyDoc(false);
    stagedAppendAnchorMd = null;
    lastSeenStagedAppend = null;
    propsRef.current.onStagedAppendConsumed?.();
    propsRef.current.onUserInputEngaged?.();
    return true;
  };

  const materializeStagedLeadInView = (targetView: EditorView = view): string | null => {
    const lead = propsRef.current.stagedLeadMarkdown;
    if (!lead || propsRef.current.mode !== "insert" || s.boundBlockId !== null) return null;
    if (!targetView.isDestroyed) {
      const leadDoc = buildInitialDoc(lead.trimEnd());
      if (leadDoc.content.size > 0) {
        const tr = targetView.state.tr.insert(0, leadDoc.content).setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true);
        targetView.dispatch(sealKernelTransaction(tr));
        const updatedMd = editableMarkdownOf(targetView.state.doc);
        b.setDraftText(updatedMd);
        b.setIsEmptyDoc(!updatedMd.trim());
      }
    }
    propsRef.current.onStagedLeadConsumed?.();
    return lead;
  };

  const materializeLeadRef = propsRef.current.materializeLeadRef;
  if (materializeLeadRef) {
    materializeLeadRef.current = () => (!s.dismissed && !view.isDestroyed && materializeStagedLeadInView(view) !== null);
  }

  const reportConfirmedDraft = (targetView: EditorView = view) => {
    if (s.dismissed || targetView.isDestroyed || propsRef.current.mode !== "insert" || s.boundBlockId !== null || committedOnce || isImeBusy(targetView) || !propsRef.current.onConfirmedDraftChange) {
      return;
    }
    const rawMd = currentMarkdown(targetView).trim();
    const lead = propsRef.current.stagedLeadMarkdown ?? "";
    propsRef.current.onConfirmedDraftChange(rawMd ? (lead ? `${lead}${rawMd}` : rawMd) : "");
  };

  const seedEarlyInputRef = propsRef.current.seedEarlyInputRef;
  if (seedEarlyInputRef) {
    seedEarlyInputRef.current = (text: string, shouldFocus = false, appendAtEnd = false) => {
      if (s.dismissed || view.isDestroyed || !text) return;
      ensureStagedAppendAnchor(view);
      if (propsRef.current.stagedAppendMarkdown && insertStagedAppendAtEnd(view, text)) {
        if (shouldFocus) {
          view.dom.focus({ preventScroll: true });
          view.focus();
        }
        scheduleAutoCommit();
        return;
      }
      const startPos = Selection.atStart(view.state.doc).from;
      const endPos = Selection.atEnd(view.state.doc).from;
      const insertPos = appendAtEnd
        ? Math.max(startPos, Math.min(endPos, view.state.selection.to))
        : Math.min(endPos, startPos + earlyInsertedCount);
      const wasAtEnd = view.state.selection.from >= endPos;
      const tr = view.state.tr.insertText(text, insertPos, insertPos);
      if (!appendAtEnd) earlyInsertedCount += text.length;
      if (appendAtEnd) tr.setSelection(TextSelection.create(tr.doc, insertPos + text.length));
      else if (wasAtEnd || shouldFocus) tr.setSelection(Selection.atEnd(tr.doc));
      view.dispatch(sealKernelTransaction(tr));
      if (shouldFocus) {
        view.dom.focus({ preventScroll: true });
        view.focus();
      }
      reportConfirmedDraft(view);
      scheduleAutoCommit();
    };
  }

  const deferComposingDraft = (activeView: EditorView, beforeMentionInput?: EditorState) => {
    if ((!propsRef.current.stagedLeadMarkdown && !beforeMentionInput) || !isImeBusy(activeView)) return false;
    if (beforeMentionInput && !composingDraft && !s.crdtAttached) {
      history.record({
        doc: beforeMentionInput.doc,
        from: beforeMentionInput.selection.from,
        to: beforeMentionInput.selection.to,
      });
    }
    composingDraft = true;
    return true;
  };

  const syncUiAfterIme = (activeView: EditorView) => {
    b.syncMentionDecorations(activeView);
    if (isImeBusy(activeView)) return;
    if (composingDraft) {
      composingDraft = false;
      activeView.setProps({});
      const confirmed = currentMarkdown(activeView);
      if (confirmed.trim()) propsRef.current.onUserInputEngaged?.();
      b.setDraftText(confirmed);
      b.updatePicks(updateComposerInvocationDraft(b.picksRef.current, confirmed));
      if (canPublishDraft()) propsRef.current.onBodyChange?.(confirmed, b.attachedFilesRef.current);
    }
    ensureStagedAppendAnchor(activeView);
    const pendingAppend = propsRef.current.stagedAppendMarkdown;
    if (pendingAppend && stagedAppendAnchorMd !== null) {
      const nowMd = currentMarkdown(activeView);
      if (nowMd.length > stagedAppendAnchorMd.length && nowMd.startsWith(stagedAppendAnchorMd)) {
        const added = nowMd.slice(stagedAppendAnchorMd.length);
        if (added.trim().length > 0) {
          const base = stagedAppendAnchorMd.trimEnd();
          replaceDocWithMarkdown(activeView, base ? `${base}\n\n${pendingAppend}${added}` : `${pendingAppend}${added}`, true);
          s.hasUserDocChange = true;
          b.setIsEmptyDoc(false);
          stagedAppendAnchorMd = null;
          lastSeenStagedAppend = null;
          propsRef.current.onStagedAppendConsumed?.();
        }
      }
    }
    if (deferredCommitAfterIme) {
      const deferred = deferredCommitAfterIme;
      deferredCommitAfterIme = null;
      if (commitIfDirty(deferred.reason, deferred.closeAfter) && deferred.closeAfter) return;
    }
    if (s.pendingCrdtAttach && !s.crdtAttached && !s.crdtFallback && s.crdtSession?.synced) scheduleCrdtAttach();
    updateMentionMenu(activeView);
    b.syncSelectionBarRef.current(activeView);
    emitDraft(true, false, activeView);
    reportConfirmedDraft(activeView);
    scheduleAutoCommit();
  };

  const imeGuard = createDocumentImeGuard({
    getCandidatePhase: () => s.tcbDomEnvelope?.getImeState().core.phase,
    getView: () => b.viewRef.current,
    onEnterComposition: () => {
      if (propsRef.current.completion?.enabled) b.completionRef.current.dismissLaunchContinuation();
      clearEditTimers();
      ensureStagedAppendAnchor(view);
    },
    onBareImeKey: () => {
      writeLoop.cancelAutoCommit();
      if (s.crdtAttachTimer !== null) {
        window.clearTimeout(s.crdtAttachTimer);
        s.crdtAttachTimer = null;
      }
    },
    onBareImeKeySettled: (activeView) => {
      if (s.dismissed) return;
      s.crdtSession?.flushPendingIfReady();
      syncUiAfterIme(activeView);
    },
    onSettled: (activeView, deferredMetas) => {
      if (s.dismissed) return;
      s.crdtSession?.flushPendingIfReady();
      if (deferredMetas.length > 0) dispatchDeferredImeMetas(activeView, deferredMetas);
      syncUiAfterIme(activeView);
    },
    onInputIdle: (activeView, deferredMetas) => {
      if (s.dismissed) return;
      s.crdtSession?.flushDeferredInbound();
      if (deferredMetas.length > 0) dispatchDeferredImeMetas(activeView, deferredMetas);
      if (s.pendingCrdtAttach && !s.crdtAttached && !s.crdtFallback && s.crdtSession?.synced) scheduleCrdtAttach();
    },
  });
  b.imeGuardRef.current = imeGuard;
  const isImeBusy = (targetView: EditorView = view): boolean => imeGuard.isBusy(targetView);
  const isAnyCompletionOpen = () => Boolean(
    (propsRef.current.completion?.enabled && (b.completionRef.current.isCompletionOpen || b.completionRef.current.isCompletionLoading))
    || b.mentionOpenRef.current,
  );

  const emitDraft = (active: boolean, immediate = false, targetView: EditorView = view, selectionOnly = false) => {
    const p = propsRef.current;
    if (p.suppressChannelPresence) return;
    const sendNow = () => {
      broadcastTimer = null;
      if (targetView.isDestroyed || (active && p.mode === "insert" && committedOnce && !s.boundBlockId)) return;
      if (active) emittedActiveDraft = true;
      lastBroadcastAt = Date.now();
      const { from, to, head } = targetView.state.selection;
      const target = p.mode === "insert" && s.boundBlockId ? {
        ...p,
        mode: "edit" as const,
        blockId: s.boundBlockId,
      } : p;
      b.sendDraftRef.current(buildDraftPayload(target, targetView.state.doc, from, to, head, active));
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
    if (elapsed >= throttleMs) sendNow();
    else if (broadcastTimer === null) broadcastTimer = window.setTimeout(sendNow, throttleMs - elapsed);
  };

  const buildCommitPayload = (
    rawMd: string,
    reason: LiveBlockCommitMeta["reason"],
    attachments: readonly ChannelAttachment[],
    keepOpen = false,
    rawText?: string,
  ) => {
    const trimmed = rawMd.trim();
    const sent = trimmed ? composerSendDraft(b.picksRef.current, trimmed) : { body: "" };
    const meta: LiveBlockCommitMeta = {
      reason,
      ...(keepOpen ? { keepOpen } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(rawText !== undefined ? { rawText } : {}),
    };
    return { body: sent.body, meta };
  };

  const buildAttachmentPlaceMap = (newAttachments: readonly ChannelAttachment[]) => {
    const placeById = new Map<string, number>();
    const existing = propsRef.current.existingAttachments ?? [];
    let totalCount = existing.length;
    for (let i = 0; i < existing.length; i += 1) {
      const id = existing[i]?.id;
      if (id && !placeById.has(id)) placeById.set(id, i + 1);
    }
    for (const [place, item] of b.committedAttachmentsByPlaceRef.current) {
      if (place > totalCount) totalCount = place;
      if (item.id && !placeById.has(item.id)) placeById.set(item.id, place);
    }
    for (const item of newAttachments) {
      if (item.id && !placeById.has(item.id)) placeById.set(item.id, ++totalCount);
    }
    return { totalCount, placeById };
  };

  const normalizeAttachmentRefs = (markdown: string, newAttachments: readonly ChannelAttachment[]): string => {
    if (!markdown.includes("](attachment:")) return markdown;
    const { totalCount, placeById } = buildAttachmentPlaceMap(newAttachments);
    if (totalCount === 0) return markdown;
    return sentPictures({ body: markdown, selections: [] }, (ref) => {
      const place = /^[1-9][0-9]*$/u.test(ref) ? Number(ref) : placeById.get(ref);
      if (!place || place > totalCount) return undefined;
      const file = propsRef.current.existingAttachments?.[place - 1]
        ?? b.committedAttachmentsByPlaceRef.current.get(place)
        ?? newAttachments.find((item) => item.id === ref);
      return channelMediaUrl(file) ?? place;
    }).body;
  };

  const rewriteInlineAttachmentRefsInDoc = (placeById: ReadonlyMap<string, number>) => {
    if (view.isDestroyed || placeById.size === 0) return;
    const tr = view.state.tr;
    let changed = false;
    view.state.doc.descendants((node, pos) => {
      if (node.type.name !== "image") return true;
      const refId = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
      if (!refId || /^[1-9][0-9]*$/u.test(refId)) return true;
      const place = placeById.get(refId);
      if (place !== undefined) {
        tr.setNodeMarkup(pos, undefined, {
          ...node.attrs,
          src: channelMediaUrl(b.committedAttachmentsByPlaceRef.current.get(place)) ?? `attachment:${place}`,
        });
        changed = true;
      }
      return true;
    });
    if (changed) view.dispatch(sealKernelTransaction(tr.setMeta("liveBlockSync", true).setMeta("liveBlockAttachmentRewrite", true)));
  };

  const releaseBoundOwnership = (releasePendingInsert = false) => {
    if (propsRef.current.mode === "insert" && s.boundBlockId) {
      const released = s.boundBlockId;
      s.boundBlockId = null;
      b.setBoundBlockIdState(null);
      if (!view.isDestroyed) {
        view.dom.setAttribute("data-live-block-editor", propsRef.current.mode);
        if (propsRef.current.blockId) view.dom.setAttribute("data-live-block-id", propsRef.current.blockId);
        else view.dom.removeAttribute("data-live-block-id");
      }
      propsRef.current.onReleaseBoundBlock?.(released);
    } else if (releasePendingInsert && propsRef.current.mode === "insert" && committedOnce) {
      propsRef.current.onReleaseBoundBlock?.(latestResolvedBlockId ?? undefined);
    }
  };

  const releaseCrdtHandle = (
    poolRef: ChannelBlockYjsPool | null,
    channelId: string | null,
    blockId: string | null,
    token: string | null,
    skipPark: boolean,
  ) => {
    const crdt = s.crdtSession;
    if (!crdt) return;
    s.crdtSession = null;
    crdt.bindComposingGate(null);
    crdt.bindInboundDeferGate(null);
    const shouldDrainFlush = s.flushedBeforeDestroy || crdt.hasPendingFlush;
    if (!skipPark && poolRef && channelId && blockId && token && !s.crdtFallback && crdt.canPark()) {
      poolRef.release(channelId, blockId, token, crdt, { drainFlush: shouldDrainFlush });
    } else {
      if (poolRef && channelId && blockId !== null) poolRef.evict(channelId, blockId, { drainFlush: shouldDrainFlush });
      crdt.destroy({ drainFlush: shouldDrainFlush });
    }
  };

  const settlePersistentIdle = (blurView = false) => {
    clearTimers();
    emitDraft(false, true);
    if (blurView && !view.isDestroyed && view.hasFocus()) view.dom.blur();
    s.detachCrdtIfIdle();
  };

  const markDismissedAndStop = () => {
    s.dismissed = true;
    writeLoop.stop();
    clearTimers();
    emitDraft(false, true);
  };

  const dismissAndClose = () => {
    if (isPersistentEdit()) {
      settlePersistentIdle(true);
      return;
    }
    markDismissedAndStop();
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
        if (place !== undefined) b.committedAttachmentsByPlaceRef.current.set(place, item);
      }
      if (rewriteInDoc) {
        rewriteInlineAttachmentRefsInDoc(placeById);
        landBaseline(normalizeAttachmentRefs(s.baselineMarkdown, boundAttachments));
      }
    }
    if (clearEditorBuffer && boundAttachments.length > 0) {
      const nextAttached = b.attachedFilesRef.current.filter((item) => !committedIds.has(item.id));
      b.attachedFilesRef.current = nextAttached;
      b.setAttachedFiles(nextAttached);
    }
  };

  const canonicalizeReferenceBindingsInDoc = (): string => {
    const currentMd = currentMarkdown();
    const planned = planReferenceBindingRewrites(currentMd, b.picksRef.current);
    if (planned.rewritesDescending.length === 0) return currentMd;
    const tr = view.state.tr;
    for (const rewrite of planned.rewritesDescending) {
      tr.insertText(
        rewrite.reference,
        proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.start, currentMd),
        proseMirrorPosOfMarkdownOffset(view.state.doc, rewrite.end, currentMd),
      );
    }
    view.dispatch(sealKernelTransaction(tr.setMeta("liveBlockSync", true)));
    b.updatePicks(planned.nextDraft);
    return currentMarkdown();
  };

  const rollbackFailedCommit = (
    error: unknown,
    prevBaseline: string,
    prevDirty: boolean,
    restoreAttachments?: readonly ChannelAttachment[],
    restorePicks?: ComposerInvocationDraft,
    prevLocalLandedAt?: string,
  ) => {
    if (propsRef.current.mode === "insert" && !s.boundBlockId) committedOnce = false;
    failedDoc = view.state.doc;
    writeLoop.clearQueued();
    b.localLandedAtRef.current = prevLocalLandedAt;
    b.setLocalLandedAt(prevLocalLandedAt);
    landBaseline(prevBaseline);
    s.hasUserDocChange = prevDirty || true;
    s.dismissed = false;
    if (restoreAttachments?.length) b.setAttachedFiles([...restoreAttachments]);
    if (restorePicks) b.updatePicks(restorePicks);
    b.setCommitError(liveBlockCommitErrorFrom(
      error,
      propsRef.current.mode === "insert" ? "Couldn't send the message" : "That didn't work",
      { accountId: b.authUserRef.current?.id, accessToken: b.authAccessTokenRef.current },
      true,
    ));
    if (!view.isDestroyed) {
      if (canPublishDraft()) propsRef.current.onBodyChange?.(currentMarkdown(), b.attachedFilesRef.current);
      emitDraft(true, true);
      view.focus();
    }
  };

  const resumeConfirmation = (beforeSync: DocNode): boolean => {
    const pending = pendingConfirmation;
    pendingConfirmation = null;
    if (!pending || pending.binding !== s.crdtSession || !isCrdtActive() || s.dismissed || view.isDestroyed
      || !view.editable || !view.hasFocus() || isImeBusy() || pending.doc !== beforeSync
      || !pending.doc.eq(view.state.doc) || pending.landed !== landedMarkdown()) return false;
    return commitIfDirty("shortcut", pending.closeAfter);
  };

  const executeCommitRequest = (request: LiveBlockCommitRequest): boolean | Promise<void> => {
    const { reason } = request;
    const persistentEdit = isPersistentEdit();
    const closeAfter = request.closeAfter && !openingCommitNeedsRetry && !persistentEdit;
    const shouldSettlePersistentAfter = request.closeAfter && persistentEdit;
    if (s.dismissed || b.uploadingCountRef.current > 0 || view.isDestroyed) return false;
    if (openingCommitNeedsRetry && reason !== "shortcut") return false;
    const isBoundInsert = propsRef.current.mode === "insert" && s.boundBlockId !== null;
    failedDoc = undefined;
    const rawMd = currentMarkdown();
    const allAttachments = b.attachedFilesRef.current;
    const attachments = isBoundInsert ? allAttachments.filter((item) => !committedAttachmentIds.has(item.id)) : allAttachments;
    const remainingExistingAttachments = (propsRef.current.existingAttachments ?? []).length;
    const unplacedExistingAttachments = countUnplacedAttachments(s.baselineMarkdown, propsRef.current.existingAttachments ?? []);
    const canDeleteEmpty = Boolean(
      (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
      || (isBoundInsert && propsRef.current.onDeleteBoundBlock),
    );
    const live = b.liveChannelRef.current;
    const zeroAgentChannel = live ? channelPresenceInstances(live.presence).length === 0 : Boolean(propsRef.current.startsConversation);

    const decision = planLiveBlockCommit({
      mode: propsRef.current.mode,
      isBoundInsert,
      committedOnce,
      reason,
      closeAfter,
      rawMd,
      baselineMarkdown: s.baselineMarkdown,
      landedMarkdown: landedMarkdown(),
      hasUserDocChange: s.hasUserDocChange,
      initialDirty: Boolean(propsRef.current.initialDirty),
      allowUnchangedShortcutCommit: propsRef.current.allowUnchangedShortcutCommit,
      totalAttachmentCount: allAttachments.length + unplacedExistingAttachments,
      pendingAttachmentCount: restoredUploads && !s.hasUserDocChange ? 0 : attachments.length,
      isZeroAgentChannel: zeroAgentChannel,
      canDeleteEmpty,
      startsConversation: Boolean(propsRef.current.startsConversation),
    });

    if (decision.kind === "reject_incomplete") {
      b.setCommitError(plainLiveBlockCommitError(decision.errorMessage));
      return false;
    }
    if (decision.kind === "noop" || decision.kind === "hold") {
      if (decision.shouldDismiss) dismissAndClose();
      return false;
    }
    if (decision.kind === "delete_empty") {
      const flushReason = reason === "keepup" ? "pause" : reason;
      if (remainingExistingAttachments === 0 && isCrdtActive() && propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock) {
        const deleteFlush = s.crdtSession!.flushDelete(flushReason);
        if (deleteFlush) {
          s.flushedBeforeDestroy = true;
          s.skipParkOnUnmount = true;
          markDismissedAndStop();
          releaseBoundOwnership();
          void propsRef.current.onDeleteEmptyBlock({
            crdtFlushed: true,
            settled: deleteFlush.settled,
            commandId: deleteFlush.commandId,
            ...(deleteFlush.expectedEntityVersion !== undefined ? { expectedEntityVersion: deleteFlush.expectedEntityVersion } : {}),
          });
          return true;
        }
      }
      const activeBoundId = isBoundInsert ? s.boundBlockId : null;
      s.skipParkOnUnmount = true;
      markDismissedAndStop();
      releaseBoundOwnership();
      if (activeBoundId && propsRef.current.onDeleteBoundBlock) void propsRef.current.onDeleteBoundBlock(activeBoundId);
      else if (propsRef.current.onDeleteEmptyBlock) void propsRef.current.onDeleteEmptyBlock({ crdtFlushed: false });
      else propsRef.current.onCancel();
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
    if (reason === "shortcut" && propsRef.current.completion?.enabled) b.completionRef.current.dismissCompletion();

    const prevLocalLandedAt = b.localLandedAtRef.current;
    const recordCommandLanding = (landedBody: string) => {
      if (holdsCommands || suppressAutoSummon || decision.hasIncompleteCommands) return;
      if (!hasPendingShortcutCommands && !/[@＠]/u.test(landedBody)) return;
      const landedAt = new Date().toISOString();
      b.localLandedAtRef.current = landedAt;
      b.setLocalLandedAt(landedAt);
    };

    const hasReferenceBindings = Boolean(b.picksRef.current?.bindings.length);
    const addressed = attachments.every((file) => {
      const ref = documentFileReference(file);
      return Boolean(ref && rawMd.includes(ref));
    });
    const canAttachViaCrdt = addressed || Boolean(propsRef.current.crdtSession?.onAttachAttachments);
    const firstAppend = propsRef.current.crdtSession?.appendAtTail && !isBoundInsert && propsRef.current.mode === "insert";
    const appendThroughDocument = firstAppend && addressed && s.crdtSession?.append && !s.crdtFallback && !s.crdtSession.fallback;
    const documentWrite = appendThroughDocument || (!firstAppend && s.crdtAttached && !s.crdtFallback && canAttachViaCrdt);
    if (documentWrite && !isCrdtActive()) {
      if (hasPendingShortcutCommands && s.crdtSession && request.shortcutBody === rawMd.trim()) {
        pendingConfirmation = {
          binding: s.crdtSession,
          doc: view.state.doc,
          landed: landedMarkdown(),
          closeAfter: request.closeAfter,
        };
      }
      return false;
    }
    pendingConfirmation = null;
    if (appendThroughDocument && hasReferenceBindings) canonicalizeReferenceBindingsInDoc();
    if (!firstAppend && isCrdtActive() && canAttachViaCrdt) {
      if (!s.hasUserDocChange && !hasPendingShortcutCommands && attachments.length === 0) {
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
        s.inlineFlushId = flushId;
        if (isBoundInsert) {
          if (shouldCloseAfter) {
            s.flushedBeforeDestroy = true;
            dismissAndClose();
          }
          return;
        }
        if (shouldCloseAfter) {
          s.flushedBeforeDestroy = true;
          markDismissedAndStop();
          return propsRef.current.onCommit(committedBody, { ...meta, flushId });
        }
        if (shouldSettlePersistentAfter) {
          clearTimers();
          emitDraft(false, true);
          const result = propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
          void Promise.resolve(result).finally(() => {
            if (!view.isDestroyed && !view.hasFocus() && !s.hasUserDocChange) s.detachCrdtIfIdle();
          });
          return result;
        }
        void propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
        return undefined;
      };
      if (attachments.length === 0) {
        if (!s.crdtSession!.flush({ reason: flushReason, commandId: flushId })) return false;
        recordCommandLanding(flushMd);
        s.inFlightFlushMd = flushMd;
        s.hasUserDocChange = holdsCommands;
        b.setCommitError(null);
        const { body, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
        void finalizeCrdtFlush(body, meta);
        return true;
      }
      const prevBaseline = s.baselineMarkdown;
      const prevDirty = s.hasUserDocChange;
      const prevPicks = b.picksRef.current;
      const attachmentPlaceMap = buildAttachmentPlaceMap(attachments).placeById;
      const { body: builtBody, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
      const wireBody = normalizeAttachmentRefs(builtBody, attachments);
      recordCommandLanding(flushMd);
      landBaseline(flushMd);
      s.hasUserDocChange = holdsCommands;
      b.setCommitError(null);
      return (async () => {
        try {
          if (!addressed) await propsRef.current.crdtSession!.onAttachAttachments!(attachments);
          recordCommittedAttachments(attachments, attachmentPlaceMap, liveMediaShouldClearEditorBuffer(shouldCloseAfter, true));
          if (!s.dismissed && isCrdtActive() && s.crdtSession!.flush({
            reason: flushReason,
            commandId: flushId,
          })) {
            await finalizeCrdtFlush(wireBody, meta);
            return;
          }
          if (view.isDestroyed) return;
          throw new UserFacingProblem("The live editing connection dropped before saving. Try again.", true);
        } catch (error: unknown) {
          rollbackFailedCommit(error, prevBaseline, prevDirty, undefined, prevPicks, prevLocalLandedAt);
        }
      })();
    }

    const prevBaseline = s.baselineMarkdown;
    const prevDirty = s.hasUserDocChange;
    const prevPicks = b.picksRef.current;
    const httpBaseBody = s.lastConfirmedServerBody;
    const consumedStagedLead = propsRef.current.mode === "insert" && !isBoundInsert && propsRef.current.stagedLeadMarkdown
      ? materializeStagedLeadInView(view)
      : null;
    const effectiveMd = consumedStagedLead ? `${consumedStagedLead}${md}` : md;
    if (propsRef.current.mode === "edit") s.hasReceivedPostCommitSync = false;
    if (propsRef.current.mode === "insert" && !isBoundInsert) {
      emitDraft(false, true);
      committedOnce = true;
    }
    recordCommandLanding(effectiveMd);
    landBaseline(effectiveMd);
    s.hasUserDocChange = holdsCommands;
    b.setCommitError(null);
    if (shouldCloseAfter) {
      s.dismissed = true;
      clearTimers();
      emitDraft(false, true);
    }
    const rawBuilt = buildCommitPayload(md, reason, attachments, landsInPlace, !holdsCommands ? rawMd : undefined);
    const builtBody = consumedStagedLead ? `${consumedStagedLead}${rawBuilt.body}` : rawBuilt.body;
    const attachmentPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert) && attachments.length > 0
      ? buildAttachmentPlaceMap(attachments).placeById
      : null;
    const wireBody = isBoundInsert || propsRef.current.mode === "edit" ? normalizeAttachmentRefs(builtBody, attachments) : builtBody;
    const commitMeta: LiveBlockCommitMeta = {
      ...rawBuilt.meta,
      ...(shouldSettlePersistentAfter ? { keepOpen: true } : {}),
      ...(suppressAutoSummon && !isBoundInsert && propsRef.current.mode === "insert" ? { launch: false } : {}),
      ...(propsRef.current.mode === "edit" || isBoundInsert ? { baseBody: httpBaseBody } : {}),
    };
    const committedIds = new Set(attachments.map((item) => item.id));
    if (attachments.length > 0 && liveMediaShouldClearEditorBuffer(shouldCloseAfter, false)) {
      b.setAttachedFiles((prev) => prev.filter((item) => !committedIds.has(item.id)));
    }
    const activeBoundId = isBoundInsert ? s.boundBlockId : null;
    const onAppended = appendThroughDocument ? propsRef.current.crdtSession?.captureAppend?.() : undefined;
    const commitPromise = appendThroughDocument
      ? s.crdtSession!.append!(commitMeta.launch !== false, reason === "keepup" ? "pause" : reason).then((u) => u.blockId)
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
        if (typeof committedId === "string" && committedId.length > 0) latestResolvedBlockId = committedId;
        if (appendThroughDocument && view.isDestroyed) return;
        s.preHttpCommitServerBody = httpBaseBody;
        s.lastConfirmedServerBody = normalizeAttachmentRefs(
          isOpeningReplayReceipt && opening ? opening.body : wireBody,
          isOpeningReplayReceipt && opening?.attachments ? opening.attachments : attachments,
        );
        const committedLocalAttachments = opening?.attachments ?? attachments;
        const resolvedPlaceMap = propsRef.current.mode === "edit" || isBoundInsert
          ? attachmentPlaceMap
          : (committedLocalAttachments.length > 0 ? buildAttachmentPlaceMap(committedLocalAttachments).placeById : null);
        recordCommittedAttachments(
          committedLocalAttachments,
          resolvedPlaceMap,
          propsRef.current.mode === "edit" && liveMediaShouldClearEditorBuffer(shouldCloseAfter, true),
          propsRef.current.mode === "edit" || isBoundInsert,
        );
        if (propsRef.current.mode === "edit") {
          s.hasLocalHttpCommit = true;
          s.hasReceivedPostCommitSync = false;
        }
        if (activeBoundId) return;
        const hasBlockId = typeof committedId === "string" && committedId.length > 0 && !view.isDestroyed;
        const queuedCloseClean = !propsRef.current.startsConversation && writeLoop.hasQueuedClose()
          && currentMarkdown().trim() === (opening?.body ?? builtBody).trim();
        const resolvedAction = liveInsertCommitResolvedAction({
          isInsert: propsRef.current.mode === "insert",
          closeAfter: shouldCloseAfter,
          dismissed: s.dismissed,
          queuedCloseAfter: queuedCloseClean,
          hasBlockId,
          hasBindHandler: Boolean(propsRef.current.onEditBoundBlock),
        });
        if (resolvedAction === "bind_in_place" && hasBlockId) {
          s.boundBlockId = committedId;
          b.setBoundBlockIdState(committedId);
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
        if (appendThroughDocument || (propsRef.current.startsConversation && !shouldCloseAfter && !s.boundBlockId)) {
          openingCommitNeedsRetry = true;
        }
        rollbackFailedCommit(error, prevBaseline, prevDirty, attachments, prevPicks, prevLocalLandedAt);
      } finally {
        if (appendedId) onAppended?.(appendedId);
      }
    })();
  };

  const retryCommit = () => {
    if (s.dismissed || view.isDestroyed) return;
    b.setCommitError(null);
    void executeCommitRequest({ reason: "shortcut", closeAfter: false });
    if (!view.isDestroyed) view.focus();
  };
  b.retryCommitRef.current = retryCommit;

  const flushUnmountSnapshot = (targetBlockId: string, snapshot: UnmountFlushSnapshot) => {
    const remainingAttachments = snapshot.attachments.filter((item) => !committedAttachmentIds.has(item.id));
    const trimmedSnapshot = snapshot.markdown.trim();
    if ((!trimmedSnapshot && remainingAttachments.length === 0 && !snapshot.clearsCaption)
      || (trimmedSnapshot === s.baselineMarkdown.trim() && remainingAttachments.length === 0)) return;
    const landed = landedMarkdown();
    if (liveBlockPauseLanding("edit", landed, snapshot.markdown) === null) return;
    const plan = resolveBlockFlushPlan("blur", landed, snapshot.markdown);
    if (plan.action !== "commit" || (plan.holdsCommands && remainingAttachments.length === 0 && plan.body.trim() === s.baselineMarkdown.trim())) return;
    const sent = plan.body.trim() ? composerSendDraft(snapshot.picks, plan.body.trim()) : { body: "" };
    const wireBody = normalizeAttachmentRefs(sent.body, remainingAttachments);
    if (!wireBody.trim() && remainingAttachments.length === 0 && !snapshot.clearsCaption) return;
    const commitMeta: LiveBlockCommitMeta = {
      reason: "blur",
      baseBody: s.lastConfirmedServerBody,
      ...(snapshot.clearsCaption ? { rawText: snapshot.markdown } : {}),
      ...(remainingAttachments.length > 0 ? { attachments: remainingAttachments } : {}),
    };
    const promise = propsRef.current.mode === "insert" && propsRef.current.onEditBoundBlock
      ? propsRef.current.onEditBoundBlock(targetBlockId, wireBody, commitMeta)
      : propsRef.current.mode === "edit"
        ? propsRef.current.onCommit(wireBody, commitMeta)
        : undefined;
    if (promise) void Promise.resolve(promise).catch(() => undefined);
  };

  const reconcilePostCommit = () => {
    const docDiverged = !view.isDestroyed && currentMarkdown().trim() !== s.baselineMarkdown.trim();
    const targetBlockId = s.boundBlockId ?? latestResolvedBlockId;
    const action = liveInsertPostCommitAction({
      dismissed: s.dismissed,
      hasQueuedCommit: writeLoop.hasQueued(),
      hasUnmountSnapshot: unmountFlushSnapshot !== null,
      docDiverged,
      hasUnsentAttachments: unsentAttachmentsOf().length > 0,
      hasBoundOrEditTarget: Boolean(targetBlockId && (propsRef.current.mode === "edit" || propsRef.current.onEditBoundBlock)),
    });
    if (action === "schedule_auto_commit") {
      if (docDiverged) s.hasUserDocChange = true;
      if (!openingCommitNeedsRetry) scheduleAutoCommit();
    } else if (action === "flush_unmount_snapshot" && unmountFlushSnapshot && targetBlockId) {
      const snapshot = unmountFlushSnapshot;
      unmountFlushSnapshot = null;
      flushUnmountSnapshot(targetBlockId, snapshot);
    }
    if (!s.dismissed && s.pendingCrdtAttach && !s.crdtAttached && !s.crdtFallback && s.crdtSession?.synced) scheduleCrdtAttach();
    if (isPersistentEdit() && !view.isDestroyed && !view.hasFocus() && !s.hasUserDocChange && !writeLoop.isInFlight()) s.detachCrdtIfIdle();
  };

  const writeLoop = createLiveBlockWriteLoop({
    execute: executeCommitRequest,
    onQueuedShortcut: () => { if (propsRef.current.completion?.enabled) b.completionRef.current.dismissCompletion(); },
    onIdle: reconcilePostCommit,
    onSettled: reconcilePostCommit,
  });

  const commitIfDirty = (reason: LiveBlockCommitMeta["reason"], closeAfter: boolean): boolean => {
    if (s.dismissed || b.uploadingCountRef.current > 0) return false;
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
      s.dismissed || view.isDestroyed || openingCommitNeedsRetry || failedDoc === view.state.doc
      || writeLoop.isInFlight() || isImeBusy() || b.uploadingCountRef.current > 0
      || isAttachmentPickerActive() || (isCrdtActive() && s.crdtSession?.hasPendingFlush)
    ) return false;
    const raw = currentMarkdown();
    if (hasTrailingIncompleteTrigger(raw) || isAnyCompletionOpen()) {
      const tail = raw.trimEnd();
      const at = Math.max(tail.lastIndexOf("@"), tail.lastIndexOf("＠"));
      if (at < 0 || /\s/u.test(tail.slice(at))) return false;
      const addressed = parseBoundCollaboratorDeclarations(tail).some((m) => m.start === at && tail.slice(m.headEnd) !== ":");
      if (!addressed) {
        const summon = writtenBlockCommands(tail).find((c) => c.start === at && c.kind === "summon");
        if (!summon || summon.end === tail.length || tail[summon.end] === ":"
          || !writtenBlockCommands(landedMarkdown()).some((c) => c.key === summon.key)) return false;
      }
    }
    if (shouldBufferLiveBlockAutoCommit("edit", landedMarkdown(), raw)) return false;
    const { mode, underBlockId, afterBlockId } = propsRef.current;
    const freshTail = mode === "insert" && !s.boundBlockId && !underBlockId && !afterBlockId;
    return !freshTail || liveBlockPauseLanding("insert", "", raw) === raw;
  };

  const scheduleAutoCommit = () => {
    if (s.dismissed || openingCommitNeedsRetry || (!s.hasUserDocChange && unsentAttachmentsOf().length === 0)) return;
    writeLoop.scheduleAutoCommit(() => {
      if (canAutoCommitNow()) commitIfDirty("pause", propsRef.current.mode === "insert" && !propsRef.current.onEditBoundBlock);
    });
  };
  b.resumeAutoCommitRef.current = scheduleAutoCommit;

  const cancelAndRevertIfBuffered = () => {
    const effectiveBaseline = propsRef.current.mode === "edit" || s.boundBlockId !== null ? s.baselineMarkdown : "";
    if (s.hasUserDocChange && !view.isDestroyed && shouldBufferCollaborationDeclarationEdit(effectiveBaseline, currentMarkdown())) {
      replaceDocWithMarkdown(view, effectiveBaseline);
      s.hasUserDocChange = false;
    }
    b.setCommitError(null);
    dismissAndClose();
  };

  const dropPendingCommands = (): boolean => {
    if (view.isDestroyed) return false;
    const current = currentMarkdown();
    const landing = landedCommandProjection(landedMarkdown(), current);
    if (landing === null) return false;
    if (landing !== current) replaceDocWithMarkdown(view, landing);
    b.setCommitError(null);
    return true;
  };

  const escapeEditing = () => {
    if (!dropPendingCommands()) {
      cancelAndRevertIfBuffered();
      return;
    }
    if (s.hasUserDocChange && currentMarkdown().trim() !== s.baselineMarkdown.trim()) {
      commitIfDirty("shortcut", true);
      if (propsRef.current.persistent && !view.isDestroyed) view.dom.blur();
      return;
    }
    dismissAndClose();
  };

  const session = Object.assign(s, {
    attachView(editor: EditorView, schedule: () => void, updateMenu: (active: EditorView) => void) {
      view = editor;
      scheduleCrdtAttach = schedule;
      updateMentionMenu = updateMenu;
    },
    resumeConfirmation,
    cancelConfirmation() { pendingConfirmation = null; },
    get awaitingConfirmationSync() { return pendingConfirmation !== null; },
    deferComposingDraft,
    reportConfirmedDraft,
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
    releaseCrdtHandle,
    landedMarkdown,
    dropPendingCommands,
    history,
    cancelAndRevertIfBuffered,
    escapeEditing,
    landBaseline,
    initialOpenBody,
    canPublishDraft,
    initialDoc,
    imeGuard,
    ensureStagedAppendAnchor,
    attachActiveWindowListeners,
    ensureKeepaliveTimer,
    host,
    isInsideEditorSurface,
    keepOpenOnBlur,
    scheduleBlurCommit,
  });

  const {
    unsubscribeAttachmentPicker, activePendingUploads, activeCommittedAttachmentsByPlace,
    uploadHandle, liveUploadHandle, unregisterLiveView, readViewResources,
  } = mountLiveBlockView(b, session);

  const destroy = () => {
    if (propsRef.current.focusComposerRef) propsRef.current.focusComposerRef.current = null;
    const { focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken } = readViewResources();
    if (materializeLeadRef) materializeLeadRef.current = null;
    if (seedEarlyInputRef) seedEarlyInputRef.current = null;
    if (propsRef.current.onCaptureTableScrollOffsets && docHasTable(view.state.doc)) {
      propsRef.current.onCaptureTableScrollOffsets(captureTableScrollOffsets(view.dom));
    }
    detachActiveWindowListeners();
    unsubscribeAttachmentPicker();
    if (focusRaf) window.cancelAnimationFrame(focusRaf);
    const emptyUntouchedDom = !s.hasUserDocChange && s.baselineMarkdown.length === 0 && !view.isDestroyed
      && ((view.state.doc.childCount === 1 && Boolean(view.state.doc.firstChild?.isTextblock) && view.state.doc.firstChild!.content.size === 0)
        || view.state.doc.textContent.length === 0)
      && (view.dom.textContent ?? "").length === 0;
    const untouchedClean = !s.hasUserDocChange && (!s.hadFocusSinceMount || emptyUntouchedDom) && b.attachedFilesRef.current.length === 0;
    const blurredBeforeUnmount = s.pendingBlurCommit || deferredCommitAfterIme !== null || (!view.isDestroyed && !view.hasFocus());
    const activeImeComposing = !untouchedClean && !blurredBeforeUnmount && (imeGuard.isComposing() || (!view.isDestroyed && view.composing));
    if (!untouchedClean && !view.isDestroyed && !activeImeComposing) {
      s.tcbDomEnvelope?.verifyDomBatchOrRecover(readEditableDomText(view.dom));
      flushViewDomObserver(view);
    }
    const currentMdOnUnmount = view.isDestroyed || untouchedClean ? s.baselineMarkdown : currentMarkdown();
    const isBoundOrEdit = propsRef.current.mode === "edit" || s.boundBlockId !== null;
    const unsentOnUnmount = unsentAttachmentsOf();
    const unplacedExisting = countUnplacedAttachments(s.baselineMarkdown, propsRef.current.existingAttachments ?? []);
    const canDeleteEmptyOnUnmount = Boolean(
      (propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock)
      || (s.boundBlockId !== null && propsRef.current.onDeleteBoundBlock),
    );
    const clearedBody = isBoundOrEdit && s.hasUserDocChange && !view.isDestroyed && !currentMdOnUnmount.trim() && unsentOnUnmount.length === 0;
    const clearsCaption = clearedBody && unplacedExisting > 0;
    const hasDirtyOnUnmount =
      (currentMdOnUnmount.trim().length > 0 && currentMdOnUnmount.trim() !== s.baselineMarkdown.trim())
      || unsentOnUnmount.length > 0
      || (s.hasUserDocChange && (currentMdOnUnmount.trim().length > 0 || unsentOnUnmount.length > 0))
      || clearsCaption
      || (clearedBody && canDeleteEmptyOnUnmount && unplacedExisting === 0);

    const unmountAction = liveInsertUnmountFlushAction({
      dismissed: s.dismissed,
      activeImeComposing,
      uploading: b.uploadingCountRef.current > 0,
      hasDirtyContent: hasDirtyOnUnmount,
      isBoundOrEdit,
      committing: writeLoop.isInFlight(),
      shouldCommitOnUnmount: propsRef.current.shouldCommitOnUnmount?.() ?? true,
    });
    if (unmountAction === "commit_now") {
      s.pendingBlurCommit = false;
      imeGuard.destroy();
      s.crdtSession?.bindComposingGate(null);
      s.crdtSession?.bindInboundDeferGate(null);
      if (commitIfDirty("blur", propsRef.current.mode === "insert" && s.boundBlockId === null) && isCrdtActive()) {
        s.flushedBeforeDestroy = true;
      }
    } else if (unmountAction === "capture_for_inflight") {
      s.pendingBlurCommit = false;
      unmountFlushSnapshot = {
        markdown: currentMdOnUnmount,
        clearsCaption,
        attachments: unsentOnUnmount,
        picks: b.picksRef.current,
      };
    } else {
      if (!s.dismissed && hasDirtyOnUnmount && canPublishDraft()) {
        propsRef.current.onBodyChange?.(withoutPendingPictures(currentMdOnUnmount, activePendingUploads), unsentOnUnmount);
      }
      if (!activeImeComposing) {
        s.crdtSession?.bindComposingGate(null);
        s.crdtSession?.bindInboundDeferGate(null);
      }
    }

    deferredCommitAfterIme = null;
    if (!s.dismissed) {
      s.dismissed = true;
      if (emittedActiveDraft) emitDraft(false, true);
    }
    writeLoop.stop();
    clearTimers();
    s.tcbDomEnvelope?.destroy();
    s.tcbDomEnvelope = null;
    imeGuard.destroy();
    if (b.imeGuardRef.current === imeGuard) b.imeGuardRef.current = null;
    s.crdtUnsubscribe?.();
    s.crdtUnsubscribe = null;
    releaseBoundOwnership(true);
    if (s.reportedEditingCursor && propsRef.current.mode === "edit" && propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
      b.reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
    }
    const pendingPreviewUrlsToRevoke: string[] = [];
    for (const item of activePendingUploads.values()) {
      item.controller.abort();
      item.request?.abort();
      if (item.previewUrl) pendingPreviewUrlsToRevoke.push(item.previewUrl);
    }
    activePendingUploads.clear();
    activeCommittedAttachmentsByPlace.clear();
    b.uploadingCountRef.current = 0;
    delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
    if (uploadHandle?.current === liveUploadHandle) uploadHandle.current = null;
    b.completionFieldRef.current = null;
    b.activeCompletionBlockRef.current = null;
    if (b.retryCommitRef.current === retryCommit) b.retryCommitRef.current = null;
    b.viewRef.current = null;
    b.setEditorView(null);
    unregisterLiveView();
    delete view.dom.dataset.liveBlockFocused;

    const canDeferViewDestroy = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
      && !s.crdtSession && pendingPreviewUrlsToRevoke.length === 0
      && (untouchedClean || !view.dom.querySelector("video, audio"));
    if (canDeferViewDestroy) {
      const domObserver = (view as unknown as { domObserver?: {
        stop?: () => void;
        observer?: { disconnect?: () => void }
      } }).domObserver;
      if (s.hasUserDocChange) domObserver?.stop?.();
      else domObserver?.observer?.disconnect?.();
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          if (!view.isDestroyed) view.destroy();
          if (view.dom.parentNode === host) host.removeChild(view.dom);
        }, 180);
      });
    } else {
      view.destroy();
      if (view.dom.parentNode === host) host.removeChild(view.dom);
    }
    for (const url of pendingPreviewUrlsToRevoke) URL.revokeObjectURL(url);
    releaseCrdtHandle(crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken, s.skipParkOnUnmount);
  };
  return { session, destroy };
}
