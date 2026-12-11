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
import { Plugin, PluginKey, TextSelection, type Command, type Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { ySyncPluginKey, yUndoPluginKey } from "y-prosemirror";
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
// forge this private Symbol token to pass `filterTransaction` or claim input application.
const KERNEL_WRITE_PLAN_TOKEN = Symbol("xmatrix.tcb.kernelWritePlan");
const kernelWritePlanMetaKey = new PluginKey<typeof KERNEL_WRITE_PLAN_TOKEN>("xmatrix.tcb.kernelWritePlan");

export interface TcbInputIdentity {
  readonly txToken?: number;
  readonly imeSessionId?: number;
  readonly imeUpdateSeq?: number;
}

interface TcbInputIdentityMeta extends TcbInputIdentity {
  readonly seal: typeof KERNEL_WRITE_PLAN_TOKEN;
}

const tcbInputIdentityMetaKey = new PluginKey<TcbInputIdentityMeta>("xmatrix.tcb.inputIdentity");

interface DomActiveInputTracker {
  readonly getPendingInsertToken: () => number | null;
  readonly getActiveImeSession: () => {
    readonly sessionId: number;
    readonly updateSeq: number;
    readonly txToken: number | null;
  } | null;
}

const domInputTrackers = new WeakMap<HTMLElement, DomActiveInputTracker>();

export const tcbInputGuardPluginKey = new PluginKey("xmatrixTcbInputGuard");

export interface PinnedTokenAnchor {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly expectedTriggerText: string;
  readonly itemDeleted: boolean;
  readonly firstItemMatches: boolean;
}

type TokenPinMeta =
  | { readonly kind: "pin"; readonly from: number; readonly to: number; readonly expectedTriggerText: string }
  | { readonly kind: "clear" };

export const tcbTokenPinPluginKey = new PluginKey<PinnedTokenAnchor | null>("xmatrixTcbTokenPin");

let nextTokenPinSeq = 1;

/**
 * ProseMirror plugin maintaining a live transaction-mapped `LiveTokenPin` anchor.
 * Tracks every document mutation via `tr.mapping.mapResult` so:
 *   - Deleting the pinned trigger token sets `itemDeleted = true, firstItemMatches = false`
 *     (even if another identical trigger text exists elsewhere or collapses to `0..0`).
 *   - Prepending an identical trigger token before the pinned token shifts the pin to the
 *     ORIGINAL token span rather than hijacking the newly prepended token.
 */
export function createTcbTokenPinPlugin(): Plugin<PinnedTokenAnchor | null> {
  return new Plugin<PinnedTokenAnchor | null>({
    key: tcbTokenPinPluginKey,
    state: {
      init: () => null,
      apply(tr, prev) {
        const meta = tr.getMeta(tcbTokenPinPluginKey) as TokenPinMeta | undefined;
        if (meta?.kind === "clear") return null;
        if (meta?.kind === "pin") {
          return {
            id: nextTokenPinSeq++,
            from: meta.from,
            to: meta.to,
            expectedTriggerText: meta.expectedTriggerText,
            itemDeleted: false,
            firstItemMatches: true,
          };
        }
        if (!prev || !tr.docChanged) return prev;
        if (prev.itemDeleted) return prev;

        const startRes = tr.mapping.mapResult(prev.from, 1);
        const endRes = tr.mapping.mapResult(prev.to, -1);
        const firstCharEndRes = tr.mapping.mapResult(Math.min(prev.from + 1, prev.to), -1);
        const collapsedOrDeleted =
          startRes.deleted
          || endRes.deleted
          || firstCharEndRes.deleted
          || startRes.pos >= endRes.pos
          || startRes.pos >= firstCharEndRes.pos;

        if (collapsedOrDeleted) {
          return {
            ...prev,
            from: Math.max(0, startRes.pos),
            to: Math.max(0, endRes.pos),
            itemDeleted: true,
            firstItemMatches: false,
          };
        }

        // Verify the first character at the mapped token start still matches the pinned trigger's first character.
        const firstCharNow = tr.doc.textBetween(startRes.pos, Math.min(startRes.pos + 1, tr.doc.content.size), "\n", "\n");
        const firstCharMatches = firstCharNow === prev.expectedTriggerText.slice(0, 1);
        return {
          ...prev,
          from: startRes.pos,
          to: endRes.pos,
          itemDeleted: false,
          firstItemMatches: prev.firstItemMatches && firstCharMatches,
        };
      },
    },
  });
}

export function pinTokenAnchor(
  view: EditorView,
  from: number,
  to: number,
  expectedTriggerText: string,
): void {
  if (view.isDestroyed) return;
  const meta: TokenPinMeta = { kind: "pin", from, to, expectedTriggerText };
  view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, meta));
}

