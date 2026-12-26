"use client";

import type { Node as DocNode } from "prosemirror-model";
import { hasTrailingIncompleteTrigger, liveInsertAcceptsDraftChange, liveInsertCommitResolvedAction, liveInsertPostCommitAction, liveInsertUnmountFlushAction, liveMediaShouldClearEditorBuffer } from "@xmatrix/core-mbt";
import { channelPresenceInstances, diffBlockCommands, parseBoundCollaboratorDeclarations, writtenBlockCommands, landedCommandProjection, resolveBlockFlushPlan, shouldBufferCollaborationDeclarationEdit, type LiveBlockDraftInput, type ChannelAttachment } from "@xmatrix/protocol";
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
import {
  sessionBuildAttachmentPlaceMap, sessionCanAutoCommitPrecheck, sessionCanFlushUnmountSnapshot,
  sessionCanResumeConfirmation, sessionCombineStagedAppend, sessionIsPositiveDecimalRef,
  sessionPlanAutoCommitTriggerCheck, sessionPlanBlurCommit, sessionPlanCommitFailure,
  sessionPlanCommitPrecheck, sessionPlanCommitReceipt, sessionPlanCommitTransportRoute,
  sessionPlanConfirmedDraftReport, sessionPlanDeferCommitIme, sessionPlanEarlyInputInsert,
  sessionPlanEmitDraftThrottle, sessionPlanEscapeEditing, sessionPlanStagedAppendAfterIme,
  sessionPlanUnmountDirty, sessionPlanUnmountTeardown, sessionShouldRecordCommandLanding,
} from "#mbt/editor_bridge_models";

function buildDraftPayload(
  props: LiveBlockEditorProps, doc: DocNode, from: number, to: number, head: number, active: boolean,
): LiveBlockDraftInput {
  const o = active ? markdownCursorOffsetsOf(doc, from, to, head) : { markdown: "", caretOffset: 0, selectionStart: 0, selectionEnd: 0 };
  const anchor = props.mode === "edit"
    ? { blockId: props.blockId }
    : { ...(props.afterBlockId ? { afterBlockId: props.afterBlockId } : {}), ...(props.underBlockId ? { underBlockId: props.underBlockId } : {}) };
  return {
    draftId: props.draftId, mode: props.mode, ...anchor,
    body: active ? o.markdown : "", caretOffset: active ? o.caretOffset : 0,
    ...(active ? { selectionStart: o.selectionStart, selectionEnd: o.selectionEnd } : {}), active,
  };
}

export type LiveBlockSession = NonNullable<ReturnType<typeof openLiveBlockSession>>["session"];
export function mountLiveBlockEditor(bindings: LiveBlockBindings) { return openLiveBlockSession(bindings)?.destroy; }

