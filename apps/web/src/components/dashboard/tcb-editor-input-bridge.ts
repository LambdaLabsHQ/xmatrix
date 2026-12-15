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
import { ifcLiveAnchorRebaseMode } from "@xmatrix/core-mbt";
import {
  FOREIGN_EDITOR_UI_ATTR,
  isTargetOwnedByEditorDom,
} from "@/components/document/editor-foreign-ui";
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

export { isTargetOwnedByEditorDom };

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
      if (
        el.getAttribute?.("contenteditable") === "false"
        || el.getAttribute?.(FOREIGN_EDITOR_UI_ATTR) === "true"
        || el.classList?.contains?.("ProseMirror-widget")
        || el.classList?.contains?.("ProseMirror")
        || el.hasAttribute?.("data-inline-comment-slot")
        || el.hasAttribute?.("data-flow-embed-slot-key")
        || el.getAttribute?.("data-memory-embed") === "true"
        || el.getAttribute?.("data-testid") === "page-program-open-cards"
        || el.classList?.contains?.("page-github-file")
      ) {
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
const domPendingNativeFlushers = new WeakMap<HTMLElement, () => void>();

/**
 * Flush any ProseMirror `DOMObserver.flushSoon()` batch (such as Android Chrome's
 * 20ms deferred `deleteContentBackward` flush) while its trusted native input
 * envelope is still active, before unmount verification or the next input turn.
 */
export function flushPendingTcbNativeEdit(view: EditorView | null | undefined): void {
  if (!view || view.isDestroyed) return;
  domPendingNativeFlushers.get(view.dom)?.();
}

type ProseMirrorDomObserverLike = {
  readonly flushingSoon?: number;
  readonly forceFlush?: () => void;
  readonly flush?: () => void;
};

function getProseMirrorDomObserver(view: EditorView | null): ProseMirrorDomObserverLike | null {
  if (!view || view.isDestroyed) return null;
  return (view as EditorView & { domObserver?: ProseMirrorDomObserverLike }).domObserver ?? null;
}

function isTrustedDeletionInputType(inputType: string): boolean {
  return inputType.startsWith("delete") && inputType !== "deleteCompositionText";
}

function isPureTextDeletion(prevText: string, nextText: string): boolean {
  const prevNorm = normalizeDomSpaces(prevText);
  const nextNorm = normalizeDomSpaces(nextText);
  if (nextNorm.length > prevNorm.length) return false;
  const { lcp, lcs } = computeWholeDocDiffBounds(prevNorm, nextNorm);
  return lcp + lcs >= nextNorm.length;
}

// ProseMirror's Android `beforeinput(deleteContentBackward)` handler defers DOM
// sync via `domObserver.flushSoon()` (20ms) and arms a 50ms fallback delete when
// Chrome/Firefox Android fails to mutate after an uneditable node. Keep the
// trusted delete envelope alive long enough for both timers (consumed immediately
// on the first verified deletion transaction).
const DEFERRED_NATIVE_DELETE_CLEAR_MS = 150;
const DEFERRED_FLUSH_RECHECK_MS = 30;
const MAX_DEFERRED_FLUSH_WAIT_MS = 250;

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
  readonly capturedAt: number;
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

function computeWholeDocDiffBounds(
  prevText: string,
  nextText: string,
): { readonly lcp: number; readonly lcs: number; readonly prevChangeEnd: number; readonly delta: number } {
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
  return {
    lcp,
    lcs,
    prevChangeEnd: prevText.length - lcs,
    delta: nextText.length - prevText.length,
  };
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
  const { lcp, prevChangeEnd, delta } = computeWholeDocDiffBounds(prevText, nextText);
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
 * Maps a single caret offset across a whole-document diff: positions before the
 * changed region stay put, positions after shift by `delta`, and positions inside
 * a concurrently replaced/deleted region collapse cleanly onto the end of the
 * remote change (`lcp` for pure deletion, `nextText.length - lcs` for replacement).
 */
function mapCaretAcrossWholeDocDiff(
  prevText: string,
  nextText: string,
  pos: number,
): number {
  const clamped = Math.max(0, Math.min(pos, prevText.length));
  const { lcp, lcs, prevChangeEnd, delta } = computeWholeDocDiffBounds(prevText, nextText);
  if (clamped <= lcp) return clamped;
  if (clamped >= prevChangeEnd) {
    return Math.max(0, Math.min(nextText.length, clamped + delta));
  }
  return Math.max(0, Math.min(nextText.length, nextText.length - lcs));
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
  let pendingClearDeferredBySyncDepth = false;
  let trustedSyncEventDepth = 0;
  let beforeInputConsumedInTurn = false;
  let inSyntheticDeleteKeydown = false;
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

  const flushPendingDeferredDomObserver = (liveView: EditorView | null) => {
    if (!liveView || liveView.isDestroyed || !pendingTrusted) return;
    const observer = getProseMirrorDomObserver(liveView);
    if (!observer || (observer.flushingSoon ?? -1) < 0) return;
    observer.forceFlush?.();
  };

  // Use macrotask `setTimeout(..., 0)` (NEVER `Promise.resolve().then(...)`) so the
  // trusted browser envelope stays alive through DOM mutation and ProseMirror's
  // `MutationObserver` (`DOMObserver.flush`) microtask — including CJK `Input.insertText`
  // turns that fire `beforeinput` -> DOM mutate -> `input` without a preceding `keydown`.
  // For deletion inputs (notably Android `deleteContentBackward`, where ProseMirror schedules
  // `domObserver.flushSoon()` at 20ms and a fallback delete at 50ms), keep the envelope alive
  // until the deferred flush completes or the bounded window expires.
  const schedulePendingClear = (captured: PendingTrustedNativeInput, explicitDelayMs?: number) => {
    if (pendingClearTimer !== null) {
      clearTimeout(pendingClearTimer);
    }
    pendingClearDeferredBySyncDepth = false;
    const delayMs = explicitDelayMs ?? (
      isTrustedDeletionInputType(captured.inputType)
        ? DEFERRED_NATIVE_DELETE_CLEAR_MS
        : 0
    );
    pendingClearTimer = setTimeout(() => {
      pendingClearTimer = null;
      if (
        pendingTrusted === captured
        && activeView
        && !activeView.isDestroyed
        && (getProseMirrorDomObserver(activeView)?.flushingSoon ?? -1) >= 0
        && Date.now() - captured.capturedAt < MAX_DEFERRED_FLUSH_WAIT_MS
      ) {
        schedulePendingClear(captured, DEFERRED_FLUSH_RECHECK_MS);
        return;
      }
      beforeInputConsumedInTurn = false;
      if (endDictationOnTurnComplete) {
        endDictationOnTurnComplete = false;
        activeDictationSpan = null;
      }
      if (pendingTrusted === captured) {
        if (trustedSyncEventDepth === 0) {
          pendingTrusted = null;
          sawPlainKeydownInTurn = false;
        } else {
          pendingClearDeferredBySyncDepth = true;
        }
      }
    }, delayMs);
  };

  const onBeforeInput = (event: Event) => {
    if (!event.isTrusted) return;
    const view = activeView;
    const liveView = view && !view.isDestroyed ? view : null;
    if (liveView && !isTargetOwnedByEditorDom(liveView.dom, event.target)) return;
    flushPendingDeferredDomObserver(liveView);
    beforeInputConsumedInTurn = false;
    const ie = event as InputEvent;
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
      capturedAt: Date.now(),
    };
    pendingTrusted = captured;
    schedulePendingClear(captured);
  };

  const onBlurResetDictation = (event: Event) => {
    if (activeView && !activeView.isDestroyed && !isTargetOwnedByEditorDom(activeView.dom, event.target)) return;
    activeDictationSpan = null;
    endDictationOnTurnComplete = false;
  };

  const onTrustedEvent = (event: Event) => {
    if (!event.isTrusted) return;
    if (
      activeView
      && !activeView.isDestroyed
      && !isTargetOwnedByEditorDom(activeView.dom, event.target, {
        allowTaskCheckbox: event.type === "click",
      })
    ) {
      return;
    }
    if (event.type === "click") {
      const target = event.target;
      if (!(target instanceof HTMLInputElement && target.type === "checkbox")) return;
    }
    if (event.type === "keydown") {
      flushPendingDeferredDomObserver(activeView);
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
        capturedAt: Date.now(),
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
      domPendingNativeFlushers.set(dom, () => {
        flushPendingDeferredDomObserver(activeView);
      });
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
          pendingClearDeferredBySyncDepth = false;
          activeDictationSpan = null;
          endDictationOnTurnComplete = false;
          sawPlainKeydownInTurn = false;
          trustedSyncEventDepth = 0;
          beforeInputConsumedInTurn = false;
          inSyntheticDeleteKeydown = false;
          domPendingNativeFlushers.delete(dom);
          dom.removeEventListener("beforeinput", onBeforeInput, true);
          dom.removeEventListener("blur", onBlurResetDictation, true);
          for (const evt of otherNativeEvents) {
            dom.removeEventListener(evt, onTrustedEvent, true);
          }
        },
      };
    },
    props: {
      handleKeyDown(_view, event) {
        if (
          pendingTrusted
          && isTrustedDeletionInputType(pendingTrusted.inputType)
          && (event.key === "Backspace" || event.key === "Delete")
        ) {
          inSyntheticDeleteKeydown = true;
          queueMicrotask(() => {
            inSyntheticDeleteKeydown = false;
          });
        }
        return false;
      },
      handleDOMEvents: {
        keydown(view, event) {
          if (event.isTrusted && isTargetOwnedByEditorDom(view.dom, event.target)) {
            trustedSyncEventDepth += 1;
            setTimeout(() => {
              trustedSyncEventDepth = Math.max(0, trustedSyncEventDepth - 1);
              if (trustedSyncEventDepth === 0 && pendingClearDeferredBySyncDepth && pendingClearTimer === null) {
                pendingClearDeferredBySyncDepth = false;
                pendingTrusted = null;
                sawPlainKeydownInTurn = false;
              }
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
          !isInputRuleTr
          && trusted
          && isTrustedDeletionInputType(trusted.inputType)
          && !trusted.isComposing
          && !inSyntheticDeleteKeydown
          && !isPureTextDeletion(trusted.preEditText, tr.doc.textContent)
        ) {
          // A trusted native delete (`deleteContentBackward`, etc.) stays open across
          // ProseMirror's deferred Android flush timers, so never let an unrelated
          // text-inserting transaction piggyback on a no-op delete window.
          callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
          return false;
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
          const activeIme = tracker.getActiveImeSession();
          const isComp =
            tr.getMeta("composition") !== undefined
            || trusted?.inputType === "insertCompositionText"
            || (activeIme !== null && (
              Boolean(trusted?.isComposing)
              || trusted?.inputType === "compositionupdate"
              || trusted?.inputType === "compositionend"
              || trusted?.inputType === "input"
            ));
          if (isComp) {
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
}

export interface DomBridgeCallbacks {
  readonly readAuthoritativeText: () => string;
  readonly applyTrustedInsert: (
    from: number,
    to: number,
    text: string,
    txToken: number,
  ) => void;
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
  readonly verifyDomBatchOrRecover: (observedDomText: string) => {
    readonly accepted: boolean;
    readonly tampered: boolean;
    readonly resultingText: string;
  };
  readonly destroy: () => void;
}

/**
 * Real-time CRDT collaborative anchor rebasing across an unrelated/remote
 * ProseMirror transaction (e.g. Yjs sync from a collaborator or Agent).
 *
 * Delegates to Z3-verified `ifcLiveAnchorRebaseMode`:
 *   - Collapsed caret (`prevFrom === prevTo`) ALWAYS maps cleanly to the
 *     surviving caret offset (`insert_at_mapped_caret`).
 *   - Non-empty selection (`prevFrom < prevTo`) stays `[mappedFrom, mappedTo]`
 *     ONLY when completely untouched (`replace_intact_selection`); if a
 *     collaborator modified or deleted any part of it, the range collapses
 *     cleanly to `[mappedFrom, mappedFrom]` so the user's confirmed input lands
 *     directly in the live document without overwriting remote edits and without
 *     ever quarantining keystrokes into a conflict banner.
 */
function rebaseLiveAnchorAcrossTransaction(
  tr: Transaction,
  prevFrom: number,
  prevTo: number,
): {
  readonly from: number;
  readonly to: number;
  readonly collapsed: boolean;
} {
  const prevDoc = tr.docs[0];
  const prevText = prevDoc.textContent;
  const nextText = tr.doc.textContent;
  const isSelection = prevFrom < prevTo;
  const oldPmFrom = proseMirrorPosOfFlatTextOffset(prevDoc, prevFrom, isSelection);
  const oldPmTo = proseMirrorPosOfFlatTextOffset(prevDoc, prevTo, false);
  const startRes = tr.mapping.mapResult(oldPmFrom, 1);
  const endRes = tr.mapping.mapResult(oldPmTo, -1);

  if (!isSelection) {
    const mappedFrom = startRes.deleted
      ? mapCaretAcrossWholeDocDiff(prevText, nextText, prevFrom)
      : flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos);
    // Z3-verified invariant: collapsed carets ALWAYS resolve to `insert_at_mapped_caret`.
    ifcLiveAnchorRebaseMode({
      isSelection: false,
      anchorIntact: !startRes.deleted,
      textUnchanged: !startRes.deleted,
    });
    return { from: mappedFrom, to: mappedFrom, collapsed: true };
  }

  let anchorIntact = !startRes.deleted && !endRes.deleted && startRes.pos < endRes.pos;
  let textUnchanged = false;
  let mappedFrom = flatTextOffsetOfProseMirrorPos(tr.doc, startRes.pos);
  let mappedTo = Math.max(mappedFrom, flatTextOffsetOfProseMirrorPos(tr.doc, endRes.pos));

  if (anchorIntact) {
    const prevSlice = prevDoc.textBetween(oldPmFrom, oldPmTo, "\n", "\n");
    const nextSlice = tr.doc.textBetween(startRes.pos, endRes.pos, "\n", "\n");
    textUnchanged = nextSlice === prevSlice;
  } else {
    // Whole-document ReplaceStep fallback (e.g. `y-prosemirror` syncing a full paragraph/doc):
    // preserve the exact selection span if the diff proves the selected text is untouched.
    const prevSliceText = prevText.slice(prevFrom, prevTo);
    const diffSpan = mapSpanAcrossWholeDocDiff(prevText, nextText, {
      start: prevFrom,
      end: prevTo,
      text: prevSliceText,
    });
    if (diffSpan) {
      anchorIntact = true;
      textUnchanged = true;
      mappedFrom = diffSpan.start;
      mappedTo = diffSpan.end;
    } else {
      mappedFrom = mapCaretAcrossWholeDocDiff(prevText, nextText, prevFrom);
      mappedTo = mappedFrom;
    }
  }

  const mode = ifcLiveAnchorRebaseMode({
    isSelection: true,
    anchorIntact,
    textUnchanged,
  });
  if (mode === "replace_intact_selection") {
    return { from: mappedFrom, to: mappedTo, collapsed: false };
  }
  const caretPos = anchorIntact
    ? mappedFrom
    : mapCaretAcrossWholeDocDiff(prevText, nextText, prevFrom);
  return { from: caretPos, to: caretPos, collapsed: true };
}

export function attachTcbDomInputEnvelope(
  dom: HTMLElement,
  callbacks: DomBridgeCallbacks,
): DomEnvelopeController {
  let nextDomTxToken = 1;
  let imeState: ImeEnvelopeState = createInitialImeEnvelopeState();
  let kernelDocState = createInitialIfcDocState();
  let lastTrustedEnvelope: TrustedDomEnvelope | null = null;
  let lastImeSessionTxToken: number | null = null;
  let imeCandidateUpdateSeq = 0;
  let textInputToken: number | null = null;
  let nativeCommitTimer: ReturnType<typeof setTimeout> | undefined;
  const appliedTxTokens = new Set<number>();
  const settledLedger: SettledOpEntry[] = [];
  const imeAppliedBySession = new Map<
    number,
    { readonly updateSeq: number; readonly from: number; readonly to: number }
  >();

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
    callbacks.applyTrustedInsert(from, to, text, txToken);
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
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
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
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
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
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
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

  function confirmCandidate(targetFrom: number, targetTo: number, data: string | null) {
    const res = reduceImeEnvelope(imeState, {
      kind: "independent_trusted_confirm",
      isTrusted: true,
      isComposing: false,
      data,
      targetFrom,
      targetTo,
    });
    runEffects(res.effects);
    transitionImeState(res.next);
  }

  const onBeforeInput = (e: InputEvent) => {
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
    // If a prior trusted native deletion (e.g. Android `deleteContentBackward`) is still
    // waiting on ProseMirror's 20ms `flushSoon()`, commit it into EditorState before
    // comparing DOM vs authoritative text so rapid Backspace never looks like DOM tamper.
    domPendingNativeFlushers.get(dom)?.();
    textInputToken = null;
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
      confirmCandidate(sel.from, sel.to, e.data);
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
      };
      lastTrustedEnvelope = captured;
    } else {
      // Non-insert native edits (deleteContentBackward, insertParagraph, etc.) supersede any prior insert envelope.
      lastTrustedEnvelope = null;
    }
  };

  // Blink emits a trusted textInput on acceptance, but not on pre-edit updates.
  // Its trailing compositionend may be untrusted even for a native IME. Keep
  // the identity of the accepted update, never text from the end event.
  const onTextInput = (event: Event) => {
    if (event.isTrusted && event.target === dom && imeState.core.phase === "composing"
      && "data" in event && event.data && event.data === imeState.candidateText) {
      textInputToken = lastImeSessionTxToken;
    }
  };

  const onInputSettled = (event: Event) => {
    const token = textInputToken;
    textInputToken = null;
    if (token !== null && token === lastImeSessionTxToken && event.isTrusted && event.target === dom
      && (event as InputEvent).inputType === "insertCompositionText"
      && (event as InputEvent).data === imeState.candidateText) {
      // Wait for the native edit to land before acknowledging it. A newer
      // candidate, cancellation or already-trusted end invalidates the token.
      clearTimeout(nativeCommitTimer);
      nativeCommitTimer = setTimeout(() => {
        if (imeState.core.phase !== "uncertain_candidate" || token !== lastImeSessionTxToken
          || imeAppliedBySession.get(imeState.core.sessionId)?.updateSeq !== imeCandidateUpdateSeq) return;
        confirmCandidate(imeState.targetFrom, imeState.targetTo, null);
        callbacks.onNativeImeCommit?.();
      }, 0);
    }
    // Do NOT clear `lastTrustedEnvelope` merely because `input` fired or `readAuthoritativeText()`
    // changed (a concurrent remote CRDT edit could change `readAuthoritativeText()` in the same
    // tick!). Only a transaction carrying the matching `txToken` via `markTransactionApplied(tr)`
    // (or a subsequent trusted user edit/shortcut) may consume `lastTrustedEnvelope`.
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.isTrusted) return;
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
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
      confirmCandidate(sel.from, sel.to, null);
    }
  };

  const onDocumentPointerDown = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    const target = e.target as Node | null;
    if (target && !isTargetOwnedByEditorDom(dom, target)) {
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
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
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
  dom.addEventListener("textInput", onTextInput, true);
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
        // candidate as applied! Rebase any pending live offsets cleanly through CRDT / `tr.mapping`.
        if (tr.docChanged && tr.docs.length > 0) {
          if (lastTrustedEnvelope) {
            const rebased = rebaseLiveAnchorAcrossTransaction(
              tr,
              lastTrustedEnvelope.selectionStart,
              lastTrustedEnvelope.selectionEnd,
            );
            lastTrustedEnvelope = {
              ...lastTrustedEnvelope,
              preEditText: tr.doc.textContent,
              selectionStart: rebased.from,
              selectionEnd: rebased.to,
            };
          }
          if (imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate") {
            const rebased = rebaseLiveAnchorAcrossTransaction(
              tr,
              imeState.targetFrom,
              imeState.targetTo,
            );
            const rebasedRes = reduceImeEnvelope(imeState, {
              kind: "rebase_anchor",
              isTrusted: true,
              isComposing: imeState.core.phase === "composing",
              data: null,
              targetFrom: rebased.from,
              targetTo: rebased.to,
            });
            imeState = rebasedRes.next;
            const appliedSpan = imeAppliedBySession.get(imeState.core.sessionId);
            if (appliedSpan) {
              const rebasedSpan = rebaseLiveAnchorAcrossTransaction(tr, appliedSpan.from, appliedSpan.to);
              if (appliedSpan.from < appliedSpan.to && rebasedSpan.collapsed) {
                // The remote edit modified or deleted the previously applied pre-edit candidate:
                // drop the stale applied span so confirmation inserts cleanly at the collapsed caret
                // without overwriting remote text.
                imeAppliedBySession.delete(imeState.core.sessionId);
              } else {
                imeAppliedBySession.set(imeState.core.sessionId, {
                  updateSeq: appliedSpan.updateSeq,
                  from: rebasedSpan.from,
                  to: rebasedSpan.to,
                });
              }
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
            anchorItemLive: true,
          },
          remoteDiffsSinceBase: [],
          hasCausalDiff: true,
          targetSpanOverlapped: false,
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
      lastTrustedEnvelope = null;
      clearTimeout(nativeCommitTimer);
      domInputTrackers.delete(dom);
      dom.removeEventListener("compositionstart", onCompositionStart, true);
      dom.removeEventListener("compositionupdate", onCompositionUpdate, true);
      dom.removeEventListener("compositionend", onCompositionEnd, true);
      dom.removeEventListener("beforeinput", onBeforeInput, true);
      dom.removeEventListener("textInput", onTextInput, true);
      dom.removeEventListener("input", onInputSettled, false);
      dom.removeEventListener("keydown", onKeyDown, true);
      dom.removeEventListener("blur", onBlur, true);
      dom.ownerDocument?.removeEventListener("pointerdown", onDocumentPointerDown, true);
    },
  };
}