export function clearTokenAnchor(view: EditorView): void {
  if (view.isDestroyed) return;
  const meta: TokenPinMeta = { kind: "clear" };
  view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, meta));
}

export function readLiveTokenPin(view: EditorView): LiveTokenPinInput | null {
  if (view.isDestroyed) return null;
  const anchor = tcbTokenPinPluginKey.getState(view.state);
  if (!anchor) return null;
  return {
    itemDeleted: anchor.itemDeleted,
    startPos: anchor.from,
    endPos: anchor.to,
    firstItemMatches: anchor.firstItemMatches,
    expectedTriggerText: anchor.expectedTriggerText,
  };
}

/**
 * Execute a completion strictly from the live transaction-mapped `LiveTokenPin`
 * stored in ProseMirror plugin state (zero caller-supplied constant liveness flags).
 */
export function dispatchPinnedCompletionFromLiveAnchor(
  view: EditorView,
  candidateReplacement: string,
): PinnedCompletionPlan {
  const livePin = readLiveTokenPin(view);
  if (!livePin) {
    return {
      allowed: false,
      verdict: "reject_deleted_item",
      replaceFrom: 0,
      replaceTo: 0,
      insertText: "",
    };
  }
  const result = dispatchPinnedCompletion(view, livePin, candidateReplacement);
  clearTokenAnchor(view);
  return result;
}

/**
 * Wrap ProseMirror keymap commands so authorized keyboard actions seal their
 * transactions with the private `KERNEL_WRITE_PLAN_TOKEN`.
 */
export function sealKeymapCommands(
  bindings: Record<string, Command>,
): Record<string, Command> {
  const sealed: Record<string, Command> = {};
  for (const [key, cmd] of Object.entries(bindings)) {
    sealed[key] = (state, dispatch, view) =>
      cmd(
        state,
        dispatch ? (tr) => dispatch(sealKernelTransaction(tr)) : undefined,
        view,
      );
  }
  return sealed;
}

/**
 * Exact conversion from a flat `doc.textContent` character offset to a valid
 * ProseMirror document position inside the owning text/paragraph node (never
 * landing on inter-paragraph structural boundaries like pos 5 between `<p>abc</p>`
 * and `<p>xyz</p>`).
 */
export function proseMirrorPosOfFlatTextOffset(
  doc: PmNode,
  flatOffset: number,
  preferAfterBoundary = false,
): number {
  const target = Math.max(0, flatOffset);
  let acc = 0;
  let resolved: number | null = null;
  let lastTextEndPos: number | null = null;

  doc.descendants((node, pos) => {
    if (resolved !== null) return false;
    if (node.isText && node.text) {
      const len = node.text.length;
      if (target < acc + len || (target === acc + len && !preferAfterBoundary)) {
        resolved = pos + (target - acc);
        return false;
      }
      acc += len;
      lastTextEndPos = pos + len;
      return false;
    }
    return true;
  });

  if (resolved !== null) return resolved;
  if (lastTextEndPos !== null) return lastTextEndPos;
  return Math.min(1, doc.content.size);
}

/**
 * Exact inverse of `proseMirrorPosOfFlatTextOffset`: maps a ProseMirror position
 * to its flat `doc.textContent` character offset across multi-paragraph docs.
 */
export function flatTextOffsetOfProseMirrorPos(doc: PmNode, pmPos: number): number {
  const clamped = Math.max(0, Math.min(pmPos, doc.content.size));
  let acc = 0;
  doc.nodesBetween(0, clamped, (node, pos) => {
    if (node.isText && node.text) {
      const start = pos;
      const end = pos + node.text.length;
      if (clamped >= end) {
        acc += node.text.length;
      } else if (clamped > start) {
        acc += clamped - start;
      }
      return false;
    }
    return true;
  });
  return acc;
}

