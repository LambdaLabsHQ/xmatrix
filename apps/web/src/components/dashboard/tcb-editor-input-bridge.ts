import { Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, ySyncPluginKey, yUndoPluginKey } from "y-prosemirror";
import { isDocumentCommand, sealDocumentCommand } from "../document/document-transaction";
import { documentNativeKeyProps, flushViewDomObserver, isDirectDeletion, type DocumentKeyHandlers } from "../document/document-native-input";
import { ifcLiveAnchorRebaseMode, ifcNativeDeleteStart } from "@xmatrix/core-mbt";
import { FOREIGN_EDITOR_UI_ATTR, isTargetOwnedByEditorDom } from "@/components/document/editor-foreign-ui";
import {
  applySemanticInsertWithLedger, createInitialIfcDocState, createInitialImeEnvelopeState, planPinnedCompletion,
  reduceImeEnvelope, stepUnidirectionalKernel,
  type ImeEffect, type ImeEnvelopeState, type LiveTokenPinInput, type PinnedCompletionPlan, type SettledOpEntry,
} from "./tcb-editor-pure-reducers";
import {
  mapCaretAcrossWholeDocDiff, mapSpanAcrossWholeDocDiff, normalizeDomSpaces, tcbClampPinnedCompletionRange,
  tcbHasLineBreak, tcbMatchesNativeDeletionText, tcbPlanBeforeInputEnvelope, tcbPlanBeforeInputGuard,
  tcbPlanImeInsertEffect, tcbPlanImeStateTransition, tcbPlanInputSettledConfirm, tcbPlanKeyDownEnvelope,
  tcbPlanLiveAnchorRebasePrecheck, tcbPlanNativeCommitTimer, tcbPlanNonInsertDictationSpan, tcbPlanPendingInputIdentity,
  tcbPlanTextInputAck, tcbPlanTokenPinApply, tcbPlanTrustedEventGuard, tcbPlanVerifyDomBatch,
  tcbResolveLiveAnchorRebase, tcbShouldTagCompositionIdentity, tcbVerifyInsertTextGuard,
} from "#mbt/editor_bridge_models";

const INPUT_IDENTITY_SEAL = Symbol("xmatrix.tcb.inputIdentity");
export { sealKeymapCommands } from "../document/document-transaction";
export { isTargetOwnedByEditorDom };

export interface TcbInputIdentity { readonly txToken?: number; readonly imeSessionId?: number; readonly imeUpdateSeq?: number }
interface TcbInputIdentityMeta extends TcbInputIdentity { readonly seal: typeof INPUT_IDENTITY_SEAL }
const tcbInputIdentityMetaKey = new PluginKey<TcbInputIdentityMeta>("xmatrix.tcb.inputIdentity");

interface DomActiveInputTracker {
  readonly tokenFor: (event: Event) => number;
  readonly getActiveImeSession: () => { readonly sessionId: number; readonly updateSeq: number; readonly txToken: number | null } | null;
}

export function readEditableDomText(dom: HTMLElement): string {
  if (!dom.firstChild) return dom.textContent ?? "";
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === 3) { out += node.nodeValue ?? ""; return; }
    if (node.nodeType === 1) {
      const el = node as HTMLElement;
      if (
        el.getAttribute?.("contenteditable") === "false" || el.getAttribute?.(FOREIGN_EDITOR_UI_ATTR) === "true"
        || el.classList?.contains?.("ProseMirror-widget") || el.classList?.contains?.("ProseMirror")
        || el.hasAttribute?.("data-inline-comment-slot") || el.hasAttribute?.("data-flow-embed-slot-key")
        || el.getAttribute?.("data-memory-embed") === "true" || el.getAttribute?.("data-testid") === "page-program-open-cards"
        || el.classList?.contains?.("page-github-file")
      ) return;
      for (let child: ChildNode | null = el.firstChild; child; child = child.nextSibling) walk(child);
    }
  };
  for (let child: ChildNode | null = dom.firstChild; child; child = child.nextSibling) walk(child);
  return out;
}

const domInputTrackers = new WeakMap<HTMLElement, DomActiveInputTracker>();
export const tcbInputGuardPluginKey = new PluginKey("xmatrixTcbInputGuard");

export interface PinnedTokenAnchor {
  readonly id: number; readonly from: number; readonly to: number;
  readonly expectedTriggerText: string; readonly itemDeleted: boolean; readonly firstItemMatches: boolean;
}
type TokenPinMeta = { readonly kind: "pin"; readonly from: number; readonly to: number; readonly expectedTriggerText: string } | { readonly kind: "clear" };
export const tcbTokenPinPluginKey = new PluginKey<PinnedTokenAnchor | null>("xmatrixTcbTokenPin");

export function createTcbTokenPinPlugin(): Plugin<PinnedTokenAnchor | null> {
  let nextTokenPinSeq = 1;
  return new Plugin<PinnedTokenAnchor | null>({
    key: tcbTokenPinPluginKey,
    state: {
      init: () => null,
      apply(tr, prev) {
        const meta = tr.getMeta(tcbTokenPinPluginKey) as TokenPinMeta | undefined;
        const needsMap = !meta && Boolean(prev) && tr.docChanged && !prev!.itemDeleted;
        const startRes = needsMap ? tr.mapping.mapResult(prev!.from, 1) : null;
        const endRes = needsMap ? tr.mapping.mapResult(prev!.to, -1) : null;
        const firstCharEndRes = needsMap ? tr.mapping.mapResult(Math.min(prev!.from + 1, prev!.to), -1) : null;
        const firstCharNow = startRes && !startRes.deleted && startRes.pos < tr.doc.content.size
          ? tr.doc.textBetween(startRes.pos, Math.min(startRes.pos + 1, tr.doc.content.size), "\n", "\n") : "";
        const res = tcbPlanTokenPinApply(
          Boolean(prev), prev?.id ?? 0, prev?.from ?? 0, prev?.to ?? 0, prev?.expectedTriggerText ?? "",
          prev?.itemDeleted ?? false, prev?.firstItemMatches ?? false, meta?.kind ?? "",
          meta?.kind === "pin" ? meta.from : 0, meta?.kind === "pin" ? meta.to : 0, meta?.kind === "pin" ? meta.expectedTriggerText : "",
          nextTokenPinSeq, tr.docChanged, startRes?.deleted ?? false, startRes?.pos ?? 0,
          endRes?.deleted ?? false, endRes?.pos ?? 0, firstCharEndRes?.deleted ?? false, firstCharEndRes?.pos ?? 0, firstCharNow,
        );
        nextTokenPinSeq = res.next_seq;
        return res.active ? { id: res.id, from: res.from, to: res.to, expectedTriggerText: res.expected_trigger_text, itemDeleted: res.item_deleted, firstItemMatches: res.first_item_matches } : null;
      },
    },
  });
}

