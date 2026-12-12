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
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
  yUndoPluginKey,
} from "y-prosemirror";
import { ifcResolveAnchorDecision } from "@xmatrix/core-mbt";
import {
  listScopedStorageKeys,
  readScopedStorage,
  tryRemoveScopedStorage,
  tryWriteScopedStorage,
} from "@/lib/user-space-local-state";
import {
  applySemanticInsertWithLedger,
  createInitialIfcDocState,
  createInitialImeEnvelopeState,
  planPinnedCompletion,
  reduceImeEnvelope,
  stepUnidirectionalKernel,
  type ImeEffect,
  type ImeEnvelopeState,
  type LiveTokenPinInput,
  type PinnedCompletionPlan,
  type SettledOpEntry,
} from "./tcb-editor-pure-reducers";

// Module-private capability seal: external React/completion/preview code CANNOT
// forge this private Symbol token to pass `filterTransaction` or claim input application.
const KERNEL_WRITE_PLAN_TOKEN = Symbol("xmatrix.tcb.kernelWritePlan");
const kernelWritePlanMetaKey = new PluginKey<typeof KERNEL_WRITE_PLAN_TOKEN>("xmatrix.tcb.kernelWritePlan");

export interface TcbInputIdentity {
  readonly txToken?: number;
  readonly imeSessionId?: number;
  readonly imeUpdateSeq?: number;
  readonly recoveryOpId?: string;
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

function normalizeDomSpaces(text: string): string {
  return text.replace(/\u00a0/gu, " ");
}

/**
 * Reads editable text content from a ProseMirror root while excluding
 * non-editable decoration widgets (`contenteditable="false"` / `.ProseMirror-widget`)
 * so browser-inserted trailing NBSPs and decoration labels never trigger false
 * DOM-tamper reconciliations.
 */
export function readEditableDomText(dom: HTMLElement): string {
  if (!dom.firstChild) return dom.textContent ?? "";
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += node.nodeValue ?? "";
      return;
    }
    if (node.nodeType === 1) {
      const el = node as HTMLElement;
      if (el.getAttribute?.("contenteditable") === "false" || el.classList?.contains?.("ProseMirror-widget")) {
        return;
      }
      for (let child: ChildNode | null = el.firstChild; child; child = child.nextSibling) {
        walk(child);
      }
    }
  };
  for (let child: ChildNode | null = dom.firstChild; child; child = child.nextSibling) {
    walk(child);
  }
  return out;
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

/**
 * ProseMirror plugin maintaining a live transaction-mapped `LiveTokenPin` anchor.
 * Tracks every document mutation via `tr.mapping.mapResult` so:
 *   - Deleting the pinned trigger token sets `itemDeleted = true, firstItemMatches = false`
 *     (even if another identical trigger text exists elsewhere or collapses to `0..0`).
 *   - Prepending an identical trigger token before the pinned token shifts the pin to the
 *     ORIGINAL token span rather than hijacking the newly prepended token.
 */
export function createTcbTokenPinPlugin(): Plugin<PinnedTokenAnchor | null> {
  let nextTokenPinSeq = 1;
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
  readonly isComposing: boolean;
  readonly hasExplicitRange: boolean;
  readonly fromKeydown: boolean;
  readonly preEditText: string;
  readonly selFrom: number;
  readonly selTo: number;
}

/**
 * Resolve the ProseMirror `[from, to]` range targeted by a trusted `beforeinput`
 * event. iOS/macOS Dictation, autocorrect, and predictive replacement commonly
 * fire `inputType: "insertText"` with a collapsed `view.state.selection` while
 * naming the real replaced span in `event.getTargetRanges()`.
 */
function resolveBeforeInputProseMirrorRange(
  view: EditorView,
  event: InputEvent,
): { readonly from: number; readonly to: number; readonly hasExplicitRange: boolean } {
  const fallbackFrom = view.state.selection.from;
  const fallbackTo = view.state.selection.to;
  if (typeof event.getTargetRanges === "function") {
    try {
      const ranges = event.getTargetRanges();
      const first = ranges && ranges.length > 0 ? ranges[0] : null;
      if (first && view.dom.contains(first.startContainer) && view.dom.contains(first.endContainer)) {
        const startPos = view.posAtDOM(first.startContainer, first.startOffset);
        const endPos = view.posAtDOM(first.endContainer, first.endOffset);
        return {
          from: Math.min(startPos, endPos),
          to: Math.max(startPos, endPos),
          hasExplicitRange: true,
        };
      }
    } catch {
      // Fall back to EditorState selection if the StaticRange cannot be mapped cleanly.
    }
  }
  return { from: fallbackFrom, to: fallbackTo, hasExplicitRange: false };
}

/**
 * Bounded fallback for iOS WebKit Dictation hypothesis updates that fire
 * `beforeinput(inputType: "insertText")` with `isComposing: false` and an
 * empty or collapsed `getTargetRanges()`, while legitimately replacing only
 * the active dictation session span `[minReplaceStart, flatTo]` immediately
 * before the caret with `data`.
 *
 * Pre-existing text before `minReplaceStart` (or outside an explicit
 * non-collapsed browser `targetRange`) is NEVER eligible for replacement.
 * Inside the active dictation session span itself, complete re-recognitions
 * (including shortening to a completely different single character such as
 * `"还发现"` -> `"嗨"`) are allowed as long as all text outside
 * `[replaceStart, flatTo]` is preserved verbatim.
 */
function matchBoundedDictationReplacementStart(
  preEditText: string,
  flatFrom: number,
  flatTo: number,
  minReplaceStart: number,
  data: string,
  observed: string,
): number | null {
  if (data.length === 0 || flatFrom !== flatTo) return null;
  if (minReplaceStart < 0 || minReplaceStart >= flatFrom) return null;
  const tail = preEditText.slice(flatTo);
  if (!observed.endsWith(tail)) return null;
  const headObserved = observed.slice(0, observed.length - tail.length);
  if (!headObserved.endsWith(data)) return null;
  const replaceStart = headObserved.length - data.length;
  if (replaceStart < minReplaceStart || replaceStart >= flatFrom) return null;
  if (headObserved.slice(0, replaceStart) !== preEditText.slice(0, replaceStart)) return null;
  return replaceStart;
}

/**
 * Fallback span mapper when `y-prosemirror` represents a remote Yjs edit as a
 * whole-document ProseMirror replacement step: computes the single changed
 * `[lcp, prevText.length - lcs]` region and shifts `span` iff the remote edit
 * did not touch inside `[span.start, span.end]`.
 */
