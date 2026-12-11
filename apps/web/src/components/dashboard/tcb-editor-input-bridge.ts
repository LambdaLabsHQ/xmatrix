/**
 * Minimal TCB Editor Input Bridge (`tcb-editor-input-bridge.ts`).
 *
 * Physical enforcement boundary sitting directly in front of ProseMirror:
 *   1. Private `KERNEL_WRITE_PLAN_SYM`: only transactions minted inside this TCB
 *      (or verified native browser edits / authorized `y-sync$` CRDT updates) pass
 *      ProseMirror's `filterTransaction` gate.
 *   2. Capture-phase Trusted Input Envelope + `DOMObserver` tamper detector:
 *      - Any untrusted DOM mutation injected into `view.dom` during a real user
 *        input turn is detected and purged while preserving the user's trusted
 *        `beforeinput` edit.
 *      - All IME composition / candidate / uncertain / cancel / blur decisions
 *        delegate strictly to the pure reducer `reduceImeEnvelope` (backed by
 *        Z3-verified `ifcImeReduce` in `@xmatrix/core-mbt`).
 *   3. Pinned Completion Execution:
 *      - Validates the 4-part `LiveTokenPin` via `planPinnedCompletion` before
 *        emitting a narrow ProseMirror range replacement sealed with
 *        `KERNEL_WRITE_PLAN_SYM`, preventing stale whole-body overwrites.
 */
import { Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  createInitialImeEnvelopeState,
  planPinnedCompletion,
  reduceImeEnvelope,
  type ImeEffect,
  type ImeEnvelopeState,
  type LiveTokenPinInput,
  type PinnedCompletionPlan,
} from "./tcb-editor-pure-reducers";

// Module-private capability seal: external React/completion/preview code CANNOT
// forge this private Symbol token to pass `filterTransaction`.
const KERNEL_WRITE_PLAN_TOKEN = Symbol("xmatrix.tcb.kernelWritePlan");
const kernelWritePlanMetaKey = new PluginKey<typeof KERNEL_WRITE_PLAN_TOKEN>("xmatrix.tcb.kernelWritePlan");

export const tcbInputGuardPluginKey = new PluginKey("xmatrixTcbInputGuard");

export interface TcbGuardCallbacks {
  readonly onRejectedTransaction?: (reason: string) => void;
  readonly isAllowedLegacyMeta?: (tr: Transaction) => boolean;
}

/**
 * ProseMirror `filterTransaction` physical write gate.
 * Rejects any document-mutating transaction that does not originate from:
 *   (a) TCB-sealed `KERNEL_WRITE_PLAN_TOKEN` (`dispatchPinnedCompletion` / `sealKernelTransaction`),
 *   (b) Authorized Yjs remote CRDT sync (`y-sync$`),
 *   (c) Verified browser-native editing (`uiEvent` / `paste` / `composition` / ProseMirror input).
 */
export function createTcbInputGuardPlugin(callbacks: TcbGuardCallbacks = {}): Plugin {
  return new Plugin({
    key: tcbInputGuardPluginKey,
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      // 1. Sealed TCB kernel WritePlan
      if (tr.getMeta(kernelWritePlanMetaKey) === KERNEL_WRITE_PLAN_TOKEN) return true;
      // 2. Authorized Yjs CRDT synchronization transaction
      if (tr.getMeta("y-sync$") !== undefined) return true;
      // 3. Browser-native ProseMirror editing events (typing, paste, cut, drop, IME, keymap)
      const uiEvent = tr.getMeta("uiEvent");
      if (uiEvent === "input" || uiEvent === "paste" || uiEvent === "cut" || uiEvent === "drop") {
        return true;
      }
      if (tr.getMeta("paste") === true || tr.getMeta("composition") !== undefined) {
        return true;
      }
      // 4. Optional explicit transitional bridge hook (strictly controlled inside live-block-editor)
      if (callbacks.isAllowedLegacyMeta?.(tr) === true) {
        return true;
      }
      callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
      return false;
    },
  });
}