export interface TcbGuardCallbacks {
  readonly onRejectedTransaction?: (reason: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly isAllowedLegacyMeta?: (tr: Transaction) => boolean;
}

interface PendingTrustedNativeInput {
  readonly inputType: string;
  readonly data: string | null;
  readonly preEditText: string;
  readonly selFrom: number;
  readonly selTo: number;
}

/**
 * ProseMirror `filterTransaction` + `handleTextInput` physical write gate.
 * Rejects any document-mutating transaction — EVEN if it forges plain string metadata
 * like `.setMeta("uiEvent", "input")` or `.setMeta("paste", true)` — unless it originates from:
 *   (a) TCB-sealed private Symbol token `KERNEL_WRITE_PLAN_TOKEN`,
 *   (b) Real `ySyncPluginKey` / `yUndoPluginKey` CRDT sync/undo transaction, OR
 *   (c) Real browser `isTrusted === true` native editing verified against the captured
 *       `beforeinput` envelope (preserving normal character typing like `prefix` -> `prefixX`
 *       and native Backspace/Paste/IME while rejecting rogue/forged transactions and
 *       purging mid-input DOM tampering).
 */
export function createTcbInputGuardPlugin(callbacks: TcbGuardCallbacks = {}): Plugin {
  let pendingTrusted: PendingTrustedNativeInput | null = null;
  let trustedSyncEventDepth = 0;
  let activeView: EditorView | null = null;

  const consumePendingOnMicrotask = () => {
    Promise.resolve().then(() => {
      if (trustedSyncEventDepth === 0) {
        pendingTrusted = null;
      }
    });
  };

  const onBeforeInput = (event: Event) => {
    if (!event.isTrusted) return;
    const ie = event as InputEvent;
    const view = activeView;
    pendingTrusted = {
      inputType: ie.inputType ?? "insertText",
      data: ie.data ?? null,
      preEditText: view && !view.isDestroyed ? view.state.doc.textContent : "",
      selFrom: view && !view.isDestroyed ? view.state.selection.from : 1,
      selTo: view && !view.isDestroyed ? view.state.selection.to : 1,
    };
    consumePendingOnMicrotask();
  };

  const onTrustedEvent = (event: Event) => {
    if (!event.isTrusted) return;
    if (!pendingTrusted) {
      const view = activeView;
      pendingTrusted = {
        inputType: event.type,
        data: "data" in event && typeof (event as InputEvent).data === "string"
          ? (event as InputEvent).data
          : null,
        preEditText: view && !view.isDestroyed ? view.state.doc.textContent : "",
        selFrom: view && !view.isDestroyed ? view.state.selection.from : 1,
        selTo: view && !view.isDestroyed ? view.state.selection.to : 1,
      };
    }
    consumePendingOnMicrotask();
  };

  return new Plugin({
    key: tcbInputGuardPluginKey,
    view(editorView) {
      activeView = editorView;
      const dom = editorView.dom;
      dom.addEventListener("beforeinput", onBeforeInput, true);
      const otherNativeEvents = [
        "input",
        "paste",
        "cut",
        "drop",
        "keydown",
        "compositionupdate",
        "compositionend",
      ] as const;
      for (const evt of otherNativeEvents) {
        dom.addEventListener(evt, onTrustedEvent, true);
      }
      return {
        destroy() {
          activeView = null;
          pendingTrusted = null;
          trustedSyncEventDepth = 0;
          dom.removeEventListener("beforeinput", onBeforeInput, true);
          for (const evt of otherNativeEvents) {
            dom.removeEventListener(evt, onTrustedEvent, true);
          }
        },
      };
    },
    props: {
      handleDOMEvents: {
        keydown(_view, event) {
          if (event.isTrusted) {
            trustedSyncEventDepth += 1;
            Promise.resolve().then(() => {
              trustedSyncEventDepth = Math.max(0, trustedSyncEventDepth - 1);
            });
          }
          return false;
        },
      },
      handleTextInput(view, _from, _to, text, deflt) {
        const trusted = pendingTrusted;
        if (!trusted) {
          callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
          return true;
        }
        pendingTrusted = null;
        const tracker = domInputTrackers.get(view.dom);
        const resolveIdentity = (tr?: Transaction): TcbInputIdentity | undefined => {
          if (!tracker) return undefined;
          const isComp = tr?.getMeta("composition") !== undefined || trusted.inputType === "insertCompositionText";
          if (isComp) {
            const activeIme = tracker.getActiveImeSession();
            if (activeIme) {
              return {
                imeSessionId: activeIme.sessionId,
                imeUpdateSeq: activeIme.updateSeq,
                ...(activeIme.txToken !== null ? { txToken: activeIme.txToken } : {}),
              };
            }
            return undefined;
          }
          const pendingToken = tracker.getPendingInsertToken();
          return pendingToken !== null ? { txToken: pendingToken } : undefined;
        };
        // Verify DOMObserver text against the captured trusted `beforeinput` envelope
        // when `beforeinput` carried explicit `insertText` data: if rogue JS tampered with
        // the DOM during the real input turn, reject the tampered batch and apply ONLY
        // the user's real trusted keystroke!
        if (
          trusted.inputType === "insertText"
          && trusted.data !== null
          && text !== trusted.data
        ) {
          callbacks.onTamperRejected?.({ expected: trusted.data, observed: text });
          const safeFrom = Math.max(0, Math.min(trusted.selFrom, view.state.doc.content.size));
          const safeTo = Math.max(safeFrom, Math.min(trusted.selTo, view.state.doc.content.size));
          const cleanTr = sealKernelTransaction(
            view.state.tr.insertText(trusted.data, safeFrom, safeTo),
            resolveIdentity(),
          );
          view.dispatch(cleanTr);
          return true;
        }
        const defaultTr = deflt();
        view.dispatch(sealKernelTransaction(defaultTr, resolveIdentity(defaultTr)));
        return true;
      },
    },
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      // 1. Unforgeable TCB private Symbol token (`KERNEL_WRITE_PLAN_TOKEN`)
      if (tr.getMeta(kernelWritePlanMetaKey) === KERNEL_WRITE_PLAN_TOKEN) return true;
      // 2. Authorized Yjs CRDT synchronization or Yjs undo/redo via imported PluginKey objects
      const ySyncMeta = tr.getMeta(ySyncPluginKey);
      if (ySyncMeta && typeof ySyncMeta === "object" && "isChangeOrigin" in ySyncMeta) {
        if (pendingTrusted && tr.docs.length > 0) {
          const nextSelFrom = tr.mapping.map(pendingTrusted.selFrom, 1);
          const nextSelTo = Math.max(nextSelFrom, tr.mapping.map(pendingTrusted.selTo, -1));
          pendingTrusted = {
            ...pendingTrusted,
            preEditText: tr.doc.textContent,
            selFrom: nextSelFrom,
            selTo: nextSelTo,
          };
        }
        return true;
      }
      const yUndoMeta = tr.getMeta(yUndoPluginKey);
      if (yUndoMeta !== undefined) return true;
      // 3. Real browser-native editing (Backspace/Delete/Paste/Cut/Drop/IME/DOMObserver flush)
      //    ONLY while a real `isTrusted === true` native browser event was captured on `view.dom`.
      //    Forged `.setMeta("uiEvent", "input")` / `.setMeta("paste", true)` without a real
      //    trusted browser event has `pendingTrusted === null` and is REJECTED!
      if (pendingTrusted !== null || trustedSyncEventDepth > 0) {
        const trusted = pendingTrusted;
        const tracker = activeView ? domInputTrackers.get(activeView.dom) : undefined;
        // Guard against mid-input DOM tamper on non-handleTextInput DOMObserver flushes
        // (e.g., if rogue script replaced paragraph text during an insertText turn).
        if (trusted && trusted.inputType === "insertText" && trusted.data !== null && activeView && !activeView.isDestroyed) {
          const flatFrom = flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selFrom);
          const flatTo = flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selTo);
          const expected =
            trusted.preEditText.slice(0, flatFrom)
            + trusted.data
            + trusted.preEditText.slice(flatTo);
          if (tr.doc.textContent !== expected) {
            callbacks.onTamperRejected?.({ expected, observed: tr.doc.textContent });
            const pendingToken = tracker?.getPendingInsertToken() ?? undefined;
            pendingTrusted = null;
            const viewRef = activeView;
            const safeFrom = Math.max(0, Math.min(trusted.selFrom, viewRef.state.doc.content.size));
            const safeTo = Math.max(safeFrom, Math.min(trusted.selTo, viewRef.state.doc.content.size));
            queueMicrotask(() => {
              if (!viewRef.isDestroyed) {
                viewRef.dispatch(
                  sealKernelTransaction(
                    viewRef.state.tr.insertText(trusted.data ?? "", safeFrom, safeTo),
                    pendingToken !== undefined ? { txToken: pendingToken } : undefined,
                  ),
                );
              }
            });
            return false;
          }
        }
        // Tag this verified native browser transaction with the exact active input / IME
        // session identity so `markTransactionApplied(tr)` NEVER mistakes unrelated
        // transactions for confirmation of local input or IME candidates.
        if (tracker) {
          const isComp = tr.getMeta("composition") !== undefined || trusted?.inputType === "insertCompositionText";
          if (isComp) {
            const activeIme = tracker.getActiveImeSession();
            if (activeIme) {
              tr.setMeta(tcbInputIdentityMetaKey, {
                seal: KERNEL_WRITE_PLAN_TOKEN,
                imeSessionId: activeIme.sessionId,
                imeUpdateSeq: activeIme.updateSeq,
                ...(activeIme.txToken !== null ? { txToken: activeIme.txToken } : {}),
              });
            }
          } else if (
            trusted
            && (trusted.inputType === "insertText"
              || trusted.inputType === "insertReplacementText"
              || trusted.inputType === "insertFromPaste")
          ) {
            const pendingToken = tracker.getPendingInsertToken();
            if (pendingToken !== null) {
              tr.setMeta(tcbInputIdentityMetaKey, {
                seal: KERNEL_WRITE_PLAN_TOKEN,
                txToken: pendingToken,
              });
            }
          }
        }
        pendingTrusted = null;
        return true;
      }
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
 * explicitly validated TCB operation), optionally carrying an unforgeable local input
 * or IME session identity. Never exported to non-TCB view/projection modules.
 */
export function sealKernelTransaction(tr: Transaction, identity?: TcbInputIdentity): Transaction {
  tr.setMeta(kernelWritePlanMetaKey, KERNEL_WRITE_PLAN_TOKEN);
  if (identity) {
    tr.setMeta(tcbInputIdentityMetaKey, {
      seal: KERNEL_WRITE_PLAN_TOKEN,
      ...identity,
    });
  }
  return tr;
}

// ============================================================================
// Capture-Phase Trusted DOM Envelope + Pure IME & Tamper Reconciliation Shell
// ============================================================================

export interface TrustedDomEnvelope {
  readonly txToken: number;
  readonly inputType: string;
  readonly data: string | null;
  readonly preEditText: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface DomBridgeCallbacks {
  readonly readAuthoritativeText: () => string;
  readonly applyTrustedInsert: (from: number, to: number, text: string, txToken: number) => void;
  readonly applyHistoryIntent: (direction: "undo" | "redo") => void;
  readonly reconcileDomFromAuthoritative: (authoritativeText: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly onImeEffect?: (effect: ImeEffect) => void;
}

export interface DomEnvelopeController {
  readonly getImeState: () => ImeEnvelopeState;
  readonly getPendingInputIdentity: () => TcbInputIdentity | null;
  readonly markTransactionApplied: (tr: Transaction) => void;
  readonly isTransactionApplied: (txToken: number) => boolean;
  readonly verifyDomBatchOrRecover: (observedDomText: string) => {
    readonly accepted: boolean;
    readonly tampered: boolean;
    readonly resultingText: string;
  };
  readonly destroy: () => void;
}

let nextDomTxToken = 1;

/**
 * Thin imperative DOM adapter: captures browser events on `dom`, delegates EVERY
 * decision to the pure reducer `reduceImeEnvelope`, tracks exact transaction-level
 * application tokens (`txToken`) and IME session update sequences (`imeSessionId`,
 * `imeUpdateSeq`) for idempotent dedup (never peeking at adjacent characters), and
 * detects mid-input DOM tampering so rogue DOM mutations never enter `NativeInput`
 * while real user keystrokes/IME text remain preserved.
 */
export function attachTcbDomInputEnvelope(
  dom: HTMLElement,
  callbacks: DomBridgeCallbacks,
): DomEnvelopeController {
  let imeState: ImeEnvelopeState = createInitialImeEnvelopeState();
  let lastTrustedEnvelope: TrustedDomEnvelope | null = null;
  let lastImeSessionTxToken: number | null = null;
  let imeCandidateUpdateSeq = 0;
  const appliedTxTokens = new Set<number>();
  const imeAppliedUpdateSeqBySession = new Map<number, number>();

  function recordAppliedToken(txToken: number) {
    appliedTxTokens.add(txToken);
    if (appliedTxTokens.size > 128) {
      const oldest = appliedTxTokens.values().next().value;
      if (oldest !== undefined) appliedTxTokens.delete(oldest);
    }
  }

  function applyInsertOnce(from: number, to: number, text: string, txToken: number) {
    if (appliedTxTokens.has(txToken)) return;
    recordAppliedToken(txToken);
    callbacks.applyTrustedInsert(from, to, text, txToken);
  }

  function transitionImeState(nextState: ImeEnvelopeState) {
    const prevSessionId = imeState.core.sessionId;
    const prevCandidate = imeState.candidateText;
    imeState = nextState;
    if (imeState.core.phase === "idle") {
      imeCandidateUpdateSeq = 0;
      return;
    }
    if (imeState.core.sessionId !== prevSessionId) {
      imeCandidateUpdateSeq = imeState.candidateText.length > 0 ? 1 : 0;
      if (lastImeSessionTxToken === null) {
        lastImeSessionTxToken = nextDomTxToken++;
      }
      return;
    }
    if (imeState.candidateText.length > 0 && imeState.candidateText !== prevCandidate) {
      imeCandidateUpdateSeq += 1;
    }
  }

  function runEffects(effects: readonly ImeEffect[]) {
    for (const effect of effects) {
      if (effect.kind === "emit_authored_insert") {
        const txToken = lastImeSessionTxToken ?? nextDomTxToken++;
        lastImeSessionTxToken = null;
        // Deduplicate ONLY when a real ProseMirror transaction carrying our unforgeable
        // `(imeSessionId, imeUpdateSeq)` identity already wrote this exact candidate update
        // into `EditorState` — NEVER by inspecting adjacent text characters!
        const appliedSeq = imeAppliedUpdateSeqBySession.get(effect.sessionId);
        const alreadyAppliedExactCandidate =
          appliedSeq !== undefined && appliedSeq > 0 && appliedSeq === imeCandidateUpdateSeq;
        if (!alreadyAppliedExactCandidate) {
          applyInsertOnce(effect.from, effect.to, effect.text, txToken);
        } else {
          recordAppliedToken(txToken);
        }
      } else if (effect.kind === "emit_history_intent") {
        callbacks.applyHistoryIntent(effect.direction);
      }
      callbacks.onImeEffect?.(effect);
    }
  }

  domInputTrackers.set(dom, {
    getPendingInsertToken: () => (lastTrustedEnvelope ? lastTrustedEnvelope.txToken : null),
    getActiveImeSession: () => {
      if (imeState.core.phase !== "composing" && imeState.core.phase !== "uncertain_candidate") {
        return null;
      }
      return {
        sessionId: imeState.core.sessionId,
        updateSeq: imeCandidateUpdateSeq,
        txToken: lastImeSessionTxToken,
      };
    },
  });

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
    if (e.isTrusted) {
      lastImeSessionTxToken = nextDomTxToken++;
    }
    const sel = currentSelectionOffsets();
    const res = reduceImeEnvelope(imeState, {
      kind: "composition_start",
      isTrusted: e.isTrusted,
      isComposing: true,
      data: e.data ?? "",
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    transitionImeState(res.next);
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
    transitionImeState(res.next);
    runEffects(res.effects);
  };

  const onCompositionEnd = (e: CompositionEvent) => {
    const sel = currentSelectionOffsets();
    const text = e.data ?? "";
    const kind = text.length === 0 ? "composition_cancel" : "composition_end";
    if (kind === "composition_end" && text.length > 0 && text !== imeState.candidateText) {
      imeCandidateUpdateSeq += 1;
    }
    const res = reduceImeEnvelope(imeState, {
      kind,
      isTrusted: e.isTrusted,
      isComposing: false,
      data: text,
      targetFrom: sel.from,
      targetTo: sel.to,
    });
    runEffects(res.effects);
    transitionImeState(res.next);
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
      lastTrustedEnvelope = null;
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
      runEffects(res.effects);
      transitionImeState(res.next);
      return;
    }

    const sel = currentSelectionOffsets();
    if (e.inputType === "insertCompositionText" || e.inputType === "deleteCompositionText") {
      lastTrustedEnvelope = null;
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
      transitionImeState(res.next);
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
      runEffects(confirmRes.effects);
      transitionImeState(confirmRes.next);
    }

    if (e.inputType === "insertText" || e.inputType === "insertReplacementText" || e.inputType === "insertFromPaste") {
      const captured: TrustedDomEnvelope = {
        txToken: nextDomTxToken++,
        inputType: e.inputType,
        data: e.data,
        preEditText: callbacks.readAuthoritativeText(),
        selectionStart: sel.from,
        selectionEnd: sel.to,
      };
      lastTrustedEnvelope = captured;
    } else {
      // Non-insert native edits (deleteContentBackward, insertParagraph, etc.) supersede any prior insert envelope.
      lastTrustedEnvelope = null;
    }
  };

  const onInputSettled = () => {
    // Do NOT clear `lastTrustedEnvelope` merely because `input` fired or `readAuthoritativeText()`
    // changed (a concurrent remote CRDT edit could change `readAuthoritativeText()` in the same
    // tick!). Only a transaction carrying the matching `txToken` via `markTransactionApplied(tr)`
    // (or a subsequent trusted user edit/shortcut) may consume `lastTrustedEnvelope`.
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.isTrusted) return;
    // Any trusted shortcut (e.g. Mod-z Undo, Mod-Shift-z Redo, Backspace, Delete) invalidates any stale insert envelope.
    if (e.metaKey || e.ctrlKey || e.key === "Backspace" || e.key === "Delete" || e.key === "Escape") {
      lastTrustedEnvelope = null;
    }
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
      runEffects(res.effects);
      transitionImeState(res.next);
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
    runEffects(res.effects);
    transitionImeState(res.next);
  };

  dom.addEventListener("compositionstart", onCompositionStart, true);
  dom.addEventListener("compositionupdate", onCompositionUpdate, true);
  dom.addEventListener("compositionend", onCompositionEnd, true);
  dom.addEventListener("beforeinput", onBeforeInput, true);
  dom.addEventListener("input", onInputSettled, false);
  dom.addEventListener("keydown", onKeyDown, true);
  dom.addEventListener("blur", onBlur, true);
  dom.ownerDocument?.addEventListener("pointerdown", onDocumentPointerDown, true);

  return {
    getImeState: () => imeState,
    getPendingInputIdentity() {
      if (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate") {
        return {
          imeSessionId: imeState.core.sessionId,
          imeUpdateSeq: imeCandidateUpdateSeq,
          ...(lastImeSessionTxToken !== null ? { txToken: lastImeSessionTxToken } : {}),
        };
      }
      if (lastTrustedEnvelope) {
        return { txToken: lastTrustedEnvelope.txToken };
      }
      return null;
    },
    markTransactionApplied(tr: Transaction) {
      const idMeta = tr.getMeta(tcbInputIdentityMetaKey) as TcbInputIdentityMeta | undefined;
      if (!idMeta || idMeta.seal !== KERNEL_WRITE_PLAN_TOKEN) {
        // Unrelated transaction (concurrent remote Yjs CRDT edit, another local edit,
        // completion, undo, etc.): NEVER consume `lastTrustedEnvelope` or mark any IME
        // candidate as applied! Instead, rebase any pending local offsets through `tr.mapping`.
        if (tr.docChanged && tr.docs.length > 0) {
          const prevDoc = tr.docs[0];
          if (lastTrustedEnvelope) {
            const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, lastTrustedEnvelope.selectionStart);
            const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, lastTrustedEnvelope.selectionEnd);
            const newPmFrom = tr.mapping.map(oldPmFrom, 1);
            const newPmTo = Math.max(newPmFrom, tr.mapping.map(oldPmTo, -1));
            lastTrustedEnvelope = {
              ...lastTrustedEnvelope,
              preEditText: tr.doc.textContent,
              selectionStart: flatTextOffsetOfProseMirrorPos(tr.doc, newPmFrom),
              selectionEnd: flatTextOffsetOfProseMirrorPos(tr.doc, newPmTo),
            };
          }
          if (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate") {
            const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, imeState.targetFrom);
            const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, imeState.targetTo);
            const newPmFrom = tr.mapping.map(oldPmFrom, 1);
            const newPmTo = Math.max(newPmFrom, tr.mapping.map(oldPmTo, -1));
            imeState = {
              ...imeState,
              targetFrom: flatTextOffsetOfProseMirrorPos(tr.doc, newPmFrom),
              targetTo: flatTextOffsetOfProseMirrorPos(tr.doc, newPmTo),
            };
          }
        }
        return;
      }