function mapSpanAcrossWholeDocDiff(
  prevText: string,
  nextText: string,
  span: { readonly start: number; readonly end: number; readonly text: string },
): { readonly start: number; readonly end: number } | null {
  const minLen = Math.min(prevText.length, nextText.length);
  let lcp = 0;
  while (lcp < minLen && prevText.charCodeAt(lcp) === nextText.charCodeAt(lcp)) {
    lcp += 1;
  }
  let lcs = 0;
  const maxLcs = minLen - lcp;
  while (
    lcs < maxLcs
    && prevText.charCodeAt(prevText.length - 1 - lcs) === nextText.charCodeAt(nextText.length - 1 - lcs)
  ) {
    lcs += 1;
  }
  const prevChangeEnd = prevText.length - lcs;
  const delta = nextText.length - prevText.length;
  if (span.end <= lcp) {
    return nextText.slice(span.start, span.end) === span.text
      ? { start: span.start, end: span.end }
      : null;
  }
  if (span.start >= prevChangeEnd) {
    const nextStart = span.start + delta;
    const nextEnd = span.end + delta;
    return nextStart >= 0 && nextText.slice(nextStart, nextEnd) === span.text
      ? { start: nextStart, end: nextEnd }
      : null;
  }
  return null;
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
  let pendingClearTimer: ReturnType<typeof setTimeout> | null = null;
  let trustedSyncEventDepth = 0;
  let beforeInputConsumedInTurn = false;
  let activeView: EditorView | null = null;
  // Tracks the contiguous flat text span written during an ongoing non-keydown
  // dictation turn sequence (`start..end`), so WebKit collapsed/empty `getTargetRanges()`
  // updates can replace ONLY text produced by this dictation session and NEVER
  // pre-existing text before it. Cleared on keydown typing, compositionend, blur, or tamper.
  let activeDictationSpan: {
    start: number;
    end: number;
    text: string;
    relStart?: unknown;
    relEnd?: unknown;
  } | null = null;
  let endDictationOnTurnComplete = false;
  let sawPlainKeydownInTurn = false;

  const captureDictationRelativePositions = (view: EditorView | null) => {
    if (!view || view.isDestroyed || !activeDictationSpan) return;
    const ySyncState = ySyncPluginKey.getState(view.state) as
      | { binding?: { type: unknown; mapping: Map<unknown, unknown> } }
      | undefined;
    const binding = ySyncState?.binding;
    if (!binding) return;
    try {
      const pmStart = proseMirrorPosOfFlatTextOffset(
        view.state.doc,
        activeDictationSpan.start,
        activeDictationSpan.start < activeDictationSpan.end,
      );
      const pmEnd = proseMirrorPosOfFlatTextOffset(view.state.doc, activeDictationSpan.end, false);
      const relStart = absolutePositionToRelativePosition(
        pmStart,
        binding.type as Parameters<typeof absolutePositionToRelativePosition>[1],
        binding.mapping as Parameters<typeof absolutePositionToRelativePosition>[2],
      );
      const relEnd = absolutePositionToRelativePosition(
        pmEnd,
        binding.type as Parameters<typeof absolutePositionToRelativePosition>[1],
        binding.mapping as Parameters<typeof absolutePositionToRelativePosition>[2],
      );
      activeDictationSpan = { ...activeDictationSpan, relStart, relEnd };
    } catch {
      // Relative position capture is best-effort; whole-doc diff fallback handles non-Yjs / unmapped ticks.
    }
  };

  // Use macrotask `setTimeout(..., 0)` (NEVER `Promise.resolve().then(...)`) so the
  // trusted browser envelope stays alive through DOM mutation and ProseMirror's
  // `MutationObserver` (`DOMObserver.flush`) microtask — including CJK `Input.insertText`
  // turns that fire `beforeinput` -> DOM mutate -> `input` without a preceding `keydown`.
  const schedulePendingClear = (captured: PendingTrustedNativeInput) => {
    if (pendingClearTimer !== null) {
      clearTimeout(pendingClearTimer);
    }
    pendingClearTimer = setTimeout(() => {
      pendingClearTimer = null;
      beforeInputConsumedInTurn = false;
      if (endDictationOnTurnComplete) {
        endDictationOnTurnComplete = false;
        activeDictationSpan = null;
      }
      if (pendingTrusted === captured && trustedSyncEventDepth === 0) {
        pendingTrusted = null;
        sawPlainKeydownInTurn = false;
      }
    }, 0);
  };

  const onBeforeInput = (event: Event) => {
    if (!event.isTrusted) return;
    beforeInputConsumedInTurn = false;
    const ie = event as InputEvent;
    const view = activeView;
    const liveView = view && !view.isDestroyed ? view : null;
    const range = liveView
      ? resolveBeforeInputProseMirrorRange(liveView, ie)
      : { from: 1, to: 1, hasExplicitRange: false };
    const inputType = ie.inputType ?? "insertText";
    const fromKeydown = sawPlainKeydownInTurn || trustedSyncEventDepth > 0;
    sawPlainKeydownInTurn = false;
    if (
      fromKeydown
      || (inputType !== "insertText" && inputType !== "insertReplacementText" && inputType !== "insertCompositionText")
    ) {
      activeDictationSpan = null;
    }
    const captured: PendingTrustedNativeInput = {
      inputType,
      data: ie.data ?? null,
      isComposing: Boolean(ie.isComposing),
      hasExplicitRange: range.hasExplicitRange,
      fromKeydown,
      preEditText: liveView ? liveView.state.doc.textContent : "",
      selFrom: range.from,
      selTo: range.to,
    };
    pendingTrusted = captured;
    schedulePendingClear(captured);
  };

  const onBlurResetDictation = () => {
    activeDictationSpan = null;
    endDictationOnTurnComplete = false;
  };

  const onTrustedEvent = (event: Event) => {
    if (!event.isTrusted) return;
    if (event.type === "click") {
      const target = event.target;
      if (!(target instanceof HTMLInputElement && target.type === "checkbox")) return;
    }
    if (event.type === "keydown") {
      const ke = event as KeyboardEvent;
      if (!ke.isComposing && ke.key !== "Process") {
        sawPlainKeydownInTurn = true;
        setTimeout(() => {
          sawPlainKeydownInTurn = false;
        }, 0);
      }
    }
    if (event.type === "compositionend") {
      endDictationOnTurnComplete = true;
      if (!pendingTrusted) {
        // Composition already committed before `compositionend`: close dictation session on macrotask
        // (and immediately if no pending transaction is expected).
        setTimeout(() => {
          if (endDictationOnTurnComplete) {
            endDictationOnTurnComplete = false;
            activeDictationSpan = null;
          }
        }, 0);
      }
    }
    // If the `beforeinput` for this exact browser input turn ALREADY produced and applied
    // its ProseMirror transaction, do NOT re-open `pendingTrusted` on the trailing `input`
    // event — otherwise a rogue `input` listener mutating DOM would bypass the tamper gate!
    if (event.type === "input" && beforeInputConsumedInTurn) {
      return;
    }
    if (!pendingTrusted) {
      beforeInputConsumedInTurn = false;
      const view = activeView;
      const captured: PendingTrustedNativeInput = {
        inputType: event.type,
        data: "data" in event && typeof (event as InputEvent).data === "string"
          ? (event as InputEvent).data
          : null,
        isComposing: "isComposing" in event
          ? Boolean((event as InputEvent).isComposing)
          : event.type === "compositionupdate",
        hasExplicitRange: false,
        fromKeydown: event.type === "keydown" || trustedSyncEventDepth > 0,
        preEditText: view && !view.isDestroyed ? view.state.doc.textContent : "",
        selFrom: view && !view.isDestroyed ? view.state.selection.from : 1,
        selTo: view && !view.isDestroyed ? view.state.selection.to : 1,
      };
      pendingTrusted = captured;
      schedulePendingClear(captured);
    } else {
      schedulePendingClear(pendingTrusted);
    }
  };

  return new Plugin({
    key: tcbInputGuardPluginKey,
    view(editorView) {
      activeView = editorView;
      const dom = editorView.dom;
      dom.addEventListener("beforeinput", onBeforeInput, true);
      dom.addEventListener("blur", onBlurResetDictation, true);
      const otherNativeEvents = [
        "input",
        "paste",
        "cut",
        "drop",
        "keydown",
        "click",
        "compositionupdate",
        "compositionend",
      ] as const;
      for (const evt of otherNativeEvents) {
        dom.addEventListener(evt, onTrustedEvent, true);
      }
      return {
        update(view) {
          if (activeDictationSpan && !activeDictationSpan.relStart) {
            captureDictationRelativePositions(view);
          }
        },
        destroy() {
          if (pendingClearTimer !== null) {
            clearTimeout(pendingClearTimer);
            pendingClearTimer = null;
          }
          activeView = null;
          pendingTrusted = null;
          activeDictationSpan = null;
          endDictationOnTurnComplete = false;
          sawPlainKeydownInTurn = false;
          trustedSyncEventDepth = 0;
          beforeInputConsumedInTurn = false;
          dom.removeEventListener("beforeinput", onBeforeInput, true);
          dom.removeEventListener("blur", onBlurResetDictation, true);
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
            setTimeout(() => {
              trustedSyncEventDepth = Math.max(0, trustedSyncEventDepth - 1);
            }, 0);
          }
          return false;
        },
      },
    },
    filterTransaction(tr, state) {
      if (!tr.docChanged) return true;
      // 1. Unforgeable TCB private Symbol token (`KERNEL_WRITE_PLAN_TOKEN`)
      if (tr.getMeta(kernelWritePlanMetaKey) === KERNEL_WRITE_PLAN_TOKEN) return true;
      // 2. Authorized Yjs CRDT synchronization or Yjs undo/redo via imported PluginKey objects
      const ySyncMeta = tr.getMeta(ySyncPluginKey);
      if (ySyncMeta && typeof ySyncMeta === "object" && "isChangeOrigin" in ySyncMeta) {
        if (activeDictationSpan && tr.docs.length > 0) {
          const prevDoc = tr.docs[0];
          const prevSpan = activeDictationSpan;
          let mapped: { readonly start: number; readonly end: number } | null = null;
          // Path A: Exact Yjs RelativePosition resolution when `y-prosemirror` binding is live.
          const ySyncState = ySyncPluginKey.getState(state) as
            | { doc?: unknown; type?: unknown; binding?: { mapping: Map<unknown, unknown> } }
            | undefined;
          if (
            prevSpan.relStart
            && prevSpan.relEnd
            && ySyncState?.doc
            && ySyncState.type
            && ySyncState.binding
          ) {
            try {
              const absStart = relativePositionToAbsolutePosition(
                ySyncState.doc as Parameters<typeof relativePositionToAbsolutePosition>[0],
                ySyncState.type as Parameters<typeof relativePositionToAbsolutePosition>[1],
                prevSpan.relStart as Parameters<typeof relativePositionToAbsolutePosition>[2],
                ySyncState.binding.mapping as Parameters<typeof relativePositionToAbsolutePosition>[3],
              );
              const absEnd = relativePositionToAbsolutePosition(
                ySyncState.doc as Parameters<typeof relativePositionToAbsolutePosition>[0],
                ySyncState.type as Parameters<typeof relativePositionToAbsolutePosition>[1],
                prevSpan.relEnd as Parameters<typeof relativePositionToAbsolutePosition>[2],
                ySyncState.binding.mapping as Parameters<typeof relativePositionToAbsolutePosition>[3],
              );
              if (
                absStart !== null
                && absEnd !== null
                && absStart <= absEnd
                && tr.doc.textBetween(absStart, absEnd, "\n", "\n") === prevSpan.text
              ) {
                const nextStart = flatTextOffsetOfProseMirrorPos(tr.doc, absStart);
                const nextEnd = Math.max(nextStart, flatTextOffsetOfProseMirrorPos(tr.doc, absEnd));
                mapped = { start: nextStart, end: nextEnd };
              }
            } catch {
              mapped = null;
            }
          }
          // Path B: Fine-grained ProseMirror step mapping.
          if (!mapped) {
            const prevPmStart = proseMirrorPosOfFlatTextOffset(
              prevDoc,
              prevSpan.start,
              prevSpan.start < prevSpan.end,
            );
            const prevPmEnd = proseMirrorPosOfFlatTextOffset(prevDoc, prevSpan.end, false);
            const mappedStart = tr.mapping.mapResult(prevPmStart, 1);
            const mappedEnd = tr.mapping.mapResult(prevPmEnd, -1);
            if (
              !mappedStart.deleted
              && !mappedEnd.deleted
              && mappedStart.pos <= mappedEnd.pos
              && tr.doc.textBetween(mappedStart.pos, mappedEnd.pos, "\n", "\n") === prevSpan.text
            ) {
              const nextStart = flatTextOffsetOfProseMirrorPos(tr.doc, mappedStart.pos);
              const nextEnd = Math.max(nextStart, flatTextOffsetOfProseMirrorPos(tr.doc, mappedEnd.pos));
              mapped = { start: nextStart, end: nextEnd };
            }
          }
          // Path C: Whole-document diff mapping when `y-prosemirror` dispatches a full-doc ReplaceStep.
          if (!mapped) {
            mapped = mapSpanAcrossWholeDocDiff(prevDoc.textContent, tr.doc.textContent, prevSpan);
          }
          activeDictationSpan = mapped
            ? {
                start: mapped.start,
                end: mapped.end,
                text: prevSpan.text,
                ...(prevSpan.relStart ? { relStart: prevSpan.relStart } : {}),
                ...(prevSpan.relEnd ? { relEnd: prevSpan.relEnd } : {}),
              }
            : null;
        }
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
      // 3. Real browser-native editing (Backspace/Delete/Paste/Cut/Drop/IME/inputRules/DOMObserver flush)
      //    ONLY while a real `isTrusted === true` native browser event was captured on `view.dom`.
      //    Forged `.setMeta("uiEvent", "input")` / `.setMeta("paste", true)` without a real
      //    trusted browser event has `pendingTrusted === null` and is REJECTED!
      if (pendingTrusted !== null || trustedSyncEventDepth > 0) {
        const trusted = pendingTrusted;
        const tracker = activeView ? domInputTrackers.get(activeView.dom) : undefined;
        const isInputRuleTr = state.plugins.some(
          (p) => Boolean((p.spec as { isInputRules?: boolean }).isInputRules) && tr.getMeta(p) !== undefined,
        );
        // Guard against mid-input DOM tamper on single-line `insertText` DOMObserver flushes
        // (e.g., if rogue script replaced paragraph text during an insertText turn), while
        // permitting ProseMirror `inputRules`, browser-specified `getTargetRanges()`, and
        // replacements strictly bounded to the active dictation session span (NEVER trusting
        // ProseMirror's lingering `activeView.composing` flag to skip out-of-range checks).
        if (
          !isInputRuleTr
          && trusted
          && trusted.inputType === "insertText"
          && trusted.data !== null
          && !/[\r\n]/u.test(trusted.data)
          && activeView
          && !activeView.isDestroyed
        ) {
          const flatFrom = flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selFrom);
          const flatTo = flatTextOffsetOfProseMirrorPos(activeView.state.doc, trusted.selTo);
          const expected =
            trusted.preEditText.slice(0, flatFrom)
            + trusted.data
            + trusted.preEditText.slice(flatTo);
          // Only allow bounded dictation-span fallback when the browser did NOT supply an
          // explicit non-collapsed targetRange AND the caret sits at the end of the active
          // dictation session span. Pre-existing text outside the session is never replaceable.
          const canUseSessionFallback =
            !(trusted.hasExplicitRange && flatFrom < flatTo)
            && flatFrom === flatTo
            && activeDictationSpan !== null
            && activeDictationSpan.end === flatTo;
          const normalizedObserved = normalizeDomSpaces(tr.doc.textContent);
          const normalizedExpected = normalizeDomSpaces(expected);
          let boundedReplaceStart: number | null = null;
          if (normalizedObserved === normalizedExpected) {
            boundedReplaceStart = flatFrom;
          } else if (canUseSessionFallback && activeDictationSpan) {
            const sessionExpected =
              trusted.preEditText.slice(0, activeDictationSpan.start)
              + trusted.data
              + trusted.preEditText.slice(flatTo);
            if (trusted.isComposing && normalizedObserved === normalizeDomSpaces(sessionExpected)) {
              boundedReplaceStart = activeDictationSpan.start;
            } else {
              boundedReplaceStart = matchBoundedDictationReplacementStart(
                normalizeDomSpaces(trusted.preEditText),
                flatFrom,
                flatTo,
                activeDictationSpan.start,
                normalizeDomSpaces(trusted.data),
                normalizedObserved,
              );
            }
          }
          if (boundedReplaceStart === null) {
            callbacks.onTamperRejected?.({ expected, observed: tr.doc.textContent });
            const pendingToken = tracker?.getPendingInsertToken() ?? undefined;
            pendingTrusted = null;
            trustedSyncEventDepth = 0;
            activeDictationSpan = null;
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
                viewRef.updateState(viewRef.state);
              }
            });
            return false;
          }
          const nextEnd = boundedReplaceStart + trusted.data.length;
          if (trusted.fromKeydown || endDictationOnTurnComplete) {
            activeDictationSpan = null;
            endDictationOnTurnComplete = false;
          } else if (
            activeDictationSpan !== null
            && flatFrom >= activeDictationSpan.start
            && flatTo <= activeDictationSpan.end
            && boundedReplaceStart >= activeDictationSpan.start
          ) {
            const nextStart = activeDictationSpan.start;
            activeDictationSpan = {
              start: nextStart,
              end: nextEnd,
              text: tr.doc.textContent.slice(nextStart, nextEnd),
            };
            const viewRef = activeView;
            queueMicrotask(() => captureDictationRelativePositions(viewRef));
          } else {
            activeDictationSpan = {
              start: boundedReplaceStart,
              end: nextEnd,
              text: tr.doc.textContent.slice(boundedReplaceStart, nextEnd),
            };
            const viewRef = activeView;
            queueMicrotask(() => captureDictationRelativePositions(viewRef));
          }
        } else if (
          endDictationOnTurnComplete
          || (trusted && (trusted.fromKeydown || (trusted.inputType !== "insertText" && trusted.inputType !== "insertReplacementText")))
        ) {
          activeDictationSpan = null;
          endDictationOnTurnComplete = false;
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
        trustedSyncEventDepth = 0;
        beforeInputConsumedInTurn = true;
        return true;
      }
      if (callbacks.isAllowedLegacyMeta?.(tr) === true) {
        return true;
      }
      callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
      const rejectedView = activeView;
      if (rejectedView && !rejectedView.isDestroyed && normalizeDomSpaces(readEditableDomText(rejectedView.dom)) !== normalizeDomSpaces(rejectedView.state.doc.textContent)) {
        queueMicrotask(() => {
          if (!rejectedView.isDestroyed) {
            // Re-sync DOM back to authoritative `EditorState` so a rejected rogue DOM mutation is purged.
            rejectedView.updateState(rejectedView.state);
          }
        });
      }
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
  readonly anchorOrphaned: boolean;
}