export function pinTokenAnchor(view: EditorView, from: number, to: number, expectedTriggerText: string): void {
  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, { kind: "pin", from, to, expectedTriggerText }));
}
export function clearTokenAnchor(view: EditorView): void {
  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, { kind: "clear" }));
}
export function readLiveTokenPin(view: EditorView): LiveTokenPinInput | null {
  if (view.isDestroyed) return null;
  const a = tcbTokenPinPluginKey.getState(view.state);
  return a ? { itemDeleted: a.itemDeleted, startPos: a.from, endPos: a.to, firstItemMatches: a.firstItemMatches, expectedTriggerText: a.expectedTriggerText } : null;
}
export function dispatchPinnedCompletionFromLiveAnchor(view: EditorView, candidateReplacement: string): PinnedCompletionPlan {
  const livePin = readLiveTokenPin(view);
  if (!livePin) return { allowed: false, verdict: "reject_deleted_item", replaceFrom: 0, replaceTo: 0, insertText: "" };
  const result = dispatchPinnedCompletion(view, livePin, candidateReplacement);
  clearTokenAnchor(view);
  return result;
}

export function proseMirrorPosOfFlatTextOffset(doc: PmNode, flatOffset: number, preferAfterBoundary = false): number {
  const target = Math.max(0, flatOffset);
  let acc = 0; let resolved: number | null = null; let lastTextEndPos: number | null = null;
  doc.descendants((node, pos) => {
    if (resolved !== null) return false;
    if (node.isText && node.text) {
      const len = node.text.length;
      if (target < acc + len || (target === acc + len && !preferAfterBoundary)) { resolved = pos + (target - acc); return false; }
      acc += len; lastTextEndPos = pos + len; return false;
    }
    return true;
  });
  return resolved ?? lastTextEndPos ?? Math.min(1, doc.content.size);
}

export function flatTextOffsetOfProseMirrorPos(doc: PmNode, pmPos: number): number {
  const clamped = Math.max(0, Math.min(pmPos, doc.content.size));
  let acc = 0;
  doc.nodesBetween(0, clamped, (node, pos) => {
    if (node.isText && node.text) {
      const end = pos + node.text.length;
      if (clamped >= end) acc += node.text.length; else if (clamped > pos) acc += clamped - pos;
      return false;
    }
    return true;
  });
  return acc;
}