      if (idMeta.txToken !== undefined) {
        recordAppliedToken(idMeta.txToken);
        if (lastTrustedEnvelope && lastTrustedEnvelope.txToken === idMeta.txToken) {
          lastTrustedEnvelope = null;
        }
      }
      if (idMeta.imeSessionId !== undefined && idMeta.imeUpdateSeq !== undefined && idMeta.imeUpdateSeq > 0) {
        const prevSeq = imeAppliedUpdateSeqBySession.get(idMeta.imeSessionId) ?? 0;
        if (idMeta.imeUpdateSeq > prevSeq) {
          imeAppliedUpdateSeqBySession.set(idMeta.imeSessionId, idMeta.imeUpdateSeq);
        }
        if (imeAppliedUpdateSeqBySession.size > 64) {
          const oldest = imeAppliedUpdateSeqBySession.keys().next().value;
          if (oldest !== undefined) imeAppliedUpdateSeqBySession.delete(oldest);
        }
      }
    },
    isTransactionApplied: (txToken: number) => appliedTxTokens.has(txToken),
    verifyDomBatchOrRecover(observedDomText: string) {
      const env = lastTrustedEnvelope;
      lastTrustedEnvelope = null;
      const authText = callbacks.readAuthoritativeText();

      // If DOM already equals the authoritative editor document (e.g. after Undo/Backspace/normal
      // ProseMirror flush), there is zero DOM tamper and zero un-flushed text to replay!
      if (observedDomText === authText) {
        return { accepted: true, tampered: false, resultingText: authText };
      }

      if (!env || appliedTxTokens.has(env.txToken)) {
        callbacks.onTamperRejected?.({ expected: authText, observed: observedDomText });
        callbacks.reconcileDomFromAuthoritative(authText);
        return { accepted: false, tampered: true, resultingText: authText };
      }

      const insertStr = env.data ?? "";
      const expectedText =
        env.preEditText.slice(0, env.selectionStart)
        + insertStr
        + env.preEditText.slice(env.selectionEnd);

      if (observedDomText === expectedText) {
        applyInsertOnce(env.selectionStart, env.selectionEnd, insertStr, env.txToken);
        return { accepted: true, tampered: false, resultingText: expectedText };
      }

      // DOM batch was polluted during the real input turn (e.g., stale completion/script
      // mutated DOM nodes before DOMObserver flushed): reject the polluted batch,
      // preserve the user's real trusted beforeinput payload, and restore DOM from kernel!
      callbacks.onTamperRejected?.({ expected: expectedText, observed: observedDomText });
      applyInsertOnce(env.selectionStart, env.selectionEnd, insertStr, env.txToken);
      callbacks.reconcileDomFromAuthoritative(expectedText);
      return { accepted: false, tampered: true, resultingText: expectedText };
    },
    destroy() {
      lastTrustedEnvelope = null;
      domInputTrackers.delete(dom);
      dom.removeEventListener("compositionstart", onCompositionStart, true);
      dom.removeEventListener("compositionupdate", onCompositionUpdate, true);
      dom.removeEventListener("compositionend", onCompositionEnd, true);
      dom.removeEventListener("beforeinput", onBeforeInput, true);
      dom.removeEventListener("input", onInputSettled, false);
      dom.removeEventListener("keydown", onKeyDown, true);
      dom.removeEventListener("blur", onBlur, true);
      dom.ownerDocument?.removeEventListener("pointerdown", onDocumentPointerDown, true);
    },
  };
}