export interface OrphanedPendingInput {
  readonly entryId: string;
  /** Stable per-recovery operation ID sent to the server and matched on receipt/reopen reconciliation. */
  readonly recoveryOpId: string;
  readonly text: string;
  readonly txToken: number;
  readonly sessionId?: number;
  readonly reason: "anchor_deleted" | "save_conflict_rejected";
  /**
   * Three-phase recovery state:
   *   - "pending": awaiting user decision to place or discard
   *   - "inserting_unconfirmed": inserted into current EditorState, awaiting server ack of `recoveryOpId`
   *   - "awaiting_server_verification": hydrated after an unconfirmed close; MUST be reconciled against
   *     server-settled `recoveryOpId`s before re-enabling insertion (preventing duplicate `a字字bc`)
   */
  readonly state: "pending" | "inserting_unconfirmed" | "awaiting_server_verification";
  readonly createdAt?: number;
  readonly storageStatus: "persisted" | "unpersisted_storage_failed";
  /** Full rejected draft snapshot preserved verbatim when `reason === "save_conflict_rejected"`. */
  readonly rejectedFullBody?: string;
  /** Authoritative server baseline observed when the save was rejected. */
  readonly rejectedBaseBody?: string;
  /** `"insert_at_cursor"` for unambiguous single-span insertions; `"replace_document"` for scattered/overlapping drafts. */
  readonly applyMode?: "insert_at_cursor" | "replace_document";
}

export interface OrphanedPendingStore {
  readonly load: () => readonly OrphanedPendingInput[];
  /** Per-entry disjoint write (`<prefix><entryId>`) — mathematically commutative across overlapping tabs! */
  readonly putEntry?: (entry: OrphanedPendingInput) => boolean;
  /** Per-entry disjoint delete (`<prefix><entryId>`) — never touches entries owned by sibling tabs! */
  readonly removeEntry?: (entryId: string) => boolean;
  /** Legacy whole-list fallback for simple in-memory test stores. */
  readonly save?: (entries: readonly OrphanedPendingInput[]) => boolean | void;
}

function makeOrphanedEntryId(txToken: number): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `orphan-${Date.now()}-${txToken}-${Math.random().toString(36).slice(2, 10)}`;
}

function mergeOrphanedEntriesById(
  latest: readonly OrphanedPendingInput[],
  additions: readonly OrphanedPendingInput[],
): readonly OrphanedPendingInput[] {
  const byId = new Map<string, OrphanedPendingInput>();
  for (const item of latest) {
    byId.set(item.entryId, item);
  }
  for (const item of additions) {
    byId.set(item.entryId, item);
  }
  return Array.from(byId.values());
}

function parseOrphanedEntry(item: unknown): OrphanedPendingInput | null {
  const rawReason = item && typeof item === "object" ? (item as { reason?: unknown }).reason : undefined;
  const reason: OrphanedPendingInput["reason"] | null =
    rawReason === "anchor_deleted" || rawReason === "save_conflict_rejected" ? rawReason : null;
  if (
    !item
    || typeof item !== "object"
    || typeof (item as { text?: unknown }).text !== "string"
    || typeof (item as { txToken?: unknown }).txToken !== "number"
    || reason === null
  ) {
    return null;
  }
  const rec = item as {
    entryId?: unknown;
    recoveryOpId?: unknown;
    text: string;
    txToken: number;
    sessionId?: unknown;
    reason: OrphanedPendingInput["reason"];
    state?: unknown;
    createdAt?: unknown;
    rejectedFullBody?: unknown;
    rejectedBaseBody?: unknown;
    applyMode?: unknown;
  };
  const entryId = typeof rec.entryId === "string" && rec.entryId.length > 0 ? rec.entryId : `legacy-${rec.txToken}`;
  const recoveryOpId =
    typeof rec.recoveryOpId === "string" && rec.recoveryOpId.length > 0 ? rec.recoveryOpId : entryId;
  const state: OrphanedPendingInput["state"] =
    rec.state === "inserting_unconfirmed" || rec.state === "awaiting_server_verification"
      ? rec.state
      : "pending";
  const applyMode: OrphanedPendingInput["applyMode"] | undefined =
    rec.applyMode === "insert_at_cursor" || rec.applyMode === "replace_document"
      ? rec.applyMode
      : undefined;
  return {
    entryId,
    recoveryOpId,
    text: rec.text,
    txToken: rec.txToken,
    ...(typeof rec.sessionId === "number" ? { sessionId: rec.sessionId } : {}),
    reason,
    state,
    ...(typeof rec.createdAt === "number" ? { createdAt: rec.createdAt } : {}),
    ...(typeof rec.rejectedFullBody === "string" ? { rejectedFullBody: rec.rejectedFullBody } : {}),
    ...(typeof rec.rejectedBaseBody === "string" ? { rejectedBaseBody: rec.rejectedBaseBody } : {}),
    ...(applyMode !== undefined ? { applyMode } : {}),
    storageStatus: "persisted",
  };
}