export interface TcbGuardCallbacks extends DocumentKeyHandlers {
  readonly onRejectedTransaction?: (reason: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly isAllowedLegacyMeta?: (tr: Transaction) => boolean;
}
interface PendingTrustedNativeInput {
  readonly event: Event; readonly inputType: string; readonly data: string | null; readonly isComposing: boolean;
  readonly hasExplicitRange: boolean; readonly fromKeydown: boolean; readonly preEditText: string; readonly selFrom: number; readonly selTo: number;
}

function matchesDeletion(input: PendingTrustedNativeInput, tr: Transaction): boolean {
  const before = normalizeDomSpaces(input.preEditText);
  const after = normalizeDomSpaces(tr.doc.textContent);
  const start = ifcNativeDeleteStart({
    before: before.length, after: after.length,
    start: flatTextOffsetOfProseMirrorPos(tr.before, input.selFrom),
    end: flatTextOffsetOfProseMirrorPos(tr.before, input.selTo),
    backward: input.inputType.endsWith("Backward"),
  });
  return tcbMatchesNativeDeletionText(input.preEditText, tr.doc.textContent, start);
}

function resolveBeforeInputProseMirrorRange(view: EditorView, event: InputEvent): { readonly from: number; readonly to: number; readonly hasExplicitRange: boolean } {
  if (typeof event.getTargetRanges === "function") {
    try {
      const first = event.getTargetRanges()?.[0] ?? null;
      if (first && view.dom.contains(first.startContainer) && view.dom.contains(first.endContainer)) {
        const s = view.posAtDOM(first.startContainer, first.startOffset);
        const e = view.posAtDOM(first.endContainer, first.endOffset);
        return { from: Math.min(s, e), to: Math.max(s, e), hasExplicitRange: true };
      }
    } catch { /* fall back */ }
  }
  return { from: view.state.selection.from, to: view.state.selection.to, hasExplicitRange: false };
}

export function createTcbInputGuardPlugin(callbacks: TcbGuardCallbacks = {}): Plugin {
  let pendingTrusted: PendingTrustedNativeInput | null = null;
  let beforeInputConsumedInTurn = false;
  let activeView: EditorView | null = null;
  type DictationSpan = { start: number; end: number; text: string; relStart?: unknown; relEnd?: unknown };
  let activeDictationSpan: DictationSpan | null = null;
  const dictationUpdates = new WeakMap<Transaction, DictationSpan | null>();

  const captureDictationRelativePositions = (view: EditorView | null) => {
    if (!view || view.isDestroyed || !activeDictationSpan) return;
    const binding = (ySyncPluginKey.getState(view.state) as { binding?: { type: unknown; mapping: Map<unknown, unknown> } } | undefined)?.binding;
    if (!binding) return;
    try {
      const t = binding.type as Parameters<typeof absolutePositionToRelativePosition>[1];
      const m = binding.mapping as Parameters<typeof absolutePositionToRelativePosition>[2];
      const relStart = absolutePositionToRelativePosition(proseMirrorPosOfFlatTextOffset(view.state.doc, activeDictationSpan.start, activeDictationSpan.start < activeDictationSpan.end), t, m);
      const relEnd = absolutePositionToRelativePosition(proseMirrorPosOfFlatTextOffset(view.state.doc, activeDictationSpan.end, false), t, m);
      activeDictationSpan = { ...activeDictationSpan, relStart, relEnd };
    } catch { /* best-effort */ }
  };

  const closeInput = () => { pendingTrusted = null; beforeInputConsumedInTurn = false; };
  const onBeforeInput = (event: Event) => {
    if (!event.isTrusted) return;
    const liveView = activeView && !activeView.isDestroyed ? activeView : null;
    if (liveView && !isTargetOwnedByEditorDom(liveView.dom, event.target)) return;
    beforeInputConsumedInTurn = false;
    const ie = event as InputEvent;
    const range = liveView ? resolveBeforeInputProseMirrorRange(liveView, ie) : { from: 1, to: 1, hasExplicitRange: false };
    const inputType = ie.inputType ?? "insertText";
    const plan = tcbPlanBeforeInputGuard(inputType, pendingTrusted?.event.type ?? "", activeDictationSpan !== null);
    if (!plan.keep_dictation_span) activeDictationSpan = null;
    pendingTrusted = {
      event, inputType, data: ie.data ?? null, isComposing: Boolean(ie.isComposing), hasExplicitRange: range.hasExplicitRange,
      fromKeydown: plan.from_keydown, preEditText: liveView ? liveView.state.doc.textContent : "", selFrom: range.from, selTo: range.to,
    };
  };
  const onBlurResetDictation = (event: Event) => {
    if (activeView && !activeView.isDestroyed && !isTargetOwnedByEditorDom(activeView.dom, event.target)) return;
    activeDictationSpan = null; closeInput();
  };
  const onTrustedEvent = (event: Event) => {
    if (!event.isTrusted || (activeView && !activeView.isDestroyed && !isTargetOwnedByEditorDom(activeView.dom, event.target))) return;
    const plan = tcbPlanTrustedEventGuard(event.type, pendingTrusted !== null, pendingTrusted?.event.type ?? "", beforeInputConsumedInTurn, Boolean((event as InputEvent).isComposing));
    if (plan.clear_dictation) activeDictationSpan = null;
    if (plan.action === "close_only") { closeInput(); return; }
    const view = activeView;
    if (!view || view.isDestroyed) return;
    if (event.type === "keydown") closeInput();
    if (plan.should_open_pending) {
      const ie = event as InputEvent;
      pendingTrusted = {
        event, inputType: ie.inputType || event.type, data: ie.data ?? null, isComposing: plan.is_composing,
        hasExplicitRange: false, fromKeydown: plan.from_keydown, preEditText: view.state.doc.textContent,
        selFrom: view.state.selection.from, selTo: view.state.selection.to,
      };
    }
    if (plan.action === "flush_and_close") { try { flushViewDomObserver(view); } finally { closeInput(); } }
  };

  const otherNativeEvents = ["input", "paste", "cut", "drop", "keydown", "keyup", "pointerdown", "compositionupdate", "compositionend"] as const;

  return new Plugin({
    key: tcbInputGuardPluginKey,
    view(editorView) {
      activeView = editorView;
      const dom = editorView.dom;
      dom.addEventListener("beforeinput", onBeforeInput, true);
      dom.addEventListener("blur", onBlurResetDictation, true);
      for (const evt of otherNativeEvents) dom.addEventListener(evt, onTrustedEvent, true);
      return {
        update(view) { if (activeDictationSpan && !activeDictationSpan.relStart) captureDictationRelativePositions(view); },
        destroy() {
          activeView = null; closeInput(); activeDictationSpan = null;
          dom.removeEventListener("beforeinput", onBeforeInput, true); dom.removeEventListener("blur", onBlurResetDictation, true);
          for (const evt of otherNativeEvents) dom.removeEventListener(evt, onTrustedEvent, true);
        },
      };
    },
    props: documentNativeKeyProps(callbacks),
    state: {
      init: () => null,
      apply(tr, _value, state) {
        if (dictationUpdates.has(tr)) {
          activeDictationSpan = dictationUpdates.get(tr) ?? null;
          const viewRef = activeView;
          if (activeDictationSpan) queueMicrotask(() => captureDictationRelativePositions(viewRef));
        }
        const sync = tr.getMeta(ySyncPluginKey);
        if (!sync || typeof sync !== "object" || !("isChangeOrigin" in sync)) return null;
        if (activeDictationSpan && tr.docs.length > 0) {
          const prevDoc = tr.docs[0];
          const prevSpan = activeDictationSpan;
          let mapped: { readonly start: number; readonly end: number } | null = null;
          const ySyncState = ySyncPluginKey.getState(state) as { doc?: unknown; type?: unknown; binding?: { mapping: Map<unknown, unknown> } } | undefined;
          if (prevSpan.relStart && prevSpan.relEnd && ySyncState?.doc && ySyncState.type && ySyncState.binding) {
            try {
              const d = ySyncState.doc as Parameters<typeof relativePositionToAbsolutePosition>[0];
              const t = ySyncState.type as Parameters<typeof relativePositionToAbsolutePosition>[1];
              const m = ySyncState.binding.mapping as Parameters<typeof relativePositionToAbsolutePosition>[3];
              const absStart = relativePositionToAbsolutePosition(d, t, prevSpan.relStart as Parameters<typeof relativePositionToAbsolutePosition>[2], m);
              const absEnd = relativePositionToAbsolutePosition(d, t, prevSpan.relEnd as Parameters<typeof relativePositionToAbsolutePosition>[2], m);
              if (absStart !== null && absEnd !== null && absStart <= absEnd && tr.doc.textBetween(absStart, absEnd, "\n", "\n") === prevSpan.text) {
                const nextStart = flatTextOffsetOfProseMirrorPos(tr.doc, absStart);
                mapped = { start: nextStart, end: Math.max(nextStart, flatTextOffsetOfProseMirrorPos(tr.doc, absEnd)) };
              }
            } catch { mapped = null; }
          }
          if (!mapped) {
            const ms = tr.mapping.mapResult(proseMirrorPosOfFlatTextOffset(prevDoc, prevSpan.start, prevSpan.start < prevSpan.end), 1);
            const me = tr.mapping.mapResult(proseMirrorPosOfFlatTextOffset(prevDoc, prevSpan.end, false), -1);
            if (!ms.deleted && !me.deleted && ms.pos <= me.pos && tr.doc.textBetween(ms.pos, me.pos, "\n", "\n") === prevSpan.text) {
              const nextStart = flatTextOffsetOfProseMirrorPos(tr.doc, ms.pos);
              mapped = { start: nextStart, end: Math.max(nextStart, flatTextOffsetOfProseMirrorPos(tr.doc, me.pos)) };
            }
          }
          if (!mapped) {
            const dm = mapSpanAcrossWholeDocDiff(prevDoc.textContent, tr.doc.textContent, prevSpan.start, prevSpan.end, prevSpan.text);
            if (dm.valid) mapped = { start: dm.start, end: dm.end };
          }
          activeDictationSpan = mapped ? { start: mapped.start, end: mapped.end, text: prevSpan.text, ...(prevSpan.relStart ? { relStart: prevSpan.relStart } : {}), ...(prevSpan.relEnd ? { relEnd: prevSpan.relEnd } : {}) } : null;
        }
        if (pendingTrusted && tr.docs.length > 0) {
          const nextSelFrom = tr.mapping.map(pendingTrusted.selFrom, 1);
          pendingTrusted = { ...pendingTrusted, preEditText: tr.doc.textContent, selFrom: nextSelFrom, selTo: Math.max(nextSelFrom, tr.mapping.map(pendingTrusted.selTo, -1)) };
        }
        return null;
      },
    },
    filterTransaction(tr, state) {
      if (!tr.docChanged || isDocumentCommand(tr)) return true;
      const ySyncMeta = tr.getMeta(ySyncPluginKey);
      if ((ySyncMeta && typeof ySyncMeta === "object" && "isChangeOrigin" in ySyncMeta) || tr.getMeta(yUndoPluginKey) !== undefined) return true;
      const nativeEvent = pendingTrusted?.event;
      const isInputRuleTr = Boolean(pendingTrusted && state.plugins.some((p) => Boolean((p.spec as { isInputRules?: boolean }).isInputRules) && tr.getMeta(p) !== undefined));
      const matchesDom = activeView && !activeView.isDestroyed && nativeEvent?.type === "beforeinput" && nativeEvent.eventPhase === 0
        && (isInputRuleTr || normalizeDomSpaces(readEditableDomText(activeView.dom)) === normalizeDomSpaces(tr.doc.textContent));
      if (pendingTrusted && nativeEvent && !nativeEvent.defaultPrevented && (nativeEvent.eventPhase !== 0 || matchesDom)) {
        const trusted = pendingTrusted;
        if (!trusted.isComposing && isDirectDeletion(trusted.inputType) && !matchesDeletion(trusted, tr)) {
          pendingTrusted = null; beforeInputConsumedInTurn = true;
          callbacks.onRejectedTransaction?.("NATIVE_DELETE_TARGET_MISMATCH");
          return false;
        }
        const tracker = activeView ? domInputTrackers.get(activeView.dom) : undefined;
        if (!isInputRuleTr && (trusted.inputType === "insertText" || trusted.inputType === "insertReplacementText") && trusted.data !== null && !tcbHasLineBreak(trusted.data) && activeView && !activeView.isDestroyed) {
          const check = tcbVerifyInsertTextGuard(
            trusted.preEditText, tr.doc.textContent, trusted.data,
            flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selFrom),
            flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selTo),
            trusted.selFrom, trusted.selTo, activeView.state.doc.content.size,
            trusted.hasExplicitRange, trusted.isComposing, trusted.fromKeydown,
            activeDictationSpan !== null, activeDictationSpan?.start ?? 0, activeDictationSpan?.end ?? 0,
          );
          if (check.tampered) {
            callbacks.onTamperRejected?.({ expected: check.expected, observed: tr.doc.textContent });
            const pendingToken = tracker?.tokenFor(trusted.event);
            pendingTrusted = null; activeDictationSpan = null; beforeInputConsumedInTurn = true;
            const viewRef = activeView;
            queueMicrotask(() => {
              if (!viewRef.isDestroyed && !trusted.event.defaultPrevented && viewRef.state.doc === state.doc) {
                viewRef.dispatch(sealKernelTransaction(viewRef.state.tr.insertText(trusted.data ?? "", check.safe_from, check.safe_to), pendingToken !== undefined ? { txToken: pendingToken } : undefined));
                viewRef.updateState(viewRef.state);
              }
            });
            return false;
          }
          dictationUpdates.set(tr, check.has_dictation_update ? { start: check.dictation_start, end: check.dictation_end, text: check.dictation_text } : null);
        } else if (!trusted.fromKeydown && activeView && !activeView.isDestroyed && (trusted.inputType === "insertCompositionText" || trusted.inputType === "deleteContentBackward")) {
          const sp = tcbPlanNonInsertDictationSpan(
            trusted.inputType, trusted.data !== null, trusted.data ?? "", trusted.preEditText, tr.doc.textContent,
            flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selFrom),
            flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selTo),
            activeDictationSpan !== null, activeDictationSpan?.start ?? 0, activeDictationSpan?.end ?? 0,
          );
          dictationUpdates.set(tr, sp.has_span ? { start: sp.start, end: sp.end, text: sp.text } : null);
        } else if (trusted.fromKeydown || (trusted.inputType !== "insertText" && trusted.inputType !== "insertReplacementText")) {
          dictationUpdates.set(tr, null);
        }
        if (tracker) {
          const activeIme = tracker.getActiveImeSession();
          if (tcbShouldTagCompositionIdentity(tr.getMeta("composition") !== undefined, trusted.inputType, activeIme !== null, Boolean(trusted.isComposing))) {
            if (activeIme) tr.setMeta(tcbInputIdentityMetaKey, { seal: INPUT_IDENTITY_SEAL, imeSessionId: activeIme.sessionId, imeUpdateSeq: activeIme.updateSeq, ...(activeIme.txToken !== null ? { txToken: activeIme.txToken } : {}) });
          } else {
            tr.setMeta(tcbInputIdentityMetaKey, { seal: INPUT_IDENTITY_SEAL, txToken: tracker.tokenFor(trusted.event) });
          }
        }
        pendingTrusted = null; beforeInputConsumedInTurn = true;
        return true;
      }
      if (callbacks.isAllowedLegacyMeta?.(tr) === true) return true;
      callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
      const rejectedView = activeView;
      if (rejectedView && !rejectedView.isDestroyed && normalizeDomSpaces(readEditableDomText(rejectedView.dom)) !== normalizeDomSpaces(rejectedView.state.doc.textContent)) {
        queueMicrotask(() => { if (!rejectedView.isDestroyed) rejectedView.updateState(rejectedView.state); });
      }
      return false;
    },
  });
}