function openLiveBlockSession(bindings: LiveBlockBindings) {
  const {
    hostRef, propsRef, docCacheRef, authUserRef, authAccessTokenRef, setLandedDraft, viewRef, setBoundBlockIdState, localLandedAtRef,
    setLocalLandedAt, canPublishDraftRef, picksRef, setPicks, setDraftText, setIsEmptyDoc,
    setCommitError, retryCommitRef, wrapRef, menuRef, openDraftImageIdRef, uploadingCountRef, completionRef,
    setMentionQuery, syncMentionDecorations, syncSelectionBarRef, imeGuardRef, mentionOpenRef, sendDraftRef, liveChannelRef,
    committedAttachmentsByPlaceRef, attachedFilesRef, setAttachedFiles, updatePicks,
    resumeAutoCommitRef, reportHumanCursorRef, completionFieldRef, activeCompletionBlockRef, setEditorView,
  } = bindings;
  const host = hostRef.current;
  if (!host) return;
  if (host.firstChild) host.replaceChildren();

  const history = new BlockHistory();
  const initialDoc = buildInitialDoc(propsRef.current.initialBody, docCacheRef.current);
  const initialOpenBody = editableMarkdownOf(initialDoc);
  const restoredUploads = Boolean(propsRef.current.initialDraftAttachments?.length);
  const initialBaseline = propsRef.current.initialBaselineBody !== undefined
    ? editableMarkdownOf(buildInitialDoc(propsRef.current.initialBaselineBody, docCacheRef.current))
    : initialOpenBody;
  const isPersistentEdit = () => Boolean(propsRef.current.persistent && propsRef.current.mode === "edit");

  let commandRefreshQueued = false;
  let broadcastTimer: number | null = null;
  let keepaliveTimer: number | null = null;
  let lastBroadcastAt = 0;
  let deferredCommitAfterIme: { reason: LiveBlockCommitMeta["reason"]; closeAfter: boolean } | null = null;
  let latestResolvedBlockId: string | null = propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null;
  type UnmountFlushSnapshot = { readonly markdown: string; readonly attachments: readonly ChannelAttachment[]; readonly picks: ComposerInvocationDraft | undefined; readonly clearsCaption: boolean };
  let unmountFlushSnapshot: UnmountFlushSnapshot | null = null;
  const committedAttachmentIds = new Set<string>();
  let committedOnce = false;
  let emittedActiveDraft = false;
  let windowListenersAttached = false;
  let stagedAppendAnchorMd: string | null = null;
  let lastSeenStagedAppend: string | null = null;
  let earlyInsertedCount = 0;
  let composingDraft = false;
  let openingCommitNeedsRetry = false;
  let failedDoc: DocNode | undefined;
  // A confirmation belongs to this editor. Its display can advance before
  // the write, but autosave and resume must still compare against the baseline.
  let pendingConfirmation: {
    body: string; at: string; doc: DocNode; landed: string;
    // A null binding waits for the preceding write in the serial queue.
    binding: DocumentEditorBinding | null; closeAfter: boolean;
  } | null = null;
  const inFlightFlushes = new Map<string, { readonly body: string; readonly at?: string }>();
  let landedAt: string | undefined;
  let view: EditorView;
  let scheduleCrdtAttach: () => void;
  let updateMentionMenu: (active: EditorView) => void;

  const latestConfirmedInFlightFlush = (): { readonly body: string; readonly at: string } | null => {
    let latest: { readonly body: string; readonly at: string } | null = null;
    for (const item of inFlightFlushes.values()) {
      if (item.at) latest = { body: item.body, at: item.at };
    }
    return latest;
  };
  const landedMarkdown = (): string => (propsRef.current.mode === "edit" || session.boundBlockId !== null || committedOnce ? session.baselineMarkdown : "");
  const effectiveLandedMarkdown = (): string => latestConfirmedInFlightFlush()?.body ?? landedMarkdown();
  const commandMarkdown = (): string => pendingConfirmation?.body ?? effectiveLandedMarkdown();
  const syncLandedDraft = (targetView?: EditorView) => {
    const at = pendingConfirmation?.at ?? latestConfirmedInFlightFlush()?.at ?? landedAt;
    localLandedAtRef.current = at;
    setLocalLandedAt(at);
    setLandedDraft(commandMarkdown());
    if (commandRefreshQueued || (!targetView && !viewRef.current)) return;
    commandRefreshQueued = true;
    queueMicrotask(() => {
      commandRefreshQueued = false;
      const cv = targetView ?? viewRef.current;
      if (cv && !cv.isDestroyed) cv.setProps({});
    });
  };
  const landBaseline = (next: string, targetView?: EditorView) => {
    session.baselineMarkdown = next;
    syncLandedDraft(targetView);
  };
  const settleFlush = (confirmed: boolean, opId?: string): boolean => {
    if (opId !== undefined) {
      const sent = inFlightFlushes.get(opId);
      if (!sent) return false;
      inFlightFlushes.delete(opId);
      if (confirmed) {
        if (sent.at) {
          landedAt = sent.at;
          landBaseline(sent.body);
        } else {
          const projected = landedCommandProjection(session.baselineMarkdown, sent.body);
          landBaseline(projected ?? session.baselineMarkdown);
        }
      } else syncLandedDraft();
      return true;
    }
    if (inFlightFlushes.size === 0) return false;
    const confirmedAt = latestConfirmedInFlightFlush()?.at;
    const entries = Array.from(inFlightFlushes.values());
    inFlightFlushes.clear();
    if (confirmed) {
      const last = entries[entries.length - 1]!;
      landedAt = confirmedAt ?? last.at ?? landedAt;
      landBaseline(last.body);
    } else syncLandedDraft();
    return true;
  };
  const canPublishDraft = () => liveInsertAcceptsDraftChange(session.dismissed, session.boundBlockId !== null || committedOnce);
  canPublishDraftRef.current = canPublishDraft;
  const isCrdtActive = (): boolean => Boolean(session.crdtSession && session.crdtAttached && !session.crdtFallback && session.crdtSession.synced);
  const currentMarkdown = (targetView: EditorView = view) => editableMarkdownOf(targetView.state.doc);

  const clearEditTimers = () => {
    writeLoop.cancelAutoCommit();
    if (session.crdtAttachTimer !== null) { window.clearTimeout(session.crdtAttachTimer); session.crdtAttachTimer = null; }
    if (broadcastTimer !== null) { window.clearTimeout(broadcastTimer); broadcastTimer = null; }
  };
  const clearTimers = () => {
    clearEditTimers();
    if (session.crdtSyncWaitTimer !== null) { window.clearTimeout(session.crdtSyncWaitTimer); session.crdtSyncWaitTimer = null; }
    if (keepaliveTimer !== null) { window.clearInterval(keepaliveTimer); keepaliveTimer = null; }
    if (session.blurCommitTimer !== null) { window.clearTimeout(session.blurCommitTimer); session.blurCommitTimer = null; }
  };

  const isOwnHostNode = (node: Node): boolean => {
    if (!host.contains(node)) return false;
    const editorRoot = view && !view.isDestroyed ? view.dom : null;
    return editorRoot && editorRoot.contains(node) ? !isNodeInsideForeignEditorUi(editorRoot, node) : !isNodeInsideForeignEditorUi(host, node);
  };
  const isInsideEditorSurface = (node: Node | null): boolean => {
    if (!node) return false;
    if (host.contains(node)) return isOwnHostNode(node);
    const el = node instanceof Element ? node : node.parentElement;
    return Boolean(
      wrapRef.current?.contains(node) || bindings.commandBarRef.current?.contains(node) || menuRef.current?.contains(node)
      || isInsideCompletionSurface(node)
      || el?.closest('[data-live-block-attach-trigger="true"], .app-attachment-lightbox, .app-invocation-popup, .app-invocation-inspector'),
    );
  };

  const scheduleBlurCommit = () => {
    if (session.blurCommitTimer !== null) window.clearTimeout(session.blurCommitTimer);
    session.blurCommitTimer = window.setTimeout(() => {
      session.blurCommitTimer = null; session.pendingBlurCommit = false;
      const attachmentPickerOpen = isAttachmentPickerActive();
      const keepOpen = shouldKeepLiveBlockOpenOnBlur({
        hasDocumentFocus: typeof document !== "undefined" ? document.hasFocus() : true,
        hasRelatedTarget: false, pointerDownOutside: session.pointerDownOutside, attachmentPickerOpen,
      });
      const plan = sessionPlanBlurCommit(
        session.dismissed, view.isDestroyed, openDraftImageIdRef.current !== null,
        isInsideEditorSurface(document.activeElement), keepOpen, attachmentPickerOpen,
        uploadingCountRef.current, isPersistentEdit(), !view.isDestroyed && view.hasFocus(),
        session.restoreFocusOnWindowReturn, session.hasUserDocChange,
      );
      if (plan.action === "ignore") return;
      if (plan.action === "keep_open_pause" || plan.action === "keep_open_restore") {
        session.restoreFocusOnWindowReturn = true;
        if (plan.action === "keep_open_pause") commitIfDirty("pause", false);
        return;
      }
      if (propsRef.current.completion?.enabled) completionRef.current.setCursor(-1);
      setMentionQuery(null);
      if (plan.action === "clear_menus_only") return;
      deferredCommitAfterIme = null;
      flushViewDomObserver(view); imeGuard.settleNow(view);
      if (session.dismissed || view.isDestroyed) return;
      commitIfDirty("blur", true);
      if (isPersistentEdit() && !view.hasFocus() && !session.restoreFocusOnWindowReturn && !session.hasUserDocChange) {
        detachActiveWindowListeners(); stopKeepaliveTimer();
      }
    }, 0);
  };

  const onWindowPointerDown = (event: PointerEvent) => {
    if (!isInsideEditorSurface(event.target instanceof Node ? event.target : null)) { session.restoreFocusOnWindowReturn = false; session.pointerDownOutside = true; }
  };
  const onWindowPointerEnd = () => {
    if (session.pointerDownOutside) { session.pointerDownOutside = false; if (session.pendingBlurCommit) scheduleBlurCommit(); }
  };
  const onWindowFocus = () => {
    if (!session.restoreFocusOnWindowReturn || session.dismissed || view.isDestroyed) return;
    session.restoreFocusOnWindowReturn = false;
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement || isOwnHostNode(active)) { view.dom.focus({ preventScroll: true }); view.focus(); }
  };
  const winEvents: ReadonlyArray<readonly [string, EventListener, boolean]> = [
    ["pointerdown", onWindowPointerDown as EventListener, true],
    ["pointerup", onWindowPointerEnd, true],
    ["pointercancel", onWindowPointerEnd, true],
    ["blur", onWindowPointerEnd, false],
    ["focus", onWindowFocus, false],
  ];
  const attachActiveWindowListeners = () => {
    if (windowListenersAttached) return;
    windowListenersAttached = true;
    for (const [e, fn, cap] of winEvents) window.addEventListener(e, fn, cap);
  };
  const detachActiveWindowListeners = () => {
    if (!windowListenersAttached) return;
    windowListenersAttached = false;
    for (const [e, fn, cap] of winEvents) window.removeEventListener(e, fn, cap);
  };
  const ensureKeepaliveTimer = () => {
    if (keepaliveTimer !== null || session.dismissed) return;
    keepaliveTimer = window.setInterval(() => {
      if (!document.hidden && !session.dismissed && !view.isDestroyed && !isImeBusy() && (!isPersistentEdit() || view.hasFocus() || session.hasUserDocChange)) emitDraft(true, true);
    }, LIVE_BLOCK_KEEPALIVE_MS);
  };
  const stopKeepaliveTimer = () => { if (keepaliveTimer !== null) { window.clearInterval(keepaliveTimer); keepaliveTimer = null; } };

  const ensureStagedAppendAnchor = (targetView: EditorView = view) => {
    const nextAppend = propsRef.current.stagedAppendMarkdown || null;
    if (nextAppend !== lastSeenStagedAppend) { lastSeenStagedAppend = nextAppend; stagedAppendAnchorMd = nextAppend ? currentMarkdown(targetView) : null; }
  };

  const replaceDocWithMarkdown = (targetView: EditorView, md: string, selectEnd: boolean) => {
    const tr = targetView.state.tr.replaceWith(0, targetView.state.doc.content.size, buildInitialDoc(md).content).setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true);
    if (selectEnd) tr.setSelection(Selection.atEnd(tr.doc));
    targetView.dispatch(sealKernelTransaction(tr));
  };

  const insertStagedAppendAtEnd = (targetView: EditorView, trailingText = ""): boolean => {
    const appendMd = propsRef.current.stagedAppendMarkdown;
    if (!appendMd || targetView.isDestroyed) return false;
    replaceDocWithMarkdown(targetView, sessionCombineStagedAppend(currentMarkdown(targetView), appendMd, trailingText), true);
    session.hasUserDocChange = true; setDraftText(editableMarkdownOf(targetView.state.doc)); setIsEmptyDoc(false);
    stagedAppendAnchorMd = null; lastSeenStagedAppend = null;
    propsRef.current.onStagedAppendConsumed?.(); propsRef.current.onUserInputEngaged?.();
    return true;
  };

  const materializeStagedLeadInView = (targetView: EditorView = view): string | null => {
    const lead = propsRef.current.stagedLeadMarkdown;
    if (!lead || propsRef.current.mode !== "insert" || session.boundBlockId !== null) return null;
    if (!targetView.isDestroyed) {
      const leadDoc = buildInitialDoc(lead.trimEnd());
      if (leadDoc.content.size > 0) {
        targetView.dispatch(sealKernelTransaction(targetView.state.tr.insert(0, leadDoc.content).setMeta("liveBlockSync", true).setMeta("liveBlockExternal", true)));
        const updatedMd = editableMarkdownOf(targetView.state.doc);
        setDraftText(updatedMd); setIsEmptyDoc(updatedMd.trim().length === 0);
      }
    }
    propsRef.current.onStagedLeadConsumed?.();
    return lead;
  };

  const materializeLeadRef = propsRef.current.materializeLeadRef;
  if (materializeLeadRef) materializeLeadRef.current = () => (!session.dismissed && !view.isDestroyed && materializeStagedLeadInView(view) !== null);

  const reportConfirmedDraft = (targetView: EditorView = view) => {
    const plan = sessionPlanConfirmedDraftReport(
      session.dismissed, targetView.isDestroyed, propsRef.current.mode, session.boundBlockId !== null,
      committedOnce, isImeBusy(targetView), Boolean(propsRef.current.onConfirmedDraftChange),
      targetView.isDestroyed ? "" : currentMarkdown(targetView), propsRef.current.stagedLeadMarkdown ?? "",
    );
    if (plan.should_emit) propsRef.current.onConfirmedDraftChange?.(plan.body);
  };

  const seedEarlyInputRef = propsRef.current.seedEarlyInputRef;
  if (seedEarlyInputRef) {
    seedEarlyInputRef.current = (text: string, shouldFocus = false, appendAtEnd = false) => {
      if (session.dismissed || view.isDestroyed || !text) return;
      ensureStagedAppendAnchor(view);
      if (propsRef.current.stagedAppendMarkdown && insertStagedAppendAtEnd(view, text)) {
        if (shouldFocus) { view.dom.focus({ preventScroll: true }); view.focus(); }
        scheduleAutoCommit(); return;
      }
      const plan = sessionPlanEarlyInputInsert(appendAtEnd, Selection.atStart(view.state.doc).from, Selection.atEnd(view.state.doc).from, view.state.selection.from, view.state.selection.to, earlyInsertedCount, text.length, shouldFocus);
      earlyInsertedCount = plan.next_early_count;
      const tr = view.state.tr.insertText(text, plan.insert_pos, plan.insert_pos);
      if (plan.selection_mode === "after_insert") tr.setSelection(TextSelection.create(tr.doc, plan.selection_pos));
      else if (plan.selection_mode === "at_end") tr.setSelection(Selection.atEnd(tr.doc));
      view.dispatch(sealKernelTransaction(tr));
      if (shouldFocus) { view.dom.focus({ preventScroll: true }); view.focus(); }
      reportConfirmedDraft(view); scheduleAutoCommit();
    };
  }

  const deferComposingDraft = (activeView: EditorView, beforeMentionInput?: EditorState) => {
    if ((!propsRef.current.stagedLeadMarkdown && !beforeMentionInput) || !isImeBusy(activeView)) return false;
    if (beforeMentionInput && !composingDraft && !session.crdtAttached) history.record({ doc: beforeMentionInput.doc, from: beforeMentionInput.selection.from, to: beforeMentionInput.selection.to });
    composingDraft = true;
    return true;
  };

  const syncUiAfterIme = (activeView: EditorView) => {
    syncMentionDecorations(activeView);
    if (isImeBusy(activeView)) return;
    if (session.pendingCrdtFallbackDetach) session.completePendingCrdtFallbackDetach?.();
    if (composingDraft) {
      composingDraft = false; activeView.setProps({});
      const confirmed = currentMarkdown(activeView);
      if (confirmed.trim()) propsRef.current.onUserInputEngaged?.();
      setDraftText(confirmed); updatePicks(updateComposerInvocationDraft(picksRef.current, confirmed));
      if (canPublishDraft()) propsRef.current.onBodyChange?.(confirmed, attachedFilesRef.current);
    }
    ensureStagedAppendAnchor(activeView);
    const appendPlan = sessionPlanStagedAppendAfterIme(propsRef.current.stagedAppendMarkdown ?? "", stagedAppendAnchorMd !== null, stagedAppendAnchorMd ?? "", currentMarkdown(activeView));
    if (appendPlan.should_consume) {
      replaceDocWithMarkdown(activeView, appendPlan.combined, true);
      session.hasUserDocChange = true; setDraftText(editableMarkdownOf(activeView.state.doc)); setIsEmptyDoc(false);
      stagedAppendAnchorMd = null; lastSeenStagedAppend = null; propsRef.current.onStagedAppendConsumed?.();
    }
    if (deferredCommitAfterIme) {
      const deferred = deferredCommitAfterIme; deferredCommitAfterIme = null;
      if (commitIfDirty(deferred.reason, deferred.closeAfter) && deferred.closeAfter) return;
    }
    if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach();
    else if (session.crdtAttached && isCrdtActive() && pendingConfirmation?.binding === session.crdtSession && resumeConfirmation(activeView.state.doc)) return;
    updateMentionMenu(activeView); syncSelectionBarRef.current(activeView); emitDraft(true, false, activeView); reportConfirmedDraft(activeView); scheduleAutoCommit();
  };

  const imeGuard = createDocumentImeGuard({
    getCandidatePhase: () => session.tcbDomEnvelope?.getImeState().core.phase,
    getView: () => viewRef.current,
    onEnterComposition: () => { if (propsRef.current.completion?.enabled) completionRef.current.dismissLaunchContinuation(); clearEditTimers(); ensureStagedAppendAnchor(view); },
    onBareImeKey: () => { writeLoop.cancelAutoCommit(); if (session.crdtAttachTimer !== null) { window.clearTimeout(session.crdtAttachTimer); session.crdtAttachTimer = null; } },
    onBareImeKeySettled: (av) => { if (!session.dismissed) { session.crdtSession?.flushPendingIfReady(); syncUiAfterIme(av); } },
    onSettled: (av, metas) => { if (!session.dismissed) { session.crdtSession?.flushPendingIfReady(); if (metas.length > 0) dispatchDeferredImeMetas(av, metas); syncUiAfterIme(av); } },
    onInputIdle: (av, metas) => {
      if (session.dismissed) return;
      session.crdtSession?.flushDeferredInbound();
      if (metas.length > 0) dispatchDeferredImeMetas(av, metas);
      if (session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach();
    },
  });
  imeGuardRef.current = imeGuard;
  const isImeBusy = (targetView: EditorView = view): boolean => imeGuard.isBusy(targetView);
  const isAnyCompletionOpen = () => Boolean((propsRef.current.completion?.enabled && (completionRef.current.isCompletionOpen || completionRef.current.isCompletionLoading)) || mentionOpenRef.current);

  const emitDraft = (active: boolean, immediate = false, targetView: EditorView = view, selectionOnly = false) => {
    const p = propsRef.current;
    const sendNow = () => {
      broadcastTimer = null;
      if (targetView.isDestroyed || (active && p.mode === "insert" && committedOnce && !session.boundBlockId)) return;
      if (active) emittedActiveDraft = true;
      lastBroadcastAt = Date.now();
      const { from, to, head } = targetView.state.selection;
      const target = p.mode === "insert" && session.boundBlockId ? { ...p, mode: "edit" as const, blockId: session.boundBlockId } : p;
      sendDraftRef.current(buildDraftPayload(target, targetView.state.doc, from, to, head, active));
    };
    const plan = sessionPlanEmitDraftThrottle(Boolean(p.suppressChannelPresence), active, immediate, selectionOnly, Date.now() - lastBroadcastAt, LIVE_BLOCK_BROADCAST_THROTTLE_MS, LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS, broadcastTimer !== null);
    if (plan.action === "send_immediate") { if (broadcastTimer !== null) { window.clearTimeout(broadcastTimer); broadcastTimer = null; } sendNow(); }
    else if (plan.action === "send_now") sendNow();
    else if (plan.action === "schedule") broadcastTimer = window.setTimeout(sendNow, plan.delay_ms);
  };

  const buildCommitPayload = (rawMd: string, reason: LiveBlockCommitMeta["reason"], attachments: readonly ChannelAttachment[], keepOpen = false, rawText?: string) => {
    const trimmed = rawMd.trim();
    const sent = trimmed ? composerSendDraft(picksRef.current, trimmed) : { body: "" };
    return { body: sent.body, meta: { reason, ...(keepOpen ? { keepOpen } : {}), ...(attachments.length > 0 ? { attachments } : {}), ...(rawText !== undefined ? { rawText } : {}) } as LiveBlockCommitMeta };
  };

  const buildAttachmentPlaceMap = (newAttachments: readonly ChannelAttachment[]) => {
    const entries = Array.from(committedAttachmentsByPlaceRef.current.entries());
    const res = sessionBuildAttachmentPlaceMap(
      (propsRef.current.existingAttachments ?? []).map((a) => a?.id ?? ""),
      entries.map(([place]) => place), entries.map(([, item]) => item.id ?? ""), newAttachments.map((item) => item.id ?? ""),
    );
    const placeById = new Map<string, number>();
    for (let i = 0; i < res.ids.length; i += 1) placeById.set(res.ids[i]!, res.places[i]!);
    return { totalCount: res.total_count, placeById };
  };

  const normalizeAttachmentRefs = (markdown: string, newAttachments: readonly ChannelAttachment[]): string => {
    if (!markdown.includes("](attachment:")) return markdown;
    const { totalCount, placeById } = buildAttachmentPlaceMap(newAttachments);
    if (totalCount === 0) return markdown;
    return sentPictures({ body: markdown, selections: [] }, (ref) => {
      const place = sessionIsPositiveDecimalRef(ref) ? Number(ref) : placeById.get(ref);
      if (!place || place > totalCount) return undefined;
      const file = propsRef.current.existingAttachments?.[place - 1] ?? committedAttachmentsByPlaceRef.current.get(place) ?? newAttachments.find((i) => i.id === ref);
      return channelMediaUrl(file) ?? place;
    }).body;
  };

  const rewriteInlineAttachmentRefsInDoc = (placeById: ReadonlyMap<string, number>) => {
    if (view.isDestroyed || placeById.size === 0) return;
    const updates: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
    view.state.doc.descendants((node, pos) => {
      if (node.type.name !== "image") return true;
      const refId = attachmentIdFromImageSrc(String(node.attrs.src ?? ""));
      if (!refId || sessionIsPositiveDecimalRef(refId)) return true;
      const place = placeById.get(refId);
      if (place !== undefined) updates.push({ pos, attrs: { ...node.attrs, src: channelMediaUrl(committedAttachmentsByPlaceRef.current.get(place)) ?? `attachment:${place}` } });
      return true;
    });
    if (updates.length === 0) return;
    const tr = view.state.tr;
    for (const u of updates) tr.setNodeMarkup(u.pos, undefined, u.attrs);
    view.dispatch(sealKernelTransaction(tr.setMeta("liveBlockSync", true).setMeta("liveBlockAttachmentRewrite", true)));
  };

  const releaseBoundOwnership = (releasePendingInsert = false) => {
    if (propsRef.current.mode === "insert" && session.boundBlockId) {
      const released = session.boundBlockId;
      session.boundBlockId = null; setBoundBlockIdState(null);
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

  const settlePersistentIdle = (blurView = false) => { clearTimers(); emitDraft(false, true); if (blurView && !view.isDestroyed && view.hasFocus()) view.dom.blur(); session.detachCrdtIfIdle(); };
  const dismissAndClose = () => {
    if (isPersistentEdit()) { settlePersistentIdle(true); return; }
    session.dismissed = true; writeLoop.stop(); clearTimers(); emitDraft(false, true); releaseBoundOwnership(true); propsRef.current.onCancel();
  };

  const recordCommittedAttachments = (boundAttachments: readonly ChannelAttachment[], placeById: ReadonlyMap<string, number> | null, clearEditorBuffer: boolean, rewriteInDoc = true) => {
    const committedIds = new Set(boundAttachments.map((i) => i.id));
    for (const id of committedIds) committedAttachmentIds.add(id);
    if (placeById && boundAttachments.length > 0) {
      for (const item of boundAttachments) { const place = placeById.get(item.id); if (place !== undefined) committedAttachmentsByPlaceRef.current.set(place, item); }
      if (rewriteInDoc) { rewriteInlineAttachmentRefsInDoc(placeById); landBaseline(normalizeAttachmentRefs(session.baselineMarkdown, boundAttachments)); }
    }
    if (clearEditorBuffer && boundAttachments.length > 0) {
      const next = attachedFilesRef.current.filter((i) => !committedIds.has(i.id));
      attachedFilesRef.current = next; setAttachedFiles(next);
    }
  };

  const canonicalizeReferenceBindingsInDoc = (): string => {
    const currentMd = currentMarkdown();
    const planned = planReferenceBindingRewrites(currentMd, picksRef.current);
    if (planned.rewritesDescending.length === 0) return currentMd;
    const tr = view.state.tr;
    for (const rw of planned.rewritesDescending) tr.insertText(rw.reference, proseMirrorPosOfMarkdownOffset(view.state.doc, rw.start, currentMd), proseMirrorPosOfMarkdownOffset(view.state.doc, rw.end, currentMd));
    view.dispatch(sealKernelTransaction(tr.setMeta("liveBlockSync", true)));
    updatePicks(planned.nextDraft);
    return currentMarkdown();
  };

  const rollbackFailedCommit = (
    error: unknown, prevBaseline: string, prevDirty: boolean,
    restoreAttachments?: readonly ChannelAttachment[], restorePicks?: ComposerInvocationDraft, prevLocalLandedAt?: string,
  ) => {
    const failPlan = sessionPlanCommitFailure(propsRef.current.mode, session.boundBlockId !== null, false, false, false);
    if (failPlan.clear_committed_once) committedOnce = false;
    failedDoc = view.state.doc; writeLoop.clearQueued();
    pendingConfirmation = null; landedAt = prevLocalLandedAt;
    landBaseline(prevBaseline); session.hasUserDocChange = prevDirty || true; session.dismissed = false;
    if (restoreAttachments && restoreAttachments.length > 0) setAttachedFiles([...restoreAttachments]);
    if (restorePicks) updatePicks(restorePicks);
    const described = describeError(error, failPlan.failure_action as "Couldn't save the new block" | "That didn't work");
    setCommitError(described ? {
      text: described.message, retryable: described.retryable, requiresSignIn: Boolean(described.requiresSignIn),
      ...(described.reference ? { reference: described.reference } : {}), ...(described.report ? { report: described.report } : {}),
      canRetryCommit: true, failedAccountId: authUserRef.current?.id ?? null, failedAccessToken: authAccessTokenRef.current ?? null,
    } : null);
    if (!view.isDestroyed) { if (canPublishDraft()) propsRef.current.onBodyChange?.(currentMarkdown(), attachedFilesRef.current); emitDraft(true, true); view.focus(); }
  };

  const rememberConfirmation = (binding: DocumentEditorBinding | null, closeAfter: boolean) => {
    pendingConfirmation = { binding, doc: view.state.doc, body: currentMarkdown(), at: new Date().toISOString(), landed: landedMarkdown(), closeAfter };
    setCommitError(null);
    syncLandedDraft();
  };
  const cancelConfirmation = () => {
    if (!pendingConfirmation) return;
    if (!pendingConfirmation.binding) writeLoop.clearQueued();
    pendingConfirmation = null;
    syncLandedDraft();
  };
  const onLocalChange = (doc: DocNode, body: string) => {
    if (!pendingConfirmation) return;
    // Prose is never held for confirmation: keep an unsent confirmation alive
    // while the confirmed command set is unchanged, and cancel immediately if
    // any command is added, edited, deleted, or becomes incomplete.
    if (!diffBlockCommands(pendingConfirmation.body, body).hasDraftCommandChanges) {
      pendingConfirmation = { ...pendingConfirmation, doc, body };
    } else cancelConfirmation();
  };
  const resumeConfirmation = (beforeSync: DocNode): boolean => {
    const pending = pendingConfirmation;
    if (!pending || pending.binding === null) return false;
    if (
      pending.binding === session.crdtSession
      && isCrdtActive()
      && !session.dismissed
      && !view.isDestroyed
      && view.editable
      && view.hasFocus()
      && isImeBusy()
    ) {
      return false;
    }
    cancelConfirmation();
    const currentMd = view.isDestroyed ? "" : currentMarkdown();
    const docValid = !view.isDestroyed && (
      pending.doc.eq(view.state.doc)
      || !diffBlockCommands(pending.body, currentMd).hasDraftCommandChanges
    );
    const landedValid = pending.landed === landedMarkdown()
      || (!view.isDestroyed && diffBlockCommands(landedMarkdown(), currentMd).hasDraftCommandChanges);
    if (!sessionCanResumeConfirmation(
      true, pending.binding === session.crdtSession, isCrdtActive(), session.dismissed, view.isDestroyed,
      !view.isDestroyed && view.editable, !view.isDestroyed && view.hasFocus(), isImeBusy(),
      pending.doc === beforeSync || docValid, docValid, landedValid,
    )) return false;
    return commitIfDirty("shortcut", pending.closeAfter);
  };

  const executeCommitRequest = (request: LiveBlockCommitRequest): boolean | Promise<void> => {
    const { reason } = request;
    let resumedConfirmedShortcut = false;
    if (pendingConfirmation?.binding === null) {
      const pending = pendingConfirmation;
      cancelConfirmation();
      const currentMd = view.isDestroyed ? "" : currentMarkdown();
      const commandsUnchanged = !diffBlockCommands(pending.body, currentMd).hasDraftCommandChanges;
      if (view.isDestroyed || !view.editable || !view.hasFocus() || isImeBusy()
        || (!pending.doc.eq(view.state.doc) && !commandsUnchanged)
        || (pending.landed !== landedMarkdown() && !diffBlockCommands(landedMarkdown(), currentMd).hasDraftCommandChanges)) return false;
      resumedConfirmedShortcut = true;
    }
    if (pendingConfirmation !== null && (reason === "pause" || reason === "keepup")) return false;
    const pre = sessionPlanCommitPrecheck(session.dismissed, uploadingCountRef.current, view.isDestroyed, openingCommitNeedsRetry, reason, request.closeAfter, isPersistentEdit());
    if (!pre.allowed) return false;
    const closeAfter = pre.close_after;
    const shouldSettlePersistentAfter = pre.settle_persistent_after;
    const isBoundInsert = propsRef.current.mode === "insert" && session.boundBlockId !== null;
    failedDoc = undefined;
    const rawMd = currentMarkdown();
    const allAttachments = attachedFilesRef.current;
    const attachments = isBoundInsert ? allAttachments.filter((i) => !committedAttachmentIds.has(i.id)) : allAttachments;
    const remainingExistingAttachments = (propsRef.current.existingAttachments ?? []).length;
    const unplacedExisting = countUnplacedAttachments(session.baselineMarkdown, propsRef.current.existingAttachments ?? []);
    const canDeleteEmpty = Boolean((propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock) || (isBoundInsert && propsRef.current.onDeleteBoundBlock));
    const live = liveChannelRef.current;
    const decision = planLiveBlockCommit({
      mode: propsRef.current.mode, isBoundInsert, committedOnce, reason, closeAfter, rawMd,
      baselineMarkdown: session.baselineMarkdown, landedMarkdown: effectiveLandedMarkdown(), hasUserDocChange: session.hasUserDocChange,
      initialDirty: Boolean(propsRef.current.initialDirty), allowUnchangedShortcutCommit: propsRef.current.allowUnchangedShortcutCommit,
      totalAttachmentCount: allAttachments.length + unplacedExisting,
      pendingAttachmentCount: restoredUploads && !session.hasUserDocChange ? 0 : attachments.length,
      isZeroAgentChannel: live ? channelPresenceInstances(live.presence).length === 0 : Boolean(propsRef.current.startsConversation),
      canDeleteEmpty, startsConversation: Boolean(propsRef.current.startsConversation),
    });
    if (decision.kind === "reject_incomplete") { setCommitError(plainLiveBlockCommitError(decision.errorMessage)); return false; }
    if (decision.kind === "noop" || decision.kind === "hold") { if (decision.shouldDismiss) dismissAndClose(); return false; }
    if (decision.kind === "delete_empty") {
      const flushReason = reason === "keepup" ? "pause" : reason;
      if (remainingExistingAttachments === 0 && isCrdtActive() && propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock) {
        const df = session.crdtSession!.flushDelete(flushReason);
        if (df) {
          session.flushedBeforeDestroy = true; session.skipParkOnUnmount = true; session.dismissed = true;
          writeLoop.stop(); clearTimers(); emitDraft(false, true); releaseBoundOwnership();
          void propsRef.current.onDeleteEmptyBlock({ crdtFlushed: true, settled: df.settled, commandId: df.commandId, ...(df.expectedEntityVersion !== undefined ? { expectedEntityVersion: df.expectedEntityVersion } : {}) });
          return true;
        }
      }
      const activeBoundId = isBoundInsert ? session.boundBlockId : null;
      session.skipParkOnUnmount = true; session.dismissed = true; writeLoop.stop(); clearTimers(); emitDraft(false, true); releaseBoundOwnership();
      if (activeBoundId && propsRef.current.onDeleteBoundBlock) { void propsRef.current.onDeleteBoundBlock(activeBoundId); return true; }
      if (propsRef.current.onDeleteEmptyBlock) { void propsRef.current.onDeleteEmptyBlock({ crdtFlushed: false }); return true; }
      propsRef.current.onCancel(); return true;
    }

    const { body: md, holdsCommands, shouldCloseAfter, landsInPlace, suppressAutoSummon, hasPendingShortcutCommands } = decision;
    if (reason === "shortcut" && propsRef.current.completion?.enabled) completionRef.current.dismissCompletion();
    const prevLocalLandedAt = landedAt;
    const commandTime = (body: string) => sessionShouldRecordCommandLanding(
      holdsCommands, suppressAutoSummon, decision.hasIncompleteCommands, hasPendingShortcutCommands, body,
    ) ? new Date().toISOString() : undefined;
    const hasReferenceBindings = Boolean(picksRef.current?.bindings.length);
    const addressed = attachments.every((file) => { const ref = documentFileReference(file); return ref && rawMd.includes(ref); });
    const transport = sessionPlanCommitTransportRoute(
      Boolean(propsRef.current.crdtSession?.appendAtTail), isBoundInsert, propsRef.current.mode, addressed,
      Boolean(session.crdtSession), Boolean(session.crdtSession?.append), session.crdtAttached, session.crdtFallback,
      Boolean(session.crdtSession?.fallback), Boolean(propsRef.current.crdtSession?.onAttachAttachments),
      isCrdtActive(), Boolean(hasPendingShortcutCommands), resumedConfirmedShortcut || request.shortcutBody === rawMd.trim(),
    );
    if (transport.route === "wait_crdt") {
      if (transport.should_queue_pending_confirm && session.crdtSession) rememberConfirmation(session.crdtSession, request.closeAfter);
      return false;
    }
    if (transport.append_through_document && hasReferenceBindings) canonicalizeReferenceBindingsInDoc();

    if (transport.route === "crdt_flush") {
      if (!session.hasUserDocChange && !hasPendingShortcutCommands && attachments.length === 0) {
        if (shouldCloseAfter || shouldSettlePersistentAfter) dismissAndClose();
        return false;
      }
      const flushReason = reason === "keepup" ? "pause" : reason;
      let flushMd = md;
      if (hasReferenceBindings) {
        const canonical = canonicalizeReferenceBindingsInDoc();
        const refreshed = resolveBlockFlushPlan(reason, effectiveLandedMarkdown(), canonical);
        flushMd = refreshed.action === "commit" ? refreshed.body : canonical;
      }
      const flushId = crypto.randomUUID();
      const finalizeCrdtFlush = (committedBody: string, meta: LiveBlockCommitMeta) => {
        session.inlineFlushId = flushId;
        if (isBoundInsert) { if (shouldCloseAfter) { session.flushedBeforeDestroy = true; dismissAndClose(); } return; }
        if (shouldCloseAfter) { session.flushedBeforeDestroy = true; session.dismissed = true; writeLoop.stop(); clearTimers(); emitDraft(false, true); return propsRef.current.onCommit(committedBody, { ...meta, flushId }); }
        if (shouldSettlePersistentAfter) {
          clearTimers(); emitDraft(false, true);
          const result = propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
          void Promise.resolve(result).finally(() => { if (!view.isDestroyed && !view.hasFocus() && !session.hasUserDocChange) session.detachCrdtIfIdle(); });
          return result;
        }
        void propsRef.current.onCommit(committedBody, { ...meta, flushId, keepOpen: true });
        return undefined;
      };
      if (attachments.length === 0) {
        const flushEntry = { body: flushMd, at: reason === "shortcut" ? commandTime(flushMd) : undefined };
        inFlightFlushes.set(flushId, flushEntry);
        if (flushEntry.at) syncLandedDraft();
        if (!session.crdtSession!.flush({ reason: flushReason, commandId: flushId })) {
          inFlightFlushes.delete(flushId);
          syncLandedDraft();
          if (!hasPendingShortcutCommands) return false;
          setCommitError(plainLiveBlockCommitError("The live editing connection dropped before saving. Try again."));
          return true;
        }
        session.hasUserDocChange = holdsCommands; setCommitError(null);
        const { body, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
        void finalizeCrdtFlush(body, meta); return true;
      }
      const prevBaseline = session.baselineMarkdown; const prevDirty = session.hasUserDocChange; const prevPicks = picksRef.current;
      const attachmentPlaceMap = buildAttachmentPlaceMap(attachments).placeById;
      const { body: builtBody, meta } = buildCommitPayload(flushMd, reason, attachments, landsInPlace);
      const wireBody = normalizeAttachmentRefs(builtBody, attachments);
      landedAt = commandTime(flushMd) ?? landedAt; landBaseline(flushMd); session.hasUserDocChange = holdsCommands; setCommitError(null);
      return (async () => {
        try {
          if (!addressed) await propsRef.current.crdtSession!.onAttachAttachments!(attachments);
          recordCommittedAttachments(attachments, attachmentPlaceMap, liveMediaShouldClearEditorBuffer(shouldCloseAfter, true));
          if (!session.dismissed && isCrdtActive() && session.crdtSession!.flush({ reason: flushReason, commandId: flushId })) { await finalizeCrdtFlush(wireBody, meta); return; }
          if (!view.isDestroyed) throw new UserFacingProblem("The live editing connection dropped before saving. Try again.", true);
        } catch (error: unknown) { rollbackFailedCommit(error, prevBaseline, prevDirty, undefined, prevPicks, prevLocalLandedAt); }
      })();
    }

    const prevBaseline = session.baselineMarkdown; const prevDirty = session.hasUserDocChange; const prevPicks = picksRef.current;
    const httpBaseBody = session.lastConfirmedServerBody;
    const consumedStagedLead = propsRef.current.mode === "insert" && !isBoundInsert && propsRef.current.stagedLeadMarkdown ? materializeStagedLeadInView(view) : null;
    const effectiveMd = consumedStagedLead ? `${consumedStagedLead}${md}` : md;
    if (propsRef.current.mode === "edit") session.hasReceivedPostCommitSync = false;
    if (propsRef.current.mode === "insert" && !isBoundInsert) { emitDraft(false, true); committedOnce = true; }
    landedAt = commandTime(effectiveMd) ?? landedAt; landBaseline(effectiveMd); session.hasUserDocChange = holdsCommands; setCommitError(null);
    if (shouldCloseAfter) { session.dismissed = true; clearTimers(); emitDraft(false, true); }
    const rawBuilt = buildCommitPayload(md, reason, attachments, landsInPlace, !holdsCommands ? rawMd : undefined);
    const builtBody = consumedStagedLead ? `${consumedStagedLead}${rawBuilt.body}` : rawBuilt.body;
    const attachmentPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert) && attachments.length > 0 ? buildAttachmentPlaceMap(attachments).placeById : null;
    const wireBody = isBoundInsert || propsRef.current.mode === "edit" ? normalizeAttachmentRefs(builtBody, attachments) : builtBody;
    const effectiveMeta: LiveBlockCommitMeta = {
      ...rawBuilt.meta, ...(shouldSettlePersistentAfter ? { keepOpen: true } : {}),
      ...(suppressAutoSummon && !isBoundInsert && propsRef.current.mode === "insert" ? { launch: false } : {}),
    };
    const commitMeta: LiveBlockCommitMeta = propsRef.current.mode === "edit" || isBoundInsert ? { ...effectiveMeta, baseBody: httpBaseBody } : effectiveMeta;
    const committedIds = new Set(attachments.map((i) => i.id));
    if (attachments.length > 0 && liveMediaShouldClearEditorBuffer(shouldCloseAfter, false)) setAttachedFiles((prev) => prev.filter((i) => !committedIds.has(i.id)));
    const activeBoundId = isBoundInsert ? session.boundBlockId : null;
    const appendThroughDocument = transport.append_through_document;
    const runAppend = appendThroughDocument ? propsRef.current.crdtSession?.runAppend : undefined;
    const onAppended = appendThroughDocument && !runAppend ? propsRef.current.crdtSession?.captureAppend?.() : undefined;
    const appendViaSession = (clientMessageId?: string) =>
      session.crdtSession!.append!(commitMeta.launch !== false, reason === "keepup" ? "pause" : reason, clientMessageId).then((u) => u.blockId);
    const commitPromise = appendThroughDocument
      ? (runAppend
          ? runAppend(commitMeta.reason === "pause" || commitMeta.reason === "keepup" || commitMeta.keepOpen === true, appendViaSession)
          : appendViaSession())
      : activeBoundId && propsRef.current.onEditBoundBlock
      ? Promise.resolve(propsRef.current.onEditBoundBlock(activeBoundId, wireBody, commitMeta)).then((res) => res ?? activeBoundId)
      : Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta));
    if (shouldCloseAfter && activeBoundId) { releaseBoundOwnership(); propsRef.current.onCancel(); }
    return (async () => {
      let appendedId: string | undefined;
      try {
        const receipt = await commitPromise;
        if (appendThroughDocument && typeof receipt === "string") { appendedId = receipt; openingCommitNeedsRetry = false; }
        const opening = receipt && typeof receipt === "object" ? receipt : null;
        const recPlan = sessionPlanCommitReceipt(
          propsRef.current.mode, isBoundInsert, Boolean(opening), opening?.blockId ?? (typeof receipt === "string" ? receipt : ""),
          opening?.body ?? "", builtBody, Boolean(propsRef.current.startsConversation),
          writeLoop.hasQueuedClose(), view.isDestroyed ? "" : currentMarkdown(), view.isDestroyed,
        );
        if (recPlan.is_opening_replay && opening) { landBaseline(opening.body); openingCommitNeedsRetry = false; }
        if (recPlan.has_committed_id) latestResolvedBlockId = recPlan.committed_id;
        if (appendThroughDocument && view.isDestroyed) return;
        session.preHttpCommitServerBody = httpBaseBody;
        session.lastConfirmedServerBody = normalizeAttachmentRefs(
          recPlan.is_opening_replay && opening ? opening.body : wireBody,
          recPlan.is_opening_replay && opening?.attachments ? opening.attachments : attachments,
        );
        const committedLocalAttachments = opening?.attachments ?? attachments;
        const resolvedPlaceMap = (propsRef.current.mode === "edit" || isBoundInsert)
          ? attachmentPlaceMap : (committedLocalAttachments.length > 0 ? buildAttachmentPlaceMap(committedLocalAttachments).placeById : null);
        recordCommittedAttachments(committedLocalAttachments, resolvedPlaceMap, propsRef.current.mode === "edit" && liveMediaShouldClearEditorBuffer(shouldCloseAfter, true), propsRef.current.mode === "edit" || isBoundInsert);
        if (propsRef.current.mode === "edit" || isBoundInsert) { session.hasLocalHttpCommit = true; session.hasReceivedPostCommitSync = false; }
        if (activeBoundId) return;
        const resolvedAction = liveInsertCommitResolvedAction({
          isInsert: propsRef.current.mode === "insert", closeAfter: shouldCloseAfter, dismissed: session.dismissed,
          queuedCloseAfter: recPlan.queued_close_clean, hasBlockId: recPlan.has_block_id, hasBindHandler: Boolean(propsRef.current.onEditBoundBlock),
        });
        if (resolvedAction === "bind_in_place" && recPlan.has_block_id) {
          session.hasLocalHttpCommit = true; session.hasReceivedPostCommitSync = false;
          session.boundBlockId = recPlan.committed_id; setBoundBlockIdState(recPlan.committed_id); syncLandedDraft();
          if (!view.isDestroyed) { view.dom.setAttribute("data-live-block-editor", "edit"); view.dom.setAttribute("data-live-block-id", recPlan.committed_id); }
          propsRef.current.onBindBlock?.(recPlan.committed_id); emitDraft(true, true);
        } else if (resolvedAction === "dismiss") { dismissAndClose(); }
      } catch (error: unknown) {
        if (sessionPlanCommitFailure(propsRef.current.mode, session.boundBlockId !== null, appendThroughDocument, Boolean(propsRef.current.startsConversation), shouldCloseAfter).mark_opening_retry) openingCommitNeedsRetry = true;
        rollbackFailedCommit(error, prevBaseline, prevDirty, attachments, prevPicks, prevLocalLandedAt);
      } finally { if (appendedId) onAppended?.(appendedId); }
    })();
  };

  const retryCommit = () => {
    if (session.dismissed || view.isDestroyed) return;
    setCommitError(null); void executeCommitRequest({ reason: "shortcut", closeAfter: false });
    if (!view.isDestroyed) view.focus();
  };
  retryCommitRef.current = retryCommit;

  const flushUnmountSnapshot = (targetBlockId: string, snapshot: UnmountFlushSnapshot) => {
    const remainingAttachments = snapshot.attachments.filter((i) => !committedAttachmentIds.has(i.id));
    if (!sessionCanFlushUnmountSnapshot(snapshot.markdown, session.baselineMarkdown, remainingAttachments.length, snapshot.clearsCaption)) return;
    const landed = landedMarkdown();
    if (liveBlockPauseLanding("edit", landed, snapshot.markdown) === null) return;
    const plan = resolveBlockFlushPlan("blur", landed, snapshot.markdown);
    if (plan.action !== "commit" || (plan.holdsCommands && remainingAttachments.length === 0 && plan.body.trim() === session.baselineMarkdown.trim())) return;
    const sent = plan.body.trim() ? composerSendDraft(snapshot.picks, plan.body.trim()) : { body: "" };
    const wireBody = normalizeAttachmentRefs(sent.body, remainingAttachments);
    if (!wireBody.trim() && remainingAttachments.length === 0 && !snapshot.clearsCaption) return;
    const commitMeta: LiveBlockCommitMeta = { reason: "blur", baseBody: session.lastConfirmedServerBody, ...(snapshot.clearsCaption ? { rawText: snapshot.markdown } : {}), ...(remainingAttachments.length > 0 ? { attachments: remainingAttachments } : {}) };
    if (propsRef.current.mode === "insert" && propsRef.current.onEditBoundBlock) void Promise.resolve(propsRef.current.onEditBoundBlock(targetBlockId, wireBody, commitMeta)).catch(() => {});
    else if (propsRef.current.mode === "edit") void Promise.resolve(propsRef.current.onCommit(wireBody, commitMeta)).catch(() => {});
  };

  const reconcilePostCommit = () => {
    const docDiverged = !view.isDestroyed && currentMarkdown().trim() !== session.baselineMarkdown.trim();
    const hasUnsentAttachments = session.boundBlockId !== null ? attachedFilesRef.current.some((i) => !committedAttachmentIds.has(i.id)) : attachedFilesRef.current.length > 0;
    const targetBlockId = session.boundBlockId ?? latestResolvedBlockId;
    const action = liveInsertPostCommitAction({
      dismissed: session.dismissed, hasQueuedCommit: writeLoop.hasQueued(), hasUnmountSnapshot: unmountFlushSnapshot !== null,
      docDiverged, hasUnsentAttachments, hasBoundOrEditTarget: Boolean(targetBlockId && (propsRef.current.mode === "edit" || propsRef.current.onEditBoundBlock)),
    });
    if (action === "schedule_auto_commit") { if (docDiverged) session.hasUserDocChange = true; if (!openingCommitNeedsRetry) scheduleAutoCommit(); }
    else if (action === "flush_unmount_snapshot" && unmountFlushSnapshot && targetBlockId) { const snap = unmountFlushSnapshot; unmountFlushSnapshot = null; flushUnmountSnapshot(targetBlockId, snap); }
    if (!session.dismissed && session.pendingCrdtAttach && !session.crdtAttached && !session.crdtFallback && session.crdtSession?.synced) scheduleCrdtAttach();
    if (isPersistentEdit() && !view.isDestroyed && !view.hasFocus() && !session.hasUserDocChange && !writeLoop.isInFlight()) session.detachCrdtIfIdle();
  };

  const writeLoop = createLiveBlockWriteLoop({
    execute: executeCommitRequest,
    onQueuedShortcut: () => {
      if (propsRef.current.completion?.enabled) completionRef.current.dismissCompletion();
      const plan = resolveBlockFlushPlan("shortcut", landedMarkdown(), currentMarkdown());
      if (plan.action === "commit" && plan.diff.hasDraftCommandChanges) rememberConfirmation(null, writeLoop.hasQueuedClose());
    },
    onIdle: reconcilePostCommit, onSettled: reconcilePostCommit,
  });

  const commitIfDirty = (reason: LiveBlockCommitMeta["reason"], closeAfter: boolean): boolean => {
    if (session.dismissed || uploadingCountRef.current > 0) return false;
    if (isImeBusy()) {
      const defer = sessionPlanDeferCommitIme(reason, closeAfter, Boolean(deferredCommitAfterIme?.closeAfter));
      if (defer.should_defer) deferredCommitAfterIme = { reason, closeAfter: defer.next_close_after };
      return false;
    }
    return writeLoop.submit({ reason, closeAfter, ...(reason === "shortcut" ? { shortcutBody: currentMarkdown().trim() } : {}) });
  };

  const canAutoCommitNow = (): boolean => {
    if (pendingConfirmation !== null) return false;
    if (!sessionCanAutoCommitPrecheck(session.dismissed, view.isDestroyed, openingCommitNeedsRetry, failedDoc === view.state.doc, writeLoop.isInFlight(), isImeBusy(), uploadingCountRef.current, isAttachmentPickerActive(), isCrdtActive(), Boolean(session.crdtSession?.hasPendingFlush))) return false;
    const raw = currentMarkdown();
    const trig = sessionPlanAutoCommitTriggerCheck(raw, hasTrailingIncompleteTrigger(raw), isAnyCompletionOpen());
    if (trig.needs_at_check) {
      if (trig.at_index < 0 || trig.has_ws_after_at) return false;
      const addressed = parseBoundCollaboratorDeclarations(trig.tail).some((m) => m.start === trig.at_index && trig.tail.slice(m.headEnd) !== ":");
      if (!addressed) {
        const summon = writtenBlockCommands(trig.tail).find((c) => c.start === trig.at_index && c.kind === "summon");
        if (!summon || summon.end === trig.tail.length || trig.tail[summon.end] === ":" || !writtenBlockCommands(landedMarkdown()).some((c) => c.key === summon.key)) return false;
      }
    }
    if (shouldBufferLiveBlockAutoCommit("edit", landedMarkdown(), raw)) return false;
    const { mode, underBlockId, afterBlockId } = propsRef.current;
    return !(mode === "insert" && !session.boundBlockId && !underBlockId && !afterBlockId) || liveBlockPauseLanding("insert", "", raw) === raw;
  };

  const scheduleAutoCommit = () => {
    if (session.dismissed || openingCommitNeedsRetry) return;
    const unsentCount = session.boundBlockId !== null ? attachedFilesRef.current.filter((i) => !committedAttachmentIds.has(i.id)).length : attachedFilesRef.current.length;
    if (!session.hasUserDocChange && unsentCount === 0) return;
    writeLoop.scheduleAutoCommit(() => { if (canAutoCommitNow()) commitIfDirty("pause", propsRef.current.mode === "insert" && !propsRef.current.onEditBoundBlock); });
  };
  resumeAutoCommitRef.current = () => scheduleAutoCommit();

  const cancelAndRevertIfBuffered = () => {
    const effectiveBaseline = (propsRef.current.mode === "edit" || session.boundBlockId !== null) ? session.baselineMarkdown : "";
    if (session.hasUserDocChange && !view.isDestroyed && shouldBufferCollaborationDeclarationEdit(effectiveBaseline, currentMarkdown())) {
      replaceDocWithMarkdown(view, effectiveBaseline, false); session.hasUserDocChange = false; setDraftText(effectiveBaseline);
    }
    setCommitError(null); dismissAndClose();
  };

  const dropPendingCommands = (): boolean => {
    if (view.isDestroyed) return false;
    const current = currentMarkdown();
    const landing = landedCommandProjection(landedMarkdown(), current);
    if (landing === null) return false;
    if (landing !== current) { replaceDocWithMarkdown(view, landing, false); setDraftText(landing); }
    setCommitError(null); return true;
  };

  const escapeEditing = () => {
    const action = sessionPlanEscapeEditing(dropPendingCommands(), session.hasUserDocChange, view.isDestroyed ? "" : currentMarkdown(), session.baselineMarkdown, Boolean(propsRef.current.persistent));
    if (action === "cancel_revert") { cancelAndRevertIfBuffered(); return; }
    if (action === "commit_and_blur" || action === "commit_only") { commitIfDirty("shortcut", true); if (action === "commit_and_blur" && !view.isDestroyed) view.dom.blur(); return; }
    dismissAndClose();
  };

  const session = {
    attachView(editor: EditorView, schedule: () => void, updateMenu: (active: EditorView) => void) { view = editor; scheduleCrdtAttach = schedule; updateMentionMenu = updateMenu; },
    resumeConfirmation, cancelConfirmation, onLocalChange, get awaitingConfirmationSync() { return pendingConfirmation !== null; },
    get hasInFlightFlush() { return inFlightFlushes.size > 0; },
    hasInFlightFlushOp(opId: string) { return inFlightFlushes.has(opId); },
    settleFlush,
    deferComposingDraft, reportConfirmedDraft, scheduleAutoCommit, isImeBusy, writeLoop, commitIfDirty, currentMarkdown, insertStagedAppendAtEnd,
    clearTimers, emitDraft, isPersistentEdit, settlePersistentIdle, releaseBoundOwnership, commandMarkdown, dropPendingCommands, history, cancelAndRevertIfBuffered, escapeEditing,
    landBaseline, initialOpenBody, canPublishDraft, initialDoc, imeGuard, ensureStagedAppendAnchor, attachActiveWindowListeners, ensureKeepaliveTimer, host, isInsideEditorSurface, scheduleBlurCommit,
    dismissed: false, hasUserDocChange: Boolean(propsRef.current.initialDirty),
    hasLocalSessionEdits: Boolean(propsRef.current.initialDirty),
    pendingCrdtFallbackDetach: null as { readonly retryEnsure: boolean; readonly scheduleCommit: boolean } | null,
    completePendingCrdtFallbackDetach: null as (() => void) | null,
    boundBlockId: propsRef.current.mode === "edit" ? (propsRef.current.blockId ?? null) : null as string | null,
    skipParkOnUnmount: false, crdtAttached: false, inlineFlushId: undefined as string | undefined, crdtSession: null as DocumentEditorBinding | null,
    crdtFallback: false, baselineMarkdown: initialBaseline, hasLocalHttpCommit: false,
    preHttpCommitServerBody: initialBaseline, pendingCrdtAttach: false, lastConfirmedServerBody: initialBaseline,
    crdtSyncWaitTimer: null as number | null, lastUserInputAt: 0, hasReceivedPostCommitSync: false, crdtAttachTimer: null as number | null,
    crdtUnsubscribe: null as (() => void) | null, pointerDownActive: false,
    pendingUnfocusedCellClick: null as { readonly left: number; readonly top: number; readonly cell: HTMLElement } | null,
    hadFocusSinceMount: !isPersistentEdit() || propsRef.current.autoFocus !== false, ensureCrdtSession: (() => {}) as () => void,
    reportedEditingCursor: false, pointerDownOutside: false, restoreFocusOnWindowReturn: false, pendingBlurCommit: false,
    tcbDomEnvelope: null as DomEnvelopeController | null, detachCrdtIfIdle: (() => {}) as () => void, flushedBeforeDestroy: false, blurCommitTimer: null as number | null,
  };

  setBoundBlockIdState(session.boundBlockId);
  const initialPicks = updateComposerInvocationDraft(propsRef.current.initialInvocationDraft, initialOpenBody);
  const prevPicks = picksRef.current; picksRef.current = initialPicks;
  if (prevPicks !== initialPicks && !(prevPicks?.body === initialPicks?.body && prevPicks?.bindings.length === initialPicks?.bindings.length && initialPicks?.bindings.length === 0)) setPicks(initialPicks);
  setDraftText(initialOpenBody); syncLandedDraft(); setIsEmptyDoc(!initialOpenBody.trim()); setCommitError(null);
  if (!isPersistentEdit() || propsRef.current.autoFocus !== false) attachActiveWindowListeners();

  const { unsubscribeAttachmentPicker, activePendingUploads, activeCommittedAttachmentsByPlace, uploadHandle, liveUploadHandle, unregisterLiveView, readViewResources } = mountLiveBlockView(bindings, session);

  const destroy = () => {
    if (propsRef.current.focusComposerRef) propsRef.current.focusComposerRef.current = null;
    const { focusRaf, crdtPoolRef, crdtChannelId, crdtBlockId, crdtToken } = readViewResources();
    if (materializeLeadRef) materializeLeadRef.current = null;
    if (seedEarlyInputRef) seedEarlyInputRef.current = null;
    if (propsRef.current.onCaptureTableScrollOffsets && docHasTable(view.state.doc)) propsRef.current.onCaptureTableScrollOffsets(captureTableScrollOffsets(view.dom));
    detachActiveWindowListeners(); unsubscribeAttachmentPicker();
    if (focusRaf) window.cancelAnimationFrame(focusRaf);

    const isBoundOrEditNow = propsRef.current.mode === "edit" || session.boundBlockId !== null;
    const unsentOnUnmount = isBoundOrEditNow ? attachedFilesRef.current.filter((i) => !committedAttachmentIds.has(i.id)) : attachedFilesRef.current;
    const unplacedExisting = countUnplacedAttachments(session.baselineMarkdown, propsRef.current.existingAttachments ?? []);
    const canDeleteEmpty = Boolean((propsRef.current.mode === "edit" && propsRef.current.onDeleteEmptyBlock) || (session.boundBlockId !== null && propsRef.current.onDeleteBoundBlock));
    const analyzeDirty = (mdValue: string) => sessionPlanUnmountDirty(
      session.hasUserDocChange, session.baselineMarkdown, mdValue, view.isDestroyed, session.hadFocusSinceMount,
      view.isDestroyed ? 0 : view.state.doc.childCount, !view.isDestroyed && Boolean(view.state.doc.firstChild?.isTextblock),
      !view.isDestroyed && view.state.doc.firstChild ? view.state.doc.firstChild.content.size : 0,
      view.isDestroyed ? 0 : view.state.doc.textContent.length, view.isDestroyed ? 0 : (view.dom.textContent ?? "").length,
      attachedFilesRef.current.length, unsentOnUnmount.length, unplacedExisting,
      session.pendingBlurCommit, deferredCommitAfterIme !== null, !view.isDestroyed && view.hasFocus(),
      imeGuard.isComposing(), !view.isDestroyed && view.composing, propsRef.current.mode, session.boundBlockId !== null, canDeleteEmpty,
    );
    const preDirty = analyzeDirty("");
    if (preDirty.should_flush_dom_observer) { session.tcbDomEnvelope?.verifyDomBatchOrRecover(readEditableDomText(view.dom)); flushViewDomObserver(view); }
    const currentMdOnUnmount = view.isDestroyed || preDirty.untouched_clean ? session.baselineMarkdown : currentMarkdown();
    const dirty = analyzeDirty(currentMdOnUnmount);
    const unmountAction = liveInsertUnmountFlushAction({
      dismissed: session.dismissed, activeImeComposing: dirty.active_ime_composing, uploading: uploadingCountRef.current > 0,
      hasDirtyContent: dirty.has_dirty_on_unmount, isBoundOrEdit: dirty.is_bound_or_edit,
      committing: writeLoop.isInFlight(), shouldCommitOnUnmount: propsRef.current.shouldCommitOnUnmount?.() ?? true,
    });
    if (unmountAction === "commit_now") {
      session.pendingBlurCommit = false; imeGuard.destroy();
      session.crdtSession?.bindComposingGate(null); session.crdtSession?.bindInboundDeferGate(null);
      if (commitIfDirty("blur", propsRef.current.mode === "insert" && session.boundBlockId === null) && isCrdtActive()) session.flushedBeforeDestroy = true;
    } else if (unmountAction === "capture_for_inflight") {
      session.pendingBlurCommit = false;
      unmountFlushSnapshot = { markdown: currentMdOnUnmount, clearsCaption: dirty.clears_caption, attachments: unsentOnUnmount, picks: picksRef.current };
    } else {
      if (!session.dismissed && dirty.has_dirty_on_unmount && canPublishDraft()) propsRef.current.onBodyChange?.(withoutPendingPictures(currentMdOnUnmount, activePendingUploads), unsentOnUnmount);
      if (!dirty.active_ime_composing) { session.crdtSession?.bindComposingGate(null); session.crdtSession?.bindInboundDeferGate(null); }
    }
    deferredCommitAfterIme = null;
    if (!session.dismissed) { session.dismissed = true; if (emittedActiveDraft) emitDraft(false, true); }
    writeLoop.stop(); clearTimers();
    session.tcbDomEnvelope?.destroy(); session.tcbDomEnvelope = null; imeGuard.destroy();
    if (imeGuardRef.current === imeGuard) imeGuardRef.current = null;
    session.crdtUnsubscribe?.(); session.crdtUnsubscribe = null; releaseBoundOwnership(true);
    if (session.reportedEditingCursor && propsRef.current.mode === "edit" && propsRef.current.blockId && !propsRef.current.suppressChannelPresence) {
      reportHumanCursorRef.current({ verb: "idle", blockId: propsRef.current.blockId });
    }
    const pendingPreviewUrlsToRevoke: string[] = [];
    for (const item of activePendingUploads.values()) { item.controller.abort(); item.request?.abort(); if (item.previewUrl) pendingPreviewUrlsToRevoke.push(item.previewUrl); }
    activePendingUploads.clear(); activeCommittedAttachmentsByPlace.clear(); uploadingCountRef.current = 0;
    delete (view.dom as HTMLElement & { composerField?: ComposerField }).composerField;
    if (uploadHandle?.current === liveUploadHandle) uploadHandle.current = null;
    completionFieldRef.current = null; activeCompletionBlockRef.current = null;
    if (retryCommitRef.current === retryCommit) retryCommitRef.current = null;
    viewRef.current = null; setEditorView(null); unregisterLiveView(); delete view.dom.dataset.liveBlockFocused;

    const teardown = sessionPlanUnmountTeardown(
      typeof window !== "undefined" && typeof window.requestAnimationFrame === "function",
      Boolean(session.crdtSession), pendingPreviewUrlsToRevoke.length, dirty.untouched_clean,
      Boolean(view.dom.querySelector("video, audio")), session.hasUserDocChange, session.skipParkOnUnmount,
      Boolean(crdtPoolRef), Boolean(crdtChannelId), Boolean(crdtBlockId), Boolean(crdtToken),
      session.crdtFallback, Boolean(session.crdtSession?.canPark()), session.flushedBeforeDestroy, Boolean(session.crdtSession?.hasPendingFlush),
    );
    if (teardown.defer_view_destroy) {
      const domObserver = (view as unknown as { domObserver?: { stop?: () => void; observer?: { disconnect?: () => void } } }).domObserver;
      if (teardown.stop_dom_observer) domObserver?.stop?.(); else domObserver?.observer?.disconnect?.();
      window.requestAnimationFrame(() => window.setTimeout(() => { if (!view.isDestroyed) view.destroy(); if (view.dom.parentNode === host) host.removeChild(view.dom); }, 180));
    } else {
      view.destroy(); if (view.dom.parentNode === host) host.removeChild(view.dom);
    }
    for (const url of pendingPreviewUrlsToRevoke) URL.revokeObjectURL(url);
    if (session.crdtSession) {
      if (teardown.crdt_action === "park" && crdtPoolRef && crdtChannelId && crdtBlockId && crdtToken) crdtPoolRef.release(crdtChannelId, crdtBlockId, crdtToken, session.crdtSession, { drainFlush: teardown.drain_flush });
      else {
        if (teardown.crdt_action === "evict_and_destroy" && crdtPoolRef && crdtChannelId && crdtBlockId !== null) crdtPoolRef.evict(crdtChannelId, crdtBlockId, { drainFlush: teardown.drain_flush });
        session.crdtSession.destroy({ drainFlush: teardown.drain_flush });
      }
      session.crdtSession = null;
    }
  };
  return { session, destroy };
}