/**
 * Execute a validated 4-part `LiveTokenPin` completion inside TCB, attaching the
 * private `KERNEL_WRITE_PLAN_SYM` so only narrow pinned replacements pass.
 */
export function dispatchPinnedCompletion(
  view: EditorView,
  pin: LiveTokenPinInput,
  candidateReplacement: string,
): PinnedCompletionPlan {
  if (view.isDestroyed) {
    return {
      allowed: false,
      verdict: "reject_deleted_item",
      replaceFrom: 0,
      replaceTo: 0,
      insertText: "",
    };
  }
  const docSize = view.state.doc.content.size;
  const safeFrom = Math.max(0, Math.min(pin.startPos, docSize));
  const safeTo = Math.max(0, Math.min(pin.endPos, docSize));
  const currentSlice =
    safeFrom < safeTo ? view.state.doc.textBetween(safeFrom, safeTo, "\n", "\n") : "";
  const plan = planPinnedCompletion(
    { ...pin, startPos: safeFrom, endPos: safeTo },
    currentSlice,
    candidateReplacement,
  );
  if (!plan.allowed) return plan;

  const tr = view.state.tr
    .insertText(plan.insertText, plan.replaceFrom, plan.replaceTo)
    .setMeta(kernelWritePlanMetaKey, KERNEL_WRITE_PLAN_TOKEN)
    .setMeta("liveBlockPinnedCompletion", true);
  const caretPos = Math.min(plan.replaceFrom + plan.insertText.length, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(caretPos)));
  view.dispatch(tr);
  return plan;
}

/**
 * Seal a TCB-authorized ProseMirror transaction (e.g., trusted keyboard shortcut or
 * explicitly validated TCB operation). Never exported to non-TCB view/projection modules.
 */
export function sealKernelTransaction(tr: Transaction): Transaction {
  return tr.setMeta(kernelWritePlanMetaKey, KERNEL_WRITE_PLAN_TOKEN);
}

// ============================================================================
// Capture-Phase Trusted DOM Envelope + Pure IME & Tamper Reconciliation Shell
// ============================================================================