export function dispatchPinnedCompletion(view: EditorView, pin: LiveTokenPinInput, candidateReplacement: string): PinnedCompletionPlan {
  if (view.isDestroyed) return { allowed: false, verdict: "reject_deleted_item", replaceFrom: 0, replaceTo: 0, insertText: "" };
  const range = tcbClampPinnedCompletionRange(view.state.doc.content.size, pin.startPos, pin.endPos);
  const plan = planPinnedCompletion({ ...pin, startPos: range.safe_from, endPos: range.safe_to }, range.has_slice ? view.state.doc.textBetween(range.safe_from, range.safe_to, "\n", "\n") : "", candidateReplacement);
  if (!plan.allowed) return plan;
  const tr = view.state.tr.insertText(plan.insertText, plan.replaceFrom, plan.replaceTo).setMeta("liveBlockPinnedCompletion", true);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(plan.replaceFrom + plan.insertText.length, tr.doc.content.size))));
  view.dispatch(sealDocumentCommand(tr));
  return plan;
}

export function sealKernelTransaction(tr: Transaction, identity?: TcbInputIdentity): Transaction {
  sealDocumentCommand(tr);
  if (identity) tr.setMeta(tcbInputIdentityMetaKey, { seal: INPUT_IDENTITY_SEAL, ...identity });
  return tr;
}