/**
 * Owner-and-block-scoped durable store for `OrphanedPending` user inputs, backed by
 * per-entry disjoint keys (`<prefix><entryId>`) via `@/lib/user-space-local-state`.
 * Because each conflict entry owns its own key, even truly overlapping read/write
 * interleavings across sibling windows can NEVER overwrite each other.
 */
export function createScopedOrphanedPendingStore(scope: {
  readonly userId: string | null | undefined;
  readonly spaceId: string | null | undefined;
  readonly blockKey: string;
}): OrphanedPendingStore {
  const entryPrefix =
    scope.userId && scope.spaceId && scope.blockKey
      ? `xmatrix:user-space:${JSON.stringify(["tcb-orphaned-entry", scope.userId, scope.spaceId, scope.blockKey])}:`
      : null;

  const entryKeyOf = (entryId: string): string | null =>
    entryPrefix && entryId.length > 0 ? `${entryPrefix}${entryId}` : null;

  const load = (): readonly OrphanedPendingInput[] => {
    const keys = listScopedStorageKeys(entryPrefix);
    const out: OrphanedPendingInput[] = [];
    for (const key of keys) {
      const raw = readScopedStorage(key);
      if (!raw) continue;
      try {
        const parsed = parseOrphanedEntry(JSON.parse(raw));
        if (parsed) out.push(parsed);
      } catch {
        // Ignore corrupted entry without dropping sibling entries.
      }
    }
    out.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.txToken - b.txToken || a.entryId.localeCompare(b.entryId));
    return out;
  };

  return {
    load,
    putEntry(entry) {
      return tryWriteScopedStorage(entryKeyOf(entry.entryId), JSON.stringify(entry));
    },
    removeEntry(entryId) {
      return tryRemoveScopedStorage(entryKeyOf(entryId));
    },
  };
}

/**
 * Durably preserves unsaved text from a rejected HTTP save (e.g. `409 edit_conflict_unmerged`
 * or `409 recovery_op_already_settled` arriving after blur-close) while removing any
 * server-confirmed settled `recoveryOpId`s so neither new typing nor overlapping edits are lost.
 */
export function extractRejectedEditDetails(error: unknown): {
  readonly settledRecoveryOpIds: readonly string[];
  readonly rejectedIncomingBody?: string;
  readonly currentBody?: string;
} {
  const errDetails = error && typeof error === "object" && "details" in error
    ? (error as { details?: Record<string, unknown> }).details
    : undefined;
  const settledRecoveryOpIds = Array.isArray(errDetails?.settledRecoveryOpIds)
    ? errDetails.settledRecoveryOpIds.filter((s): s is string => typeof s === "string")
    : [];
  const rejectedIncomingBody = typeof errDetails?.rejectedIncomingBody === "string"
    ? errDetails.rejectedIncomingBody
    : undefined;
  const currentBody = typeof errDetails?.currentBody === "string"
    ? errDetails.currentBody
    : undefined;
  return {
    settledRecoveryOpIds,
    ...(rejectedIncomingBody !== undefined ? { rejectedIncomingBody } : {}),
    ...(currentBody !== undefined ? { currentBody } : {}),
  };
}

/**
 * Pure, zero-guessing delta classifier: compares a rejected full-document draft
 * against the authoritative baseline.
 *
 * - `"noop"` ONLY on exact string equality (NEVER guesses duplicate characters!).
 * - `"insert_delta"` ONLY when the rejected draft is a mathematically unambiguous
 *   single contiguous insertion over `authoritativeText` (e.g. `ab字ef` -> `ab字ef新输入`
 *   yields `新输入`; `a字bc` -> `a字字bc` yields `字`).
 * - `"replace_document"` for multi-hunk scattered insertions (e.g. `abcde` -> `aXbcYde`)
 *   or overlapping edits (e.g. `alpha\nA` -> `alpha\nB`), preserving the full snapshot +
 *   baseline so recovery replaces cleanly instead of duplicating the whole line at cursor.
 */
interface CharEditOp {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const MAX_CHAR_LCS_CELLS = 262_144;

/**
 * Computes minimal character-level edit operations transforming `base` -> `target`
 * using prefix/suffix trimming + exact LCS DP (bounded to avoid O(n*m) blowup on huge docs).
 */
function computeCharEditOps(base: string, target: string): CharEditOp[] | null {
  if (base === target) return [];
  let p = 0;
  const minLen = Math.min(base.length, target.length);
  while (p < minLen && base[p] === target[p]) p += 1;
  let s = 0;
  while (s < minLen - p && base[base.length - 1 - s] === target[target.length - 1 - s]) s += 1;
  const a = base.slice(p, base.length - s);
  const b = target.slice(p, target.length - s);
  const m = a.length;
  const n = b.length;
  if (m === 0 || n === 0) {
    return [{ start: p, end: p + m, text: b }];
  }
  if ((m + 1) * (n + 1) > MAX_CHAR_LCS_CELLS) {
    return null;
  }
  const cols = n + 1;
  const dp = new Uint32Array((m + 1) * cols);
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i * cols + j] = a[i] === b[j]
        ? dp[(i + 1) * cols + (j + 1)]! + 1
        : Math.max(dp[(i + 1) * cols + j]!, dp[i * cols + (j + 1)]!);
    }
  }
  const ops: CharEditOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    const startI = i;
    const startJ = j;
    while (i < m || j < n) {
      if (i < m && j < n && a[i] === b[j]) break;
      if (i < m && (j >= n || dp[(i + 1) * cols + j]! >= dp[i * cols + (j + 1)]!)) {
        i += 1;
      } else {
        j += 1;
      }
    }
    ops.push({ start: p + startI, end: p + i, text: b.slice(startJ, j) });
  }
  return ops;
}

function charOpsOverlap(opA: CharEditOp, opB: CharEditOp): boolean {
  if (opA.start === opA.end && opB.start === opB.end) {
    return opA.start === opB.start && opA.text !== opB.text;
  }
  if (opA.start === opA.end) {
    return opA.start > opB.start && opA.start < opB.end;
  }
  if (opB.start === opB.end) {
    return opB.start > opA.start && opB.start < opA.end;
  }
  return opA.start < opB.end && opB.start < opA.end;
}

/**
 * Pure 3-way merge for recovering a preserved full-document draft (`rejected`)
 * against the live editor text (`live`) relative to the saved baseline (`base`).
 *
 * - Non-overlapping concurrent edits (e.g. `base="abcde"`, `live="abcdeZ"`,
 *   `rejected="aXbcYde"`) merge cleanly to `"aXbcYdeZ"` (preserving BOTH scattered
 *   insertions AND newer `"Z"`!).
 * - Any overlapping edit fails closed (`kind: "conflict"`) so recovery NEVER
 *   silently overwrites newer live text!
 */
export function mergeThreeWayRejectedDraft(
  baseText: string,
  liveText: string,
  rejectedText: string,
): { readonly kind: "merged"; readonly text: string } | { readonly kind: "conflict" } {
  const base = baseText.replace(/\r\n?/gu, "\n");
  const live = liveText.replace(/\r\n?/gu, "\n");
  const rejected = rejectedText.replace(/\r\n?/gu, "\n");
  if (live === rejected) return { kind: "merged", text: live };
  if (live === base) return { kind: "merged", text: rejected };
  if (rejected === base) return { kind: "merged", text: live };

  const opsLive = computeCharEditOps(base, live);
  const opsRejected = computeCharEditOps(base, rejected);
  if (!opsLive || !opsRejected) return { kind: "conflict" };

  const combined: CharEditOp[] = [...opsLive];
  for (const opR of opsRejected) {
    let identicalInLive = false;
    for (const opL of opsLive) {
      if (opL.start === opR.start && opL.end === opR.end && opL.text === opR.text) {
        identicalInLive = true;
        break;
      }
      if (charOpsOverlap(opL, opR)) {
        return { kind: "conflict" };
      }
    }
    if (!identicalInLive) combined.push(opR);
  }
  combined.sort((x, y) => y.start - x.start || y.end - x.end);
  let out = base;
  for (const op of combined) {
    out = out.slice(0, op.start) + op.text + out.slice(op.end);
  }
  return { kind: "merged", text: out };
}