export interface TrustedDomEnvelope {
  readonly inputType: string;
  readonly data: string | null;
  readonly preEditText: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface DomBridgeCallbacks {
  readonly readAuthoritativeText: () => string;
  readonly applyTrustedInsert: (from: number, to: number, text: string) => void;
  readonly applyHistoryIntent: (direction: "undo" | "redo") => void;
  readonly reconcileDomFromAuthoritative: (authoritativeText: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly onImeEffect?: (effect: ImeEffect) => void;
}

export interface DomEnvelopeController {
  readonly getImeState: () => ImeEnvelopeState;
  readonly verifyDomBatchOrRecover: (observedDomText: string) => {
    readonly accepted: boolean;
    readonly tampered: boolean;
    readonly resultingText: string;
  };
  readonly destroy: () => void;
}

/**
 * Thin imperative DOM adapter: captures browser events on `dom`, delegates EVERY
 * decision to the pure reducer `reduceImeEnvelope`, and detects mid-input DOM
 * tampering so rogue DOM mutations never enter `NativeInput` while real user
 * keystrokes/IME text remain preserved.
 */
export function attachTcbDomInputEnvelope(
  dom: HTMLElement,
  callbacks: DomBridgeCallbacks,
): DomEnvelopeController {
  let imeState: ImeEnvelopeState = createInitialImeEnvelopeState();
  let lastTrustedEnvelope: TrustedDomEnvelope | null = null;

  function runEffects(effects: readonly ImeEffect[]) {
    for (const effect of effects) {
      if (effect.kind === "emit_authored_insert") {
        callbacks.applyTrustedInsert(effect.from, effect.to, effect.text);
      } else if (effect.kind === "emit_history_intent") {
        callbacks.applyHistoryIntent(effect.direction);
      }
      callbacks.onImeEffect?.(effect);
    }
  }

  function currentSelectionOffsets(): { from: number; to: number } {
    const text = callbacks.readAuthoritativeText();
    const sel = dom.ownerDocument?.defaultView?.getSelection?.();
    if (!sel || sel.rangeCount === 0) return { from: text.length, to: text.length };
    const range = sel.getRangeAt(0);
    if (!dom.contains(range.startContainer)) return { from: text.length, to: text.length };
    const pre = dom.ownerDocument.createRange();
    pre.selectNodeContents(dom);
    pre.setEnd(range.startContainer, range.startOffset);
    const from = Math.min(pre.toString().length, text.length);
    const preEnd = dom.ownerDocument.createRange();
    preEnd.selectNodeContents(dom);
    preEnd.setEnd(range.endContainer, range.endOffset);
    const to = Math.min(preEnd.toString().length, text.length);
    return { from: Math.min(from, to), to: Math.max(from, to) };
  }

  const onCompositionStart = (e: CompositionEvent) => {
    const sel = currentSelectionOffsets();
    const res = reduceImeEnvelope(imeState, {
      kind: "composition_start",
      isTrusted: e.isTrusted,
      isComposing: true,
      data: e.data ?? "",
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    imeState = res.next;
    runEffects(res.effects);
  };

  const onCompositionUpdate = (e: CompositionEvent) => {
    const sel = currentSelectionOffsets();
    const text = e.data ?? "";
    const kind = text.length === 0 ? "composition_cancel" : "composition_update";
    const res = reduceImeEnvelope(imeState, {
      kind,
      isTrusted: e.isTrusted,
      isComposing: text.length > 0,
      data: text,
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    imeState = res.next;
    runEffects(res.effects);
  };

  const onCompositionEnd = (e: CompositionEvent) => {
    const sel = currentSelectionOffsets();
    const text = e.data ?? "";
    const kind = text.length === 0 ? "composition_cancel" : "composition_end";
    const res = reduceImeEnvelope(imeState, {
      kind,
      isTrusted: e.isTrusted,
      isComposing: false,
      data: text,
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    imeState = res.next;
    runEffects(res.effects);
  };

  const onBeforeInput = (e: InputEvent) => {
    const authText = callbacks.readAuthoritativeText();
    // If DOM already drifted from authoritative text outside a trusted edit while idle,
    // purge the untrusted DOM tamper BEFORE recording the new user input.
    if (imeState.core.phase === "idle" && (dom.textContent ?? "") !== authText) {
      callbacks.onTamperRejected?.({ expected: authText, observed: dom.textContent ?? "" });
      callbacks.reconcileDomFromAuthoritative(authText);
    }

    if (!e.isTrusted) return;

    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      if (e.cancelable) e.preventDefault();
      const res = reduceImeEnvelope(imeState, {
        kind: "history_intent",
        isTrusted: true,
        isComposing: false,
        data: null,
        targetFrom: 0,
        targetTo: 0,
        historyDirection: e.inputType === "historyUndo" ? "undo" : "redo",
      });
      imeState = res.next;
      runEffects(res.effects);
      return;
    }

    const sel = currentSelectionOffsets();
    if (e.inputType === "insertCompositionText" || e.inputType === "deleteCompositionText") {
      const data = e.data ?? "";
      const kind =
        e.inputType === "deleteCompositionText" || data.length === 0
          ? "composition_cancel"
          : "composition_update";
      const res = reduceImeEnvelope(imeState, {
        kind,
        isTrusted: true,
        isComposing: e.isComposing,
        data,
        targetFrom: sel.from,
        targetTo: sel.to,
      });
      imeState = res.next;
      runEffects(res.effects);
      return;
    }

    // Independent trusted non-composing input confirms any pending UncertainCandidate first.
    if (!e.isComposing && imeState.core.phase === "uncertain_candidate") {
      const confirmRes = reduceImeEnvelope(imeState, {
        kind: "independent_trusted_confirm",
        isTrusted: true,
        isComposing: false,
        data: e.data,
        targetFrom: sel.from,
        targetTo: sel.to,
      });
      imeState = confirmRes.next;
      runEffects(confirmRes.effects);
    }

    lastTrustedEnvelope = {
      inputType: e.inputType,
      data: e.data,
      preEditText: callbacks.readAuthoritativeText(),
      selectionStart: sel.from,
      selectionEnd: sel.to,
    };
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.isTrusted) return;
    if (e.key === "Tab") {
      const g = reduceImeEnvelope(imeState, {
        kind: "user_focus_leave_gesture",
        isTrusted: true,
        isComposing: e.isComposing,
        data: null,
        targetFrom: 0,
        targetTo: 0,
      });
      imeState = g.next;
    }
    if (!e.isComposing && imeState.core.phase === "uncertain_candidate") {
      const sel = currentSelectionOffsets();
      const res = reduceImeEnvelope(imeState, {
        kind: "independent_trusted_confirm",
        isTrusted: true,
        isComposing: false,
        data: null,
        targetFrom: sel.from,
        targetTo: sel.to,
      });
      imeState = res.next;
      runEffects(res.effects);
    }
  };

  const onDocumentPointerDown = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    const target = e.target as Node | null;
    if (target && !dom.contains(target)) {
      const g = reduceImeEnvelope(imeState, {
        kind: "user_focus_leave_gesture",
        isTrusted: true,
        isComposing: false,
        data: null,
        targetFrom: 0,
        targetTo: 0,
      });
      imeState = g.next;
    }
  };

  const onBlur = (e: FocusEvent) => {
    const sel = currentSelectionOffsets();
    const res = reduceImeEnvelope(imeState, {
      kind: "blur",
      isTrusted: e.isTrusted,
      isComposing: false,
      data: null,
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    imeState = res.next;
    runEffects(res.effects);
  };

  dom.addEventListener("compositionstart", onCompositionStart, true);
  dom.addEventListener("compositionupdate", onCompositionUpdate, true);
  dom.addEventListener("compositionend", onCompositionEnd, true);
  dom.addEventListener("beforeinput", onBeforeInput, true);
  dom.addEventListener("keydown", onKeyDown, true);
  dom.addEventListener("blur", onBlur, true);
  dom.ownerDocument?.addEventListener("pointerdown", onDocumentPointerDown, true);

  return {
    getImeState: () => imeState,
    verifyDomBatchOrRecover(observedDomText: string) {
      const env = lastTrustedEnvelope;
      lastTrustedEnvelope = null;
      const authText = callbacks.readAuthoritativeText();

      if (!env) {
        if (observedDomText !== authText) {
          callbacks.onTamperRejected?.({ expected: authText, observed: observedDomText });
          callbacks.reconcileDomFromAuthoritative(authText);
          return { accepted: false, tampered: true, resultingText: authText };
        }
        return { accepted: true, tampered: false, resultingText: authText };
      }

      const insertStr = env.data ?? "";
      const expectedText =
        env.preEditText.slice(0, env.selectionStart)
        + insertStr
        + env.preEditText.slice(env.selectionEnd);

      if (observedDomText === expectedText) {
        callbacks.applyTrustedInsert(env.selectionStart, env.selectionEnd, insertStr);
        return { accepted: true, tampered: false, resultingText: expectedText };
      }

      // DOM batch was polluted during the real input turn (e.g., stale completion/script
      // mutated DOM nodes before DOMObserver flushed): reject the polluted batch,
      // preserve the user's real trusted beforeinput payload, and restore DOM from kernel!
      callbacks.onTamperRejected?.({ expected: expectedText, observed: observedDomText });
      callbacks.applyTrustedInsert(env.selectionStart, env.selectionEnd, insertStr);
      callbacks.reconcileDomFromAuthoritative(expectedText);
      return { accepted: false, tampered: true, resultingText: expectedText };
    },
    destroy() {
      dom.removeEventListener("compositionstart", onCompositionStart, true);
      dom.removeEventListener("compositionupdate", onCompositionUpdate, true);
      dom.removeEventListener("compositionend", onCompositionEnd, true);
      dom.removeEventListener("beforeinput", onBeforeInput, true);
      dom.removeEventListener("keydown", onKeyDown, true);
      dom.removeEventListener("blur", onBlur, true);
      dom.ownerDocument?.removeEventListener("pointerdown", onDocumentPointerDown, true);
    },
  };
}