export interface TrustedDomEnvelope {
  readonly event: InputEvent; readonly txToken: number; readonly inputType: string;
  readonly data: string | null; readonly preEditText: string; readonly selectionStart: number; readonly selectionEnd: number;
}
export interface DomBridgeCallbacks {
  readonly readAuthoritativeText: () => string;
  readonly applyTrustedInsert: (from: number, to: number, text: string, txToken: number) => void;
  readonly applyHistoryIntent: (direction: "undo" | "redo") => void;
  readonly reconcileDomFromAuthoritative: (authoritativeText: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly onImeEffect?: (effect: ImeEffect) => void;
  readonly onNativeImeCommit?: () => void;
}
export interface DomEnvelopeController {
  readonly getImeState: () => ImeEnvelopeState;
  readonly getPendingInputIdentity: () => TcbInputIdentity | null;
  readonly markTransactionApplied: (tr: Transaction) => void;
  readonly isTransactionApplied: (txToken: number) => boolean;
  readonly verifyDomBatchOrRecover: (observedDomText: string) => { readonly accepted: boolean; readonly tampered: boolean; readonly resultingText: string };
  readonly destroy: () => void;
}

function rebaseLiveAnchorAcrossTransaction(tr: Transaction, prevFrom: number, prevTo: number): { readonly from: number; readonly to: number; readonly collapsed: boolean } {
  const prevDoc = tr.docs[0];
  const prevText = prevDoc.textContent;
  const nextText = tr.doc.textContent;
  const isSelection = prevFrom < prevTo;
  const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, prevFrom, isSelection);
  const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, prevTo, false);
  const startRes = tr.mapping.mapResult(oldPmFrom, 1);
  const endRes = tr.mapping.mapResult(oldPmTo, -1);
  if (!isSelection) {
    const mappedFrom = startRes.deleted ? mapCaretAcrossWholeDocDiff(prevText, nextText, prevFrom) : flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos);
    ifcLiveAnchorRebaseMode({ isSelection: false, anchorIntact: !startRes.deleted, textUnchanged: !startRes.deleted });
    return { from: mappedFrom, to: mappedFrom, collapsed: true };
  }
  const rawIntact = !startRes.deleted && !endRes.deleted && startRes.pos < endRes.pos;
  const pre = tcbPlanLiveAnchorRebasePrecheck(
    startRes.deleted, endRes.deleted, startRes.pos, endRes.pos,
    flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos), flatTextOffsetOfProseMirrorPos(tr.doc, endRes.pos),
    rawIntact ? prevDoc.textBetween(oldPmFrom, oldPmTo, "\n", "\n") : "", rawIntact ? tr.doc.textBetween(startRes.pos, endRes.pos, "\n", "\n") : "",
    prevText, nextText, prevFrom, prevTo,
  );
  const mode = ifcLiveAnchorRebaseMode({ isSelection: true, anchorIntact: pre.anchor_intact, textUnchanged: pre.text_unchanged });
  return tcbResolveLiveAnchorRebase(mode, pre.anchor_intact, pre.mapped_from, pre.mapped_to, prevText, nextText, prevFrom);
}