export function extractIncrementalUnsavedDelta(
  authoritativeText: string,
  rejectedDraftText: string,
): {
  readonly kind: "noop" | "insert_delta" | "replace_document";
  readonly text: string;
} {
  const auth = authoritativeText.replace(/\r\n?/gu, "\n");
  const draft = rejectedDraftText.replace(/\r\n?/gu, "\n");
  if (!draft.trim() || draft === auth) return { kind: "noop", text: "" };
  if (!auth) return { kind: "insert_delta", text: draft };

  let prefix = 0;
  const minLen = Math.min(auth.length, draft.length);
  while (prefix < minLen && auth[prefix] === draft[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix
    && auth[auth.length - 1 - suffix] === draft[draft.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  if (prefix + suffix === auth.length && draft.length > auth.length) {
    const added = draft.slice(prefix, draft.length - suffix);
    return added.length > 0 ? { kind: "insert_delta", text: added } : { kind: "noop", text: "" };
  }

  return { kind: "replace_document", text: draft };
}

export function preserveRejectedEditDraft(
  scope: {
    readonly userId: string | null | undefined;
    readonly spaceId: string | null | undefined;
    readonly blockKey: string;
  },
  input: {
    readonly text: string;
    /** User's ORIGINAL edit-start baseline (used for 3-way merge; NEVER substitute a newer `currentBody`!). */
    readonly baseBody?: string;
    /** Newer authoritative server body at 409 time (used ONLY to detect unambiguous pure single-hunk insertions). */
    readonly currentBody?: string;
    readonly settledRecoveryOpIds?: readonly string[];
  },
): { readonly persisted: boolean; readonly entry?: OrphanedPendingInput } {
  const store = createScopedOrphanedPendingStore(scope);
  const existing = store.load();
  if (input.settledRecoveryOpIds && input.settledRecoveryOpIds.length > 0) {
    const settledSet = new Set(input.settledRecoveryOpIds);
    for (const item of existing) {
      if (settledSet.has(item.recoveryOpId)) {
        store.removeEntry?.(item.entryId);
      }
    }
  }
  const compareTarget = input.currentBody ?? input.baseBody;
  const classified = compareTarget !== undefined
    ? extractIncrementalUnsavedDelta(compareTarget, input.text)
    : { kind: "replace_document" as const, text: input.text };
  if (classified.kind === "noop") return { persisted: true };
  const preservedText = classified.text;
  const applyMode: OrphanedPendingInput["applyMode"] =
    classified.kind === "insert_delta" ? "insert_at_cursor" : "replace_document";
  const trimmed = preservedText.trim();
  if (!trimmed) return { persisted: true };
  // Avoid duplicating an identical already-preserved rejected draft.
  const duplicate = existing.find(
    (item) =>
      item.reason === "save_conflict_rejected"
      && item.text.trim() === trimmed
      && item.applyMode === applyMode
      && item.state === "pending",
  );
  if (duplicate) return { persisted: true, entry: duplicate };
  const entryId = makeOrphanedEntryId(0);
  const entry: OrphanedPendingInput = {
    entryId,
    recoveryOpId: entryId,
    text: preservedText,
    rejectedFullBody: input.text,
    // Store ONLY the user's true edit-start `baseBody` for 3-way merge (#125-2),
    // NEVER a newer `currentBody` that arrived concurrently before the 409!
    ...(input.baseBody !== undefined ? { rejectedBaseBody: input.baseBody } : {}),
    applyMode,
    txToken: 0,
    reason: "save_conflict_rejected",
    state: "pending",
    createdAt: Date.now(),
    storageStatus: "persisted",
  };
  const ok = store.putEntry ? store.putEntry(entry) : false;
  return {
    persisted: ok,
    entry: { ...entry, storageStatus: ok ? "persisted" : "unpersisted_storage_failed" },
  };
}

export interface DomBridgeCallbacks {
  readonly readAuthoritativeText: () => string;
  /** Optional canonical Markdown view of the live doc (same representation as `rejectedBaseBody`/`rejectedFullBody`) for lossless 3-way merge of formatted drafts (#127-2). */
  readonly readAuthoritativeMarkdown?: () => string;
  readonly applyTrustedInsert: (
    from: number,
    to: number,
    text: string,
    txToken: number,
    recoveryOpId?: string,
  ) => void;
  /** Optional whole-document replacement for multi-hunk/overlapping rejected drafts (falls back to `applyTrustedInsert(0, liveLen, ...)`). */
  readonly applyTrustedReplace?: (
    fullText: string,
    txToken: number,
    recoveryOpId?: string,
  ) => void;
  /** Called whenever a reinserted recovery op's text is undone or partially deleted in `EditorState`. */
  readonly onRecoveryOpRevoked?: (recoveryOpId: string) => void;
  readonly applyHistoryIntent: (direction: "undo" | "redo") => void;
  readonly reconcileDomFromAuthoritative: (authoritativeText: string) => void;
  readonly onTamperRejected?: (details: { expected: string; observed: string }) => void;
  readonly onOrphanedPending?: (entry: OrphanedPendingInput) => void;
  readonly onOrphanedPendingChange?: (entries: readonly OrphanedPendingInput[]) => void;
  readonly onOrphanedStorageError?: (error: "local_storage_write_failed" | null) => void;
  readonly orphanedPendingStore?: OrphanedPendingStore;
  /**
   * Authoritative server-settled recovery `opId`s known at mount time:
   *   - Any hydrated `inserting_unconfirmed` / `awaiting_server_verification` entry whose
   *     `recoveryOpId` IS in this list is auto-cleared (preventing duplicate `a字字bc`).
   *   - Any such entry NOT in this list is safely unlocked back to `pending` (retaining
   *     its same `recoveryOpId` for idempotent retry).
   */
  readonly settledRecoveryOpIds?: readonly string[];
  /** Optional async server query to reconcile hydrated unconfirmed `recoveryOpId`s on reopen. */
  readonly querySettledRecoveryOpIds?: (opIds: readonly string[]) => Promise<readonly string[]>;
  readonly onImeEffect?: (effect: ImeEffect) => void;
}

export interface DomEnvelopeController {
  readonly getImeState: () => ImeEnvelopeState;
  readonly getPendingInputIdentity: () => TcbInputIdentity | null;
  readonly getOrphanedPending: () => readonly OrphanedPendingInput[];
  readonly getOrphanedStorageError: () => "local_storage_write_failed" | null;
  readonly resolveOrphanedPendingInsert: (txTokenOrEntryId: number | string, from?: number, to?: number) => boolean;
  /** Exact `recoveryOpId`s whose reinserted text is currently LIVE (not undone/deleted) in EditorState. */
  readonly collectActiveRecoveryOpIds: () => readonly string[];
  /** Clear ONLY the exact `recoveryOpId`s confirmed persisted by the server! */
  readonly confirmOrphanedPendingCommitted: (confirmedRecoveryOpIds: readonly string[]) => void;
  /** Reconcile hydrated unconfirmed entries against the server's authoritative settled `recoveryOpId` set. */
  readonly reconcileSettledRecoveryOpIds: (settledRecoveryOpIds: readonly string[]) => void;
  /** Explicit user-initiated unlock when server opId verification is not yet connected (never called automatically). */
  readonly unlockUnverifiedOrphanedPending: (txTokenOrEntryId: number | string) => boolean;
  readonly discardOrphanedPending: (txTokenOrEntryId: number | string) => boolean;
  readonly markTransactionApplied: (tr: Transaction) => void;
  readonly isTransactionApplied: (txToken: number) => boolean;
  readonly verifyDomBatchOrRecover: (observedDomText: string) => {
    readonly accepted: boolean;
    readonly tampered: boolean;
    readonly resultingText: string;
  };
  readonly destroy: () => void;
}

function assessUnrelatedAnchorConflict(
  tr: Transaction,
  prevFrom: number,
  prevTo: number,
): {
  readonly anchorItemLive: boolean;
  readonly targetSpanOverlapped: boolean;
  readonly decision: "apply_at_anchor" | "orphaned_pending";
  readonly from: number;
  readonly to: number;
} {
  const prevDoc = tr.docs[0];
  const isNonEmptySelection = prevFrom < prevTo;
  const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, prevFrom, isNonEmptySelection);
  const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, prevTo, false);
  const startRes = tr.mapping.mapResult(oldPmFrom, 1);
  const endRes = tr.mapping.mapResult(oldPmTo, -1);

  let anchorItemLive = true;
  let targetSpanOverlapped = false;
  if (isNonEmptySelection) {
    if (startRes.deleted || endRes.deleted || startRes.pos >= endRes.pos) {
      anchorItemLive = false;
      targetSpanOverlapped = true;
    } else {
      const prevSlice = prevDoc.textBetween(oldPmFrom, oldPmTo, "\n", "\n");
      const nextSlice = tr.doc.textBetween(startRes.pos, endRes.pos, "\n", "\n");
      if (nextSlice !== prevSlice) {
        targetSpanOverlapped = true;
      }
    }
  } else {
    const leftRes = tr.mapping.mapResult(oldPmFrom, -1);
    if (startRes.deleted && leftRes.deleted) {
      anchorItemLive = false;
      targetSpanOverlapped = true;
    }
  }

  const verdict = ifcResolveAnchorDecision({
    predecessorDiscarded: false,
    anchorItemLive,
    hasCausalDiff: true,
    contextUniqueAndMatched: anchorItemLive && !targetSpanOverlapped,
    targetSpanOverlapped,
  });

  const mappedFrom = flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos);
  const mappedTo = Math.max(mappedFrom, flatTextOffsetOfProseMirrorPos(tr.doc, endRes.pos));
  return {
    anchorItemLive,
    targetSpanOverlapped,
    decision: verdict === "apply_at_anchor" ? "apply_at_anchor" : "orphaned_pending",
    from: mappedFrom,
    to: mappedTo,
  };
}