export function attachTcbDomInputEnvelope(dom: HTMLElement, callbacks: DomBridgeCallbacks): DomEnvelopeController {
  let nextDomTxToken = 1;
  const eventTokens = new WeakMap<Event, number>();
  const tokenFor = (event: Event): number => {
    const existing = eventTokens.get(event);
    if (existing !== undefined) return existing;
    const token = nextDomTxToken++;
    eventTokens.set(event, token);
    return token;
  };
  let imeState: ImeEnvelopeState = createInitialImeEnvelopeState();
  let kernelDocState = createInitialIfcDocState();
  let lastTrustedEnvelope: TrustedDomEnvelope | null = null;
  let lastImeSessionTxToken: number | null = null;
  let imeCandidateUpdateSeq = 0;
  let textInputToken: number | null = null;
  let nativeCommitTimer: ReturnType<typeof setTimeout> | undefined;
  const appliedTxTokens = new Set<number>();
  const settledLedger: SettledOpEntry[] = [];
  const imeAppliedBySession = new Map<number, { readonly updateSeq: number; readonly from: number; readonly to: number }>();

  const recordAppliedToken = (txToken: number) => {
    if (!appliedTxTokens.has(txToken)) {
      appliedTxTokens.add(txToken);
      settledLedger.push({ opId: `dom-tx-${txToken}`, disposition: "applied", appliedVersion: Number(kernelDocState.committedVersion) + 1 });
      if (settledLedger.length > 128) settledLedger.shift();
    }
    if (appliedTxTokens.size > 128) { const oldest = appliedTxTokens.values().next().value; if (oldest !== undefined) appliedTxTokens.delete(oldest); }
  };

  const applyInsertOnce = (from: number, to: number, text: string, txToken: number) => {
    if (appliedTxTokens.has(txToken)) return;
    const step = stepUnidirectionalKernel(kernelDocState, { kind: "authored_op", opBodyHash: BigInt(text.length + txToken * 31), opCommitNow: true });
    if (step.writePlanKind !== "atomic_commit_plan") return;
    callbacks.applyTrustedInsert(from, to, text, txToken);
    if (appliedTxTokens.has(txToken)) kernelDocState = step.next;
  };

  const transitionImeState = (nextState: ImeEnvelopeState, alreadyCountedCandidate?: string) => {
    const plan = tcbPlanImeStateTransition(
      imeState.core.sessionId, alreadyCountedCandidate ?? imeState.candidateText,
      nextState.core.phase, nextState.core.sessionId, nextState.candidateText,
      imeCandidateUpdateSeq, lastImeSessionTxToken !== null, lastImeSessionTxToken ?? 0, nextDomTxToken,
    );
    imeState = nextState; imeCandidateUpdateSeq = plan.next_update_seq;
    lastImeSessionTxToken = plan.has_session_tx_token ? plan.session_tx_token : null;
    nextDomTxToken = plan.next_dom_tx_token;
  };

  const runEffects = (effects: readonly ImeEffect[]) => {
    for (const effect of effects) {
      if (effect.kind === "emit_authored_insert") {
        const applied = imeAppliedBySession.get(effect.sessionId);
        const plan = tcbPlanImeInsertEffect(
          lastImeSessionTxToken !== null, lastImeSessionTxToken ?? 0, nextDomTxToken,
          applied !== undefined, applied?.updateSeq ?? 0, applied?.from ?? 0, applied?.to ?? 0,
          imeCandidateUpdateSeq, effect.from, effect.to,
        );
        lastImeSessionTxToken = null; nextDomTxToken = plan.next_dom_tx_token;
        if (!plan.skip_duplicate) {
          applyInsertOnce(plan.replace_from, plan.replace_to, effect.text, plan.tx_token);
          if (!appliedTxTokens.has(plan.tx_token)) continue;
        }
      } else if (effect.kind === "emit_history_intent") {
        callbacks.applyHistoryIntent(effect.direction);
      }
      callbacks.onImeEffect?.(effect);
    }
  };

  domInputTrackers.set(dom, {
    tokenFor,
    getActiveImeSession: () => (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate"
      ? { sessionId: imeState.core.sessionId, updateSeq: imeCandidateUpdateSeq, txToken: lastImeSessionTxToken } : null),
  });

  const domRangeToFlatOffsets = (range: Pick<StaticRange, "startContainer" | "startOffset" | "endContainer" | "endOffset">, textLength: number): { from: number; to: number } | null => {
    if (!dom.ownerDocument || !dom.contains(range.startContainer) || !dom.contains(range.endContainer)) return null;
    const pre = dom.ownerDocument.createRange(); pre.selectNodeContents(dom); pre.setEnd(range.startContainer, range.startOffset);
    const from = Math.min(pre.toString().length, textLength);
    const preEnd = dom.ownerDocument.createRange(); preEnd.selectNodeContents(dom); preEnd.setEnd(range.endContainer, range.endOffset);
    const to = Math.min(preEnd.toString().length, textLength);
    return { from: Math.min(from, to), to: Math.max(from, to) };
  };
  const currentSelectionOffsets = () => {
    const text = callbacks.readAuthoritativeText();
    const sel = dom.ownerDocument?.defaultView?.getSelection?.();
    return sel && sel.rangeCount > 0 ? (domRangeToFlatOffsets(sel.getRangeAt(0), text.length) ?? { from: text.length, to: text.length }) : { from: text.length, to: text.length };
  };
  const beforeInputTargetOffsets = (e: InputEvent) => {
    if (typeof e.getTargetRanges === "function") {
      try {
        const ranges = e.getTargetRanges();
        if (ranges && ranges.length > 0) { const r = domRangeToFlatOffsets(ranges[0], callbacks.readAuthoritativeText().length); if (r) return r; }
      } catch { /* fall back */ }
    }
    return currentSelectionOffsets();
  };
  const confirmCandidate = (targetFrom: number, targetTo: number, data: string | null) => {
    const res = reduceImeEnvelope(imeState, { kind: "independent_trusted_confirm", isTrusted: true, isComposing: false, data, targetFrom, targetTo });
    runEffects(res.effects); transitionImeState(res.next);
  };

  const listeners: ReadonlyArray<readonly [string, EventListener, boolean]> = [
    ["compositionstart", (ev) => {
      const e = ev as CompositionEvent;
      if (!isTargetOwnedByEditorDom(dom, e.target)) return;
      if (e.isTrusted) lastImeSessionTxToken = nextDomTxToken++;
      const sel = currentSelectionOffsets();
      const res = reduceImeEnvelope(imeState, { kind: "composition_start", isTrusted: e.isTrusted, isComposing: true, data: e.data ?? "", targetFrom: sel.from, targetTo: sel.to });
      transitionImeState(res.next); runEffects(res.effects);
    }, true],
    ["compositionupdate", (ev) => {
      const e = ev as CompositionEvent;
      if (!isTargetOwnedByEditorDom(dom, e.target)) return;
      const sel = currentSelectionOffsets(); const text = e.data ?? "";
      const res = reduceImeEnvelope(imeState, { kind: text.length === 0 ? "composition_cancel" : "composition_update", isTrusted: e.isTrusted, isComposing: text.length > 0, data: text, targetFrom: sel.from, targetTo: sel.to });
      transitionImeState(res.next); runEffects(res.effects);
    }, true],
    ["compositionend", (ev) => {
      const e = ev as CompositionEvent;
      if (!isTargetOwnedByEditorDom(dom, e.target)) return;
      const sel = currentSelectionOffsets(); const text = e.data ?? "";
      const kind = text.length === 0 ? "composition_cancel" : "composition_end";
      let countedCandidate: string | undefined;
      if (kind === "composition_end" && text.length > 0 && text !== imeState.candidateText) {
        imeCandidateUpdateSeq += 1; lastImeSessionTxToken = nextDomTxToken++; countedCandidate = text;
      }
      const res = reduceImeEnvelope(imeState, { kind, isTrusted: e.isTrusted, isComposing: false, data: text, targetFrom: sel.from, targetTo: sel.to });
      runEffects(res.effects); transitionImeState(res.next, countedCandidate);
    }, true],
    ["beforeinput", (ev) => {
      const e = ev as InputEvent;
      if (!isTargetOwnedByEditorDom(dom, e.target)) return;
      textInputToken = null;
      const authText = callbacks.readAuthoritativeText(); const domText = readEditableDomText(dom);
      const plan = tcbPlanBeforeInputEnvelope(imeState.core.phase, e.isComposing, e.isTrusted, e.inputType, e.data ?? "", domText, authText);
      if (plan.tamper_detected) { callbacks.onTamperRejected?.({ expected: authText, observed: domText }); callbacks.reconcileDomFromAuthoritative(authText); }
      if (plan.action === "ignore") return;
      if (plan.action === "history") {
        lastTrustedEnvelope = null; if (e.cancelable) e.preventDefault();
        const res = reduceImeEnvelope(imeState, { kind: "history_intent", isTrusted: true, isComposing: false, data: null, targetFrom: 0, targetTo: 0, historyDirection: plan.history_direction as "undo" | "redo" });
        runEffects(res.effects); transitionImeState(res.next); return;
      }
      const sel = beforeInputTargetOffsets(e);
      if (plan.action === "composition") {
        lastTrustedEnvelope = null;
        const res = reduceImeEnvelope(imeState, { kind: plan.ime_kind as "composition_cancel" | "composition_update", isTrusted: true, isComposing: e.isComposing, data: e.data ?? "", targetFrom: sel.from, targetTo: sel.to });
        transitionImeState(res.next); runEffects(res.effects); return;
      }
      if (plan.confirm_uncertain_first) confirmCandidate(sel.from, sel.to, e.data);
      lastTrustedEnvelope = plan.capture_insert ? { event: e, txToken: tokenFor(e), inputType: e.inputType, data: e.data, preEditText: callbacks.readAuthoritativeText(), selectionStart: sel.from, selectionEnd: sel.to } : null;
    }, true],
    ["textInput", (event) => {
      const data = "data" in event && typeof event.data === "string" ? event.data : "";
      if (tcbPlanTextInputAck(event.isTrusted, event.target === dom, imeState.core.phase, data, imeState.candidateText)) textInputToken = lastImeSessionTxToken;
    }, true],
    ["input", (event) => {
      const token = textInputToken; textInputToken = null;
      const ie = event as InputEvent;
      if (tcbPlanInputSettledConfirm(token !== null, token === lastImeSessionTxToken, event.isTrusted, event.target === dom, ie.inputType ?? "", ie.data ?? "", imeState.candidateText)) {
        clearTimeout(nativeCommitTimer);
        nativeCommitTimer = setTimeout(() => {
          const applied = imeAppliedBySession.get(imeState.core.sessionId);
          if (!tcbPlanNativeCommitTimer(imeState.core.phase, token === lastImeSessionTxToken, applied !== undefined, applied?.updateSeq ?? 0, imeCandidateUpdateSeq)) return;
          confirmCandidate(imeState.targetFrom, imeState.targetTo, null);
          callbacks.onNativeImeCommit?.();
        }, 0);
      }
    }, false],
    ["keydown", (ev) => {
      const e = ev as KeyboardEvent;
      if (!e.isTrusted || !isTargetOwnedByEditorDom(dom, e.target)) return;
      const plan = tcbPlanKeyDownEnvelope(e.metaKey, e.ctrlKey, e.key, e.isComposing, imeState.core.phase);
      if (plan.clear_envelope) lastTrustedEnvelope = null;
      if (plan.emit_focus_leave) imeState = reduceImeEnvelope(imeState, { kind: "user_focus_leave_gesture", isTrusted: true, isComposing: e.isComposing, data: null, targetFrom: 0, targetTo: 0 }).next;
      if (plan.confirm_uncertain) { const sel = currentSelectionOffsets(); confirmCandidate(sel.from, sel.to, null); }
    }, true],
    ["blur", (ev) => {
      const e = ev as FocusEvent;
      if (!isTargetOwnedByEditorDom(dom, e.target)) return;
      const sel = currentSelectionOffsets();
      const res = reduceImeEnvelope(imeState, { kind: "blur", isTrusted: e.isTrusted, isComposing: false, data: null, targetFrom: sel.from, targetTo: sel.to });
      runEffects(res.effects); transitionImeState(res.next);
    }, true],
  ];
  const onDocumentPointerDown = (e: PointerEvent) => {
    const target = e.target as Node | null;
    if (e.isTrusted && target && !isTargetOwnedByEditorDom(dom, target)) {
      imeState = reduceImeEnvelope(imeState, { kind: "user_focus_leave_gesture", isTrusted: true, isComposing: false, data: null, targetFrom: 0, targetTo: 0 }).next;
    }
  };
  for (const [evt, fn, cap] of listeners) dom.addEventListener(evt, fn, cap);
  dom.ownerDocument?.addEventListener("pointerdown", onDocumentPointerDown, true);

  return {
    getImeState: () => imeState,
    getPendingInputIdentity() {
      const p = tcbPlanPendingInputIdentity(imeState.core.phase, imeState.core.sessionId, imeCandidateUpdateSeq, lastImeSessionTxToken !== null, lastImeSessionTxToken ?? 0, lastTrustedEnvelope !== null, Boolean(lastTrustedEnvelope?.event.defaultPrevented), lastTrustedEnvelope?.txToken ?? 0);
      if (p.kind === "ime") return { imeSessionId: p.session_id, imeUpdateSeq: p.update_seq, ...(p.has_tx_token ? { txToken: p.tx_token } : {}) };
      return p.kind === "tx" ? { txToken: p.tx_token } : null;
    },
    markTransactionApplied(tr: Transaction) {
      const idMeta = tr.getMeta(tcbInputIdentityMetaKey) as TcbInputIdentityMeta | undefined;
      if (!idMeta || idMeta.seal !== INPUT_IDENTITY_SEAL) {
        if (tr.docChanged && tr.docs.length > 0) {
          if (lastTrustedEnvelope) {
            const rebased = rebaseLiveAnchorAcrossTransaction(tr, lastTrustedEnvelope.selectionStart, lastTrustedEnvelope.selectionEnd);
            lastTrustedEnvelope = { ...lastTrustedEnvelope, preEditText: tr.doc.textContent, selectionStart: rebased.from, selectionEnd: rebased.to };
          }
          if (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate") {
            const rebased = rebaseLiveAnchorAcrossTransaction(tr, imeState.targetFrom, imeState.targetTo);
            imeState = reduceImeEnvelope(imeState, { kind: "rebase_anchor", isTrusted: true, isComposing: imeState.core.phase === "composing", data: null, targetFrom: rebased.from, targetTo: rebased.to }).next;
            const appliedSpan = imeAppliedBySession.get(imeState.core.sessionId);
            if (appliedSpan) {
              const rebasedSpan = rebaseLiveAnchorAcrossTransaction(tr, appliedSpan.from, appliedSpan.to);
              if (appliedSpan.from < appliedSpan.to && rebasedSpan.collapsed) imeAppliedBySession.delete(imeState.core.sessionId);
              else imeAppliedBySession.set(imeState.core.sessionId, { updateSeq: appliedSpan.updateSeq, from: rebasedSpan.from, to: rebasedSpan.to });
            }
          }
        }
        return;
      }
      if (idMeta.txToken !== undefined) {
        recordAppliedToken(idMeta.txToken);
        if (lastTrustedEnvelope && lastTrustedEnvelope.txToken === idMeta.txToken) lastTrustedEnvelope = null;
      }
      if (idMeta.imeSessionId !== undefined && idMeta.imeUpdateSeq !== undefined && idMeta.imeUpdateSeq > 0) {
        const prevApplied = imeAppliedBySession.get(idMeta.imeSessionId);
        if (!prevApplied || idMeta.imeUpdateSeq >= prevApplied.updateSeq) {
          let nextFrom = prevApplied ? prevApplied.from : imeState.targetFrom;
          let nextTo = prevApplied ? prevApplied.to : imeState.targetTo;
          if (tr.docChanged && tr.docs.length > 0) {
            const prevDoc = tr.docs[0];
            const newPmFrom = tr.mapping.map(proseMirrorPosOfFlatTextOffset(prevDoc, nextFrom, nextFrom < nextTo), -1);
            const newPmTo = Math.max(newPmFrom, tr.mapping.map(proseMirrorPosOfFlatTextOffset(prevDoc, nextTo, false), 1));
            nextFrom = flatTextOffsetOfProseMirrorPos(tr.doc, newPmFrom);
            nextTo = flatTextOffsetOfProseMirrorPos(tr.doc, newPmTo);
          }
          imeAppliedBySession.set(idMeta.imeSessionId, { updateSeq: idMeta.imeUpdateSeq, from: nextFrom, to: nextTo });
        }
        if (imeAppliedBySession.size > 64) { const oldest = imeAppliedBySession.keys().next().value; if (oldest !== undefined) imeAppliedBySession.delete(oldest); }
      }
    },
    isTransactionApplied: (txToken: number) => appliedTxTokens.has(txToken),
    verifyDomBatchOrRecover(observedDomText: string) {
      const env = lastTrustedEnvelope; lastTrustedEnvelope = null;
      const authText = callbacks.readAuthoritativeText(); const insertStr = env?.data ?? "";
      let idempotentSkip = false;
      if (env && !env.event.defaultPrevented && !appliedTxTokens.has(env.txToken) && env.selectionStart === env.selectionEnd) {
        idempotentSkip = applySemanticInsertWithLedger({
          currentDoc: authText, currentVersion: Number(kernelDocState.committedVersion), settled: settledLedger,
          op: { opId: `dom-tx-${env.txToken}`, clientSeq: env.txToken, prevOpId: null, dependsOnOpId: null, basePos: env.selectionStart, insertText: insertStr, leftCtx: "", rightCtx: "", anchorItemLive: true },
          remoteDiffsSinceBase: [], hasCausalDiff: true, targetSpanOverlapped: false, undoOccurredLater: false,
        }).status === "idempotent_skip";
      }
      const plan = tcbPlanVerifyDomBatch(
        observedDomText, authText, env !== null, Boolean(env?.event.defaultPrevented),
        env !== null && appliedTxTokens.has(env.txToken), idempotentSkip,
        env?.preEditText ?? "", env?.selectionStart ?? 0, env?.selectionEnd ?? 0, insertStr,
      );
      if (plan.outcome === "clean") return { accepted: true, tampered: false, resultingText: authText };
      if (plan.outcome === "tamper_reconcile") { callbacks.onTamperRejected?.({ expected: plan.expected_text, observed: observedDomText }); callbacks.reconcileDomFromAuthoritative(authText); return { accepted: false, tampered: true, resultingText: authText }; }
      if (plan.outcome === "idempotent_reconcile") { callbacks.reconcileDomFromAuthoritative(authText); return { accepted: true, tampered: false, resultingText: authText }; }
      if (plan.outcome === "apply_expected" && env) {
        applyInsertOnce(env.selectionStart, env.selectionEnd, insertStr, env.txToken);
        const resultingText = callbacks.readAuthoritativeText();
        const accepted = appliedTxTokens.has(env.txToken);
        if (!accepted) callbacks.reconcileDomFromAuthoritative(resultingText);
        return { accepted, tampered: false, resultingText };
      }
      callbacks.onTamperRejected?.({ expected: plan.expected_text, observed: observedDomText });
      if (env) applyInsertOnce(env.selectionStart, env.selectionEnd, insertStr, env.txToken);
      const resultingText = callbacks.readAuthoritativeText();
      callbacks.reconcileDomFromAuthoritative(resultingText);
      return { accepted: false, tampered: true, resultingText };
    },
    destroy() {
      lastTrustedEnvelope = null; clearTimeout(nativeCommitTimer); domInputTrackers.delete(dom);
      for (const [evt, fn, cap] of listeners) dom.removeEventListener(evt, fn, cap);
      dom.ownerDocument?.removeEventListener("pointerdown", onDocumentPointerDown, true);
    },
  };
}