export function attachTcbDomInputEnvelope(
  dom: HTMLElement,
  callbacks: DomBridgeCallbacks,
): DomEnvelopeController {
  // On mount, hydrate any durable orphaned entries. Any entry left in `inserting_unconfirmed`
  // from a previous session that closed before receipt MUST NOT blindly revert to `pending`
  // until reconciled against server-settled `recoveryOpId`s (preventing duplicate `a字字bc`
  // when the server DID save `a字bc` and only the receipt was lost!).
  const rawHydrated = callbacks.orphanedPendingStore?.load() ?? [];
  const initialOrphaned = rawHydrated.map((entry): OrphanedPendingInput => {
    const entryId = entry.entryId || makeOrphanedEntryId(entry.txToken);
    const recoveryOpId = entry.recoveryOpId || entryId;
    const state: OrphanedPendingInput["state"] =
      entry.state === "inserting_unconfirmed" || entry.state === "awaiting_server_verification"
        ? "awaiting_server_verification"
        : "pending";
    return {
      ...entry,
      entryId,
      recoveryOpId,
      state,
      storageStatus: "persisted",
    };
  });
  let orphanedPendingQueue: OrphanedPendingInput[] = [...initialOrphaned];
  let orphanedStorageError: "local_storage_write_failed" | null = null;
  let destroyed = false;
  let nextDomTxToken = orphanedPendingQueue.reduce((max, entry) => Math.max(max, entry.txToken), 0) + 1;
  let imeState: ImeEnvelopeState = createInitialImeEnvelopeState();
  let kernelDocState = createInitialIfcDocState();
  let lastTrustedEnvelope: TrustedDomEnvelope | null = null;
  let lastImeSessionTxToken: number | null = null;
  let imeCandidateUpdateSeq = 0;
  const appliedTxTokens = new Set<number>();
  const settledLedger: SettledOpEntry[] = [];
  const imeAppliedBySession = new Map<
    number,
    { readonly updateSeq: number; readonly from: number; readonly to: number }
  >();
  // Tracks the exact ProseMirror flat-text span of each reinserted `recoveryOpId` currently
  // alive in `EditorState`. If the user undoes or deletes that reinserted text before saving,
  // `markTransactionApplied(tr)` removes it from this map and reverts the entry to `pending`
  // so a subsequent save of unrelated edits (`abc.`) NEVER clears the undone recovery entry!
  const liveReinsertSpans = new Map<
    string,
    { readonly from: number; readonly to: number; readonly text: string; readonly structuralMarkdown?: string }
  >();
  const pendingReinsertTargetByOpId = new Map<
    string,
    { readonly from: number; readonly to: number; readonly text: string; readonly isWholeDocReplace?: boolean }
  >();

  function finishOrphanedMutation(ok: boolean) {
    if (!ok) {
      orphanedStorageError = "local_storage_write_failed";
      callbacks.onOrphanedStorageError?.("local_storage_write_failed");
    } else if (!orphanedPendingQueue.some((e) => e.storageStatus === "unpersisted_storage_failed")) {
      orphanedStorageError = null;
      callbacks.onOrphanedStorageError?.(null);
    }
    callbacks.onOrphanedPendingChange?.([...orphanedPendingQueue]);
  }

  function putDurableEntry(entry: OrphanedPendingInput): boolean {
    const store = callbacks.orphanedPendingStore;
    if (!store) {
      orphanedPendingQueue = [...mergeOrphanedEntriesById(orphanedPendingQueue, [entry])];
      callbacks.onOrphanedPendingChange?.([...orphanedPendingQueue]);
      return true;
    }
    let ok: boolean;
    if (store.putEntry) {
      // Disjoint per-entry write: ZERO read-modify-write over a shared list!
      ok = store.putEntry(entry);
    } else if (store.save) {
      const merged = mergeOrphanedEntriesById(store.load(), [entry]);
      ok = store.save(merged) !== false;
    } else {
      ok = true;
    }
    const storedEntry: OrphanedPendingInput = {
      ...entry,
      storageStatus: ok ? "persisted" : "unpersisted_storage_failed",
    };
    const latestFromStore = store.load();
    orphanedPendingQueue = [...mergeOrphanedEntriesById(
      mergeOrphanedEntriesById(latestFromStore, orphanedPendingQueue),
      [storedEntry],
    )];
    finishOrphanedMutation(ok);
    return ok;
  }

  function removeDurableEntries(entryIds: ReadonlySet<string>): boolean {
    if (entryIds.size === 0) return true;
    const store = callbacks.orphanedPendingStore;
    let ok = true;
    if (store?.removeEntry) {
      for (const id of entryIds) {
        if (!store.removeEntry(id)) ok = false;
      }
    } else if (store?.save) {
      const next = store.load().filter((item) => !entryIds.has(item.entryId));
      ok = store.save(next) !== false;
    }
    orphanedPendingQueue = orphanedPendingQueue.filter((item) => !entryIds.has(item.entryId));
    finishOrphanedMutation(ok);
    return ok;
  }

  function recordOrphanedPending(entry: {
    readonly text: string;
    readonly txToken: number;
    readonly sessionId?: number;
    readonly reason: "anchor_deleted";
  }) {
    // NEVER silently evict user-authored conflict inputs, and write each entry under its
    // own unique key (`putEntry`) so even overlapping dual-window writes NEVER clobber!
    const entryId = makeOrphanedEntryId(entry.txToken);
    const created: OrphanedPendingInput = {
      entryId,
      recoveryOpId: entryId,
      text: entry.text,
      txToken: entry.txToken,
      ...(entry.sessionId !== undefined ? { sessionId: entry.sessionId } : {}),
      reason: entry.reason,
      state: "pending",
      createdAt: Date.now(),
      storageStatus: "persisted",
    };
    const ok = putDurableEntry(created);
    callbacks.onOrphanedPending?.({
      ...created,
      storageStatus: ok ? "persisted" : "unpersisted_storage_failed",
    });
  }

  function reconcileSettledOpIdsInternal(settledRecoveryOpIds: readonly string[]) {
    const settledSet = new Set(settledRecoveryOpIds);
    const toRemove = new Set<string>();
    const toUnlock: OrphanedPendingInput[] = [];
    for (const entry of orphanedPendingQueue) {
      if (settledSet.has(entry.recoveryOpId)) {
        toRemove.add(entry.entryId);
        liveReinsertSpans.delete(entry.recoveryOpId);
      } else if (entry.state === "awaiting_server_verification") {
        toUnlock.push({ ...entry, state: "pending" });
      }
    }
    if (toRemove.size > 0) {
      removeDurableEntries(toRemove);
    }
    for (const unlocked of toUnlock) {
      putDurableEntry(unlocked);
    }
  }

  // Immediately reconcile hydrated unconfirmed entries when authoritative server-settled
  // `recoveryOpId`s are supplied synchronously or via async query on reopen.
  if (callbacks.settledRecoveryOpIds !== undefined) {
    reconcileSettledOpIdsInternal(callbacks.settledRecoveryOpIds);
  } else if (callbacks.querySettledRecoveryOpIds) {
    const unverifiedOpIds = orphanedPendingQueue
      .filter((entry) => entry.state === "awaiting_server_verification")
      .map((entry) => entry.recoveryOpId);
    if (unverifiedOpIds.length > 0) {
      void callbacks.querySettledRecoveryOpIds(unverifiedOpIds).then((settledIds) => {
        if (!destroyed) {
          reconcileSettledOpIdsInternal(settledIds);
        }
      }).catch(() => {
        // Leave in `awaiting_server_verification` if server query fails (fail-closed, no duplicate).
      });
    }
  }

  function recordAppliedToken(txToken: number) {
    if (!appliedTxTokens.has(txToken)) {
      appliedTxTokens.add(txToken);
      settledLedger.push({
        opId: `dom-tx-${txToken}`,
        disposition: "applied",
        appliedVersion: Number(kernelDocState.committedVersion) + 1,
      });
      if (settledLedger.length > 128) {
        settledLedger.shift();
      }
    }
    if (appliedTxTokens.size > 128) {
      const oldest = appliedTxTokens.values().next().value;
      if (oldest !== undefined) appliedTxTokens.delete(oldest);
    }
  }

  function applyInsertOnce(
    from: number,
    to: number,
    text: string,
    txToken: number,
    recoveryOpId?: string,
  ) {
    if (appliedTxTokens.has(txToken)) return;
    const step = stepUnidirectionalKernel(kernelDocState, {
      kind: "authored_op",
      opBodyHash: BigInt(text.length + txToken * 31),
      opCommitNow: true,
    });
    kernelDocState = step.next;
    if (step.writePlanKind !== "atomic_commit_plan") return;
    recordAppliedToken(txToken);
    callbacks.applyTrustedInsert(from, to, text, txToken, recoveryOpId);
  }

  function transitionImeState(nextState: ImeEnvelopeState, alreadyCountedCandidate?: string) {
    const prevSessionId = imeState.core.sessionId;
    const prevCandidate = alreadyCountedCandidate ?? imeState.candidateText;
    imeState = nextState;
    if (imeState.core.phase === "idle") {
      imeCandidateUpdateSeq = 0;
      lastImeSessionTxToken = null;
      return;
    }
    if (imeState.core.sessionId !== prevSessionId) {
      imeCandidateUpdateSeq = imeState.candidateText.length > 0 ? 1 : 0;
      // Allocate a fresh per-update token for this new session/candidate.
      lastImeSessionTxToken = nextDomTxToken++;
      return;
    }
    if (imeState.candidateText.length > 0 && imeState.candidateText !== prevCandidate) {
      imeCandidateUpdateSeq += 1;
      // Every distinct candidate update gets its OWN `txToken` so an earlier natively-applied
      // candidate (e.g. `zi`, seq=1) NEVER blocks fallback insertion of a later candidate (`字`, seq=2).
      lastImeSessionTxToken = nextDomTxToken++;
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
        const applied = imeAppliedBySession.get(effect.sessionId);
        const alreadyAppliedExactCandidate =
          applied !== undefined && applied.updateSeq > 0 && applied.updateSeq === imeCandidateUpdateSeq;
        if (!alreadyAppliedExactCandidate) {
          // If an earlier candidate of this same session (e.g. `zi`) was already applied natively
          // into `EditorState`, replace THAT exact applied span so `prefixzi` becomes `prefix字`.
          const replaceFrom = applied ? applied.from : effect.from;
          const replaceTo = applied ? applied.to : effect.to;
          applyInsertOnce(replaceFrom, replaceTo, effect.text, txToken);
        } else {
          recordAppliedToken(txToken);
        }
      } else if (effect.kind === "emit_orphaned_pending") {
        const txToken = lastImeSessionTxToken ?? nextDomTxToken++;
        lastImeSessionTxToken = null;
        recordOrphanedPending({
          text: effect.text,
          txToken,
          sessionId: effect.sessionId,
          reason: effect.reason,
        });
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

  function domRangeToFlatOffsets(
    range: Pick<StaticRange, "startContainer" | "startOffset" | "endContainer" | "endOffset">,
    textLength: number,
  ): { from: number; to: number } | null {
    if (!dom.ownerDocument || !dom.contains(range.startContainer) || !dom.contains(range.endContainer)) {
      return null;
    }
    const pre = dom.ownerDocument.createRange();
    pre.selectNodeContents(dom);
    pre.setEnd(range.startContainer, range.startOffset);
    const from = Math.min(pre.toString().length, textLength);
    const preEnd = dom.ownerDocument.createRange();
    preEnd.selectNodeContents(dom);
    preEnd.setEnd(range.endContainer, range.endOffset);
    const to = Math.min(preEnd.toString().length, textLength);
    return { from: Math.min(from, to), to: Math.max(from, to) };
  }

  function currentSelectionOffsets(): { from: number; to: number } {
    const text = callbacks.readAuthoritativeText();
    const sel = dom.ownerDocument?.defaultView?.getSelection?.();
    if (!sel || sel.rangeCount === 0) return { from: text.length, to: text.length };
    return domRangeToFlatOffsets(sel.getRangeAt(0), text.length) ?? { from: text.length, to: text.length };
  }

  function beforeInputTargetOffsets(e: InputEvent): { from: number; to: number } {
    const text = callbacks.readAuthoritativeText();
    if (typeof e.getTargetRanges === "function") {
      try {
        const ranges = e.getTargetRanges();
        if (ranges && ranges.length > 0) {
          const resolved = domRangeToFlatOffsets(ranges[0], text.length);
          if (resolved) return resolved;
        }
      } catch {
        // Fall back to DOM Selection below.
      }
    }
    return currentSelectionOffsets();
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
    let countedCandidate: string | undefined;
    if (kind === "composition_end" && text.length > 0 && text !== imeState.candidateText) {
      imeCandidateUpdateSeq += 1;
      lastImeSessionTxToken = nextDomTxToken++;
      countedCandidate = text;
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
    transitionImeState(res.next, countedCandidate);
  };

  const onBeforeInput = (e: InputEvent) => {
    const authText = callbacks.readAuthoritativeText();
    const domText = readEditableDomText(dom);
    // If DOM already drifted from authoritative text outside a trusted edit while idle,
    // purge the untrusted DOM tamper BEFORE recording the new user input.
    if (imeState.core.phase === "idle" && !e.isComposing && normalizeDomSpaces(domText) !== normalizeDomSpaces(authText)) {
      callbacks.onTamperRejected?.({ expected: authText, observed: domText });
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

    const sel = beforeInputTargetOffsets(e);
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

    if (
      !e.isComposing
      && (e.inputType === "insertText" || e.inputType === "insertReplacementText" || e.inputType === "insertFromPaste")
    ) {
      const captured: TrustedDomEnvelope = {
        txToken: nextDomTxToken++,
        inputType: e.inputType,
        data: e.data,
        preEditText: callbacks.readAuthoritativeText(),
        selectionStart: sel.from,
        selectionEnd: sel.to,
        anchorOrphaned: false,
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

  const findOrphanedIndex = (txTokenOrEntryId: number | string): number =>
    typeof txTokenOrEntryId === "string"
      ? orphanedPendingQueue.findIndex((entry) => entry.entryId === txTokenOrEntryId)
      : orphanedPendingQueue.findIndex((entry) => entry.txToken === txTokenOrEntryId);

  return {
    getImeState: () => imeState,
    getOrphanedPending: () => [...orphanedPendingQueue],
    getOrphanedStorageError: () => orphanedStorageError,
    resolveOrphanedPendingInsert(txTokenOrEntryId: number | string, from?: number, to?: number): boolean {
      const idx = findOrphanedIndex(txTokenOrEntryId);
      if (idx === -1) return false;
      const entry = orphanedPendingQueue[idx];
      if (!entry || entry.state !== "pending") return false;
      const marked: OrphanedPendingInput = {
        ...entry,
        state: "inserting_unconfirmed",
      };
      // Three-phase recovery: KEEP entry durable under its own key as `inserting_unconfirmed`
      // carrying its stable `recoveryOpId` until server confirms that EXACT `recoveryOpId`!
      putDurableEntry(marked);
      const sel = currentSelectionOffsets();
      const targetFrom = from ?? sel.from;
      const targetTo = to ?? sel.to;
      const resolveToken = nextDomTxToken++;
      const liveAuth = callbacks.readAuthoritativeText();
      const liveAuthDoc = callbacks.readAuthoritativeMarkdown?.() ?? liveAuth;

      // For rejected multi-hunk or overlapping full drafts (`applyMode === "replace_document"`),
      // ALWAYS 3-way merge against `rejectedBaseBody` + `liveAuthDoc` (same Markdown
      // representation as `rejectedBaseBody` & `rejectedFullBody`, #127-2) so formatting
      // (e.g. `**abc**de` -> `**aXbc**Yde`) and newer concurrent edits (`Z`) are BOTH preserved,
      // and overlapping conflicts fail closed keeping the draft!
      let replaceWholeDoc = false;
      let textToInsert = entry.text;
      if (entry.reason === "save_conflict_rejected") {
        const candidateFull = entry.rejectedFullBody ?? entry.text;
        const computed = liveAuthDoc.length > 0
          ? extractIncrementalUnsavedDelta(liveAuthDoc, candidateFull)
          : { kind: "insert_delta" as const, text: candidateFull };
        if (computed.kind === "noop") {
          removeDurableEntries(new Set([entry.entryId]));
          return true;
        }
        const deltaNeedsMarkdownParse = computed.kind === "insert_delta"
          && Boolean(callbacks.applyTrustedReplace)
          && entry.rejectedBaseBody !== undefined
          && /[*_`~[\]#>\n]/u.test(computed.text);
        if (computed.kind === "insert_delta" && !deltaNeedsMarkdownParse) {
          textToInsert = computed.text;
          replaceWholeDoc = false;
        } else if (entry.applyMode === "replace_document" || deltaNeedsMarkdownParse) {
          if (entry.rejectedBaseBody !== undefined) {
            const merged = mergeThreeWayRejectedDraft(entry.rejectedBaseBody, liveAuthDoc, candidateFull);
            if (merged.kind === "conflict") {
              // Fail closed: newer live text overlaps the preserved draft, so keep BOTH safe!
              putDurableEntry(entry);
              return false;
            }
            if (merged.text === liveAuthDoc) {
              removeDurableEntries(new Set([entry.entryId]));
              return true;
            }
            textToInsert = merged.text;
            replaceWholeDoc = true;
          } else {
            // No recorded baseline -> fail closed instead of blindly overwriting live text!
            putDurableEntry(entry);
            return false;
          }
        }
      }

      if (replaceWholeDoc) {
        pendingReinsertTargetByOpId.set(entry.recoveryOpId, {
          from: 0,
          to: liveAuth.length,
          text: textToInsert,
          isWholeDocReplace: true,
        });
        if (callbacks.applyTrustedReplace) {
          const step = stepUnidirectionalKernel(kernelDocState, {
            kind: "authored_op",
            opBodyHash: BigInt(textToInsert.length + resolveToken * 31),
            opCommitNow: true,
          });
          kernelDocState = step.next;
          if (step.writePlanKind === "atomic_commit_plan") {
            recordAppliedToken(resolveToken);
            callbacks.applyTrustedReplace(textToInsert, resolveToken, entry.recoveryOpId);
          }
        } else {
          applyInsertOnce(0, liveAuth.length, textToInsert, resolveToken, entry.recoveryOpId);
        }
        if (pendingReinsertTargetByOpId.has(entry.recoveryOpId)) {
          pendingReinsertTargetByOpId.delete(entry.recoveryOpId);
          const appliedPlain = callbacks.readAuthoritativeText();
          liveReinsertSpans.set(entry.recoveryOpId, {
            from: 0,
            to: appliedPlain.length,
            text: appliedPlain,
          });
        }
        return true;
      }

      pendingReinsertTargetByOpId.set(entry.recoveryOpId, {
        from: targetFrom,
        to: targetTo,
        text: textToInsert,
      });
      applyInsertOnce(targetFrom, targetTo, textToInsert, resolveToken, entry.recoveryOpId);
      // If callback applied synchronously without calling `markTransactionApplied(tr)`,
      // register the live span directly as a fallback so `collectActiveRecoveryOpIds` tracks it.
      if (pendingReinsertTargetByOpId.has(entry.recoveryOpId)) {
        pendingReinsertTargetByOpId.delete(entry.recoveryOpId);
        liveReinsertSpans.set(entry.recoveryOpId, {
          from: targetFrom,
          to: targetFrom + textToInsert.length,
          text: textToInsert,
        });
      }
      return true;
    },
    collectActiveRecoveryOpIds(): readonly string[] {
      return orphanedPendingQueue
        .filter(
          (entry) =>
            entry.state === "inserting_unconfirmed" && liveReinsertSpans.has(entry.recoveryOpId),
        )
        .map((entry) => entry.recoveryOpId);
    },
    confirmOrphanedPendingCommitted(confirmedRecoveryOpIds: readonly string[]) {
      if (confirmedRecoveryOpIds.length === 0) return;
      const confirmedSet = new Set(confirmedRecoveryOpIds);
      const toRemove = new Set(
        orphanedPendingQueue
          .filter((entry) => confirmedSet.has(entry.recoveryOpId))
          .map((entry) => entry.entryId),
      );
      for (const opId of confirmedSet) {
        liveReinsertSpans.delete(opId);
      }
      if (toRemove.size === 0) return;
      removeDurableEntries(toRemove);
    },
    reconcileSettledRecoveryOpIds(settledRecoveryOpIds: readonly string[]) {
      reconcileSettledOpIdsInternal(settledRecoveryOpIds);
    },
    unlockUnverifiedOrphanedPending(txTokenOrEntryId: number | string): boolean {
      const idx = findOrphanedIndex(txTokenOrEntryId);
      if (idx === -1) return false;
      const entry = orphanedPendingQueue[idx];
      if (!entry || entry.state === "pending") return false;
      liveReinsertSpans.delete(entry.recoveryOpId);
      putDurableEntry({ ...entry, state: "pending" });
      return true;
    },
    discardOrphanedPending(txTokenOrEntryId: number | string): boolean {
      const idx = findOrphanedIndex(txTokenOrEntryId);
      if (idx === -1) return false;
      const entry = orphanedPendingQueue[idx];
      if (!entry) return false;
      removeDurableEntries(new Set([entry.entryId]));
      return true;
    },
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
      const appliedRecoveryOpId =
        idMeta && idMeta.seal === KERNEL_WRITE_PLAN_TOKEN ? idMeta.recoveryOpId : undefined;

      // Track liveness of all previously reinserted `recoveryOpId` spans across ANY subsequent
      // document mutation (including Undo or manual deletion!). If a reinserted span is undone/deleted,
      // remove it from `liveReinsertSpans` and revert its entry from `inserting_unconfirmed` -> `pending`
      // so a later unrelated save (e.g. `abc.`) NEVER clears the undone conflict entry!
      if (tr.docChanged && tr.docs.length > 0 && liveReinsertSpans.size > 0) {
        const prevDoc = tr.docs[0];
        const undoneOpIds: string[] = [];
        for (const [opId, span] of liveReinsertSpans.entries()) {
          if (opId === appliedRecoveryOpId) continue;
          if (span.structuralMarkdown !== undefined && span.from === 0 && span.to === 0) {
            // Structural-only recovery draft (e.g. `---` with 0 plain text, #163):
            // track liveness by checking whether the serialized Markdown still contains it.
            const liveMd = callbacks.readAuthoritativeMarkdown?.().trim() ?? "";
            if (!liveMd || !liveMd.includes(span.structuralMarkdown)) {
              undoneOpIds.push(opId);
            }
            continue;
          }
          const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, span.from, span.from < span.to);
          const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, span.to, false);
          const startRes = tr.mapping.mapResult(oldPmFrom, 1);
          const endRes = tr.mapping.mapResult(oldPmTo, -1);
          const liveSpanText = !startRes.deleted && !endRes.deleted && startRes.pos < endRes.pos
            ? tr.doc.textBetween(startRes.pos, endRes.pos, "\n", "\n")
            : "";
          // Require FULL intact text equality (#121): deleting even part of a recovered
          // snippet revokes its recoveryOpId so the partial save never clears the original entry!
          if (startRes.deleted || endRes.deleted || startRes.pos >= endRes.pos || liveSpanText !== span.text) {
            undoneOpIds.push(opId);
          } else {
            const nextFrom = flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos);
            const nextTo = Math.max(nextFrom, flatTextOffsetOfProseMirrorPos(tr.doc, endRes.pos));
            liveReinsertSpans.set(opId, { from: nextFrom, to: nextTo, text: span.text });
          }
        }
        for (const opId of undoneOpIds) {
          liveReinsertSpans.delete(opId);
          callbacks.onRecoveryOpRevoked?.(opId);
          const entry = orphanedPendingQueue.find(
            (item) => item.recoveryOpId === opId && item.state === "inserting_unconfirmed",
          );
          if (entry) {
            // Rotate `recoveryOpId` while preserving `entryId` (#129): the revoked attempt's ID
            // stays permanently tombstoned so no late FLUSH can resurrect it, while the user's
            // next explicit recovery on this same preserved draft mints a fresh settleable ID.
            let nextRecoveryOpId = makeOrphanedEntryId(nextDomTxToken++);
            if (nextRecoveryOpId === opId) nextRecoveryOpId = `${opId}-r${nextDomTxToken++}`;
            putDurableEntry({ ...entry, state: "pending", recoveryOpId: nextRecoveryOpId });
          }
        }
      }

      if (appliedRecoveryOpId && tr.docChanged && tr.docs.length > 0) {
        const pendingTarget = pendingReinsertTargetByOpId.get(appliedRecoveryOpId);
        pendingReinsertTargetByOpId.delete(appliedRecoveryOpId);
        if (pendingTarget) {
          if (pendingTarget.isWholeDocReplace) {
            const totalPlainLen = tr.doc.textContent.length;
            const livePmFrom = proseMirrorPosOfFlatTextOffset(tr.doc, 0, totalPlainLen > 0);
            const livePmTo = proseMirrorPosOfFlatTextOffset(tr.doc, totalPlainLen, false);
            liveReinsertSpans.set(appliedRecoveryOpId, {
              from: 0,
              to: totalPlainLen,
              text: totalPlainLen > 0 ? tr.doc.textBetween(livePmFrom, livePmTo, "\n", "\n") : "",
              ...(totalPlainLen === 0 ? { structuralMarkdown: pendingTarget.text.trim() } : {}),
            });
          } else {
            const prevDoc = tr.docs[0];
            const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, pendingTarget.from, pendingTarget.from < pendingTarget.to);
            const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, pendingTarget.to, false);
            const newPmFrom = tr.mapping.map(oldPmFrom, -1);
            const newPmTo = Math.max(newPmFrom, tr.mapping.map(oldPmTo, 1));
            liveReinsertSpans.set(appliedRecoveryOpId, {
              from: flatTextOffsetOfProseMirrorPos(tr.doc, newPmFrom),
              to: flatTextOffsetOfProseMirrorPos(tr.doc, newPmTo),
              text: pendingTarget.text,
            });
          }
        }
      }

      if (!idMeta || idMeta.seal !== KERNEL_WRITE_PLAN_TOKEN) {
        // Unrelated transaction (concurrent remote Yjs CRDT edit, another local edit,
        // completion, undo, etc.): NEVER consume `lastTrustedEnvelope` or mark any IME
        // candidate as applied! Instead, rebase any pending local offsets through `tr.mapping`.
        if (tr.docChanged && tr.docs.length > 0) {
          const prevDoc = tr.docs[0];
          if (lastTrustedEnvelope) {
            const assessed = assessUnrelatedAnchorConflict(
              tr,
              lastTrustedEnvelope.selectionStart,
              lastTrustedEnvelope.selectionEnd,
            );
            lastTrustedEnvelope = {
              ...lastTrustedEnvelope,
              preEditText: tr.doc.textContent,
              selectionStart: assessed.from,
              selectionEnd: assessed.to,
              anchorOrphaned:
                lastTrustedEnvelope.anchorOrphaned || assessed.decision !== "apply_at_anchor",
            };
          }
          if (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate") {
            const assessed = assessUnrelatedAnchorConflict(
              tr,
              imeState.targetFrom,
              imeState.targetTo,
            );
            const conflictRes = reduceImeEnvelope(imeState, {
              kind: "anchor_conflict",
              isTrusted: true,
              isComposing: imeState.core.phase === "composing",
              data: null,
              targetFrom: assessed.from,
              targetTo: assessed.to,
              anchorItemLive: assessed.anchorItemLive,
              targetSpanOverlapped: assessed.targetSpanOverlapped,
            });
            imeState = conflictRes.next;
            const appliedSpan = imeAppliedBySession.get(imeState.core.sessionId);
            if (appliedSpan) {
              const spanPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, appliedSpan.from, appliedSpan.from < appliedSpan.to);
              const spanPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, appliedSpan.to, false);
              const mappedSpanFrom = tr.mapping.map(spanPmFrom, 1);
              const mappedSpanTo = Math.max(mappedSpanFrom, tr.mapping.map(spanPmTo, -1));
              imeAppliedBySession.set(imeState.core.sessionId, {
                updateSeq: appliedSpan.updateSeq,
                from: flatTextOffsetOfProseMirrorPos(tr.doc, mappedSpanFrom),
                to: flatTextOffsetOfProseMirrorPos(tr.doc, mappedSpanTo),
              });
            }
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
        const prevApplied = imeAppliedBySession.get(idMeta.imeSessionId);
        if (!prevApplied || idMeta.imeUpdateSeq >= prevApplied.updateSeq) {
          let nextFrom = prevApplied ? prevApplied.from : imeState.targetFrom;
          let nextTo = prevApplied ? prevApplied.to : imeState.targetTo;
          if (tr.docChanged && tr.docs.length > 0) {
            const prevDoc = tr.docs[0];
            const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, nextFrom, nextFrom < nextTo);
            const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, nextTo, false);
            // Expansion mapping: start sticks left (-1), end sticks right (+1) to enclose the applied candidate.
            const newPmFrom = tr.mapping.map(oldPmFrom, -1);
            const newPmTo = Math.max(newPmFrom, tr.mapping.map(oldPmTo, 1));
            nextFrom = flatTextOffsetOfProseMirrorPos(tr.doc, newPmFrom);
            nextTo = flatTextOffsetOfProseMirrorPos(tr.doc, newPmTo);
          }
          imeAppliedBySession.set(idMeta.imeSessionId, {
            updateSeq: idMeta.imeUpdateSeq,
            from: nextFrom,
            to: nextTo,
          });
        }
        if (imeAppliedBySession.size > 64) {
          const oldest = imeAppliedBySession.keys().next().value;
          if (oldest !== undefined) imeAppliedBySession.delete(oldest);
        }
      }
    },
    isTransactionApplied: (txToken: number) => appliedTxTokens.has(txToken),
    verifyDomBatchOrRecover(observedDomText: string) {
      const env = lastTrustedEnvelope;
      lastTrustedEnvelope = null;
      const authText = callbacks.readAuthoritativeText();

      if (env && env.anchorOrphaned && !appliedTxTokens.has(env.txToken)) {
        if (env.data) {
          recordOrphanedPending({
            text: env.data,
            txToken: env.txToken,
            reason: "anchor_deleted",
          });
        }
        if (observedDomText !== authText) {
          callbacks.reconcileDomFromAuthoritative(authText);
        }
        return { accepted: false, tampered: false, resultingText: authText };
      }

      // If DOM already equals the authoritative editor document (e.g. after Undo/Backspace/normal
      // ProseMirror flush), there is zero DOM tamper and zero un-flushed text to replay!
      if (normalizeDomSpaces(observedDomText) === normalizeDomSpaces(authText)) {
        return { accepted: true, tampered: false, resultingText: authText };
      }

      if (!env || appliedTxTokens.has(env.txToken)) {
        callbacks.onTamperRejected?.({ expected: authText, observed: observedDomText });
        callbacks.reconcileDomFromAuthoritative(authText);
        return { accepted: false, tampered: true, resultingText: authText };
      }

      const insertStr = env.data ?? "";
      // Consult Z3-proved `OpId` ledger for pure insertions so already-settled txTokens
      // stay permanently idempotent even if a later Undo erased the characters from `authText`.
      if (env.selectionStart === env.selectionEnd) {
        const ledgerCheck = applySemanticInsertWithLedger({
          currentDoc: authText,
          currentVersion: Number(kernelDocState.committedVersion),
          settled: settledLedger,
          op: {
            opId: `dom-tx-${env.txToken}`,
            clientSeq: env.txToken,
            prevOpId: null,
            dependsOnOpId: null,
            basePos: env.selectionStart,
            insertText: insertStr,
            leftCtx: "",
            rightCtx: "",
            anchorItemLive: !env.anchorOrphaned,
          },
          remoteDiffsSinceBase: [],
          hasCausalDiff: true,
          targetSpanOverlapped: env.anchorOrphaned,
          undoOccurredLater: false,
        });
        if (ledgerCheck.status === "idempotent_skip") {
          callbacks.reconcileDomFromAuthoritative(authText);
          return { accepted: true, tampered: false, resultingText: authText };
        }
      }
      const expectedText =
        env.preEditText.slice(0, env.selectionStart)
        + insertStr
        + env.preEditText.slice(env.selectionEnd);

      if (normalizeDomSpaces(observedDomText) === normalizeDomSpaces(expectedText)) {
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
      destroyed = true;
      // NEVER overwrite storage with a stale whole-list snapshot on destroy (which would
      // clobber entries persisted by sibling windows). Only retry writing any individual
      // entry that previously failed to persist.
      const unpersisted = orphanedPendingQueue.filter(
        (entry) => entry.storageStatus === "unpersisted_storage_failed",
      );
      for (const entry of unpersisted) {
        if (callbacks.orphanedPendingStore?.putEntry) {
          callbacks.orphanedPendingStore.putEntry(entry);
        }
      }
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
