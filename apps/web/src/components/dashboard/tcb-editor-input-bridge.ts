/**
 * Minimal TCB Editor Input Bridge (`tcb-editor-input-bridge.ts`).
 *
 * Physical enforcement boundary sitting directly in front of ProseMirror:
 *   1. Explicit application commands: only transactions sealed by the editor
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
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
  yUndoPluginKey,
} from "y-prosemirror";
import { isDocumentCommand, sealDocumentCommand } from "../document/document-transaction";
import { documentNativeKeyProps, flushViewDomObserver, isDirectDeletion, type DocumentKeyHandlers } from "../document/document-native-input";
import { ifcLiveAnchorRebaseMode, ifcNativeDeleteStart } from "@xmatrix/core-mbt";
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
  type ImeInputEvent,
  type LiveTokenPinInput,
  type PinnedCompletionPlan,
  type SettledOpEntry,
} from "./tcb-editor-pure-reducers";

// Only an identified, accepted transaction may confirm a DOM edit.
const INPUT_IDENTITY_SEAL = Symbol("xmatrix.tcb.inputIdentity");
export { sealKeymapCommands } from "../document/document-transaction";
export { isTargetOwnedByEditorDom };

export interface TcbInputIdentity {
  readonly txToken?: number;
  readonly imeSessionId?: number;
  readonly imeUpdateSeq?: number;
}

interface TcbInputIdentityMeta extends TcbInputIdentity {
  readonly seal: typeof INPUT_IDENTITY_SEAL;
}

const tcbInputIdentityMetaKey = new PluginKey<TcbInputIdentityMeta>("xmatrix.tcb.inputIdentity");

interface DomActiveInputTracker {
  readonly tokenFor: (event: Event) => number;
  readonly getActiveImeSession: () => {
    readonly sessionId: number;
    readonly updateSeq: number;
    readonly txToken: number | null;
  } | null;
}

const normalizeDomSpaces = (text: string): string => text.replace(/\u00a0/gu, " ");

const REJECTED_PIN_PLAN: PinnedCompletionPlan = {
  allowed: false,
  verdict: "reject_deleted_item",
  replaceFrom: 0,
  replaceTo: 0,
  insertText: "",
};

type YSyncBindingState = {
  doc?: Parameters<typeof relativePositionToAbsolutePosition>[0];
  type?: Parameters<typeof absolutePositionToRelativePosition>[1];
  binding?: {
    type: Parameters<typeof absolutePositionToRelativePosition>[1];
    mapping: Parameters<typeof absolutePositionToRelativePosition>[2];
  };
};

function readYSyncState(state: EditorState): YSyncBindingState | undefined {
  return ySyncPluginKey.getState(state) as YSyncBindingState | undefined;
}

function bindDomListeners(
  target: EventTarget | null | undefined,
  entries: ReadonlyArray<readonly [string, EventListener, boolean]>,
): () => void {
  if (!target) return () => {};
  for (const [type, listener, capture] of entries) {
    target.addEventListener(type, listener, capture);
  }
  return () => {
    for (const [type, listener, capture] of entries) {
      target.removeEventListener(type, listener, capture);
    }
  };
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
    if (node.nodeType !== 1) return;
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
    for (let child: ChildNode | null = el.firstChild; child; child = child.nextSibling) walk(child);
  };
  for (let child: ChildNode | null = dom.firstChild; child; child = child.nextSibling) walk(child);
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
 * Tracks every document mutation via `tr.mapping.mapResult` so deleting or prepending
 * an identical trigger token never hijacks the original pinned span.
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
        if (!prev || !tr.docChanged || prev.itemDeleted) return prev;

        const startRes = tr.mapping.mapResult(prev.from, 1);
        const endRes = tr.mapping.mapResult(prev.to, -1);
        const firstCharEndRes = tr.mapping.mapResult(Math.min(prev.from + 1, prev.to), -1);
        if (
          startRes.deleted
          || endRes.deleted
          || firstCharEndRes.deleted
          || startRes.pos >= endRes.pos
          || startRes.pos >= firstCharEndRes.pos
        ) {
          return {
            ...prev,
            from: Math.max(0, startRes.pos),
            to: Math.max(0, endRes.pos),
            itemDeleted: true,
            firstItemMatches: false,
          };
        }

        const firstCharNow = tr.doc.textBetween(startRes.pos, Math.min(startRes.pos + 1, tr.doc.content.size), "\n", "\n");
        return {
          ...prev,
          from: startRes.pos,
          to: endRes.pos,
          itemDeleted: false,
          firstItemMatches: prev.firstItemMatches && firstCharNow === prev.expectedTriggerText.slice(0, 1),
        };
      },
    },
  });
}

export function pinTokenAnchor(view: EditorView, from: number, to: number, expectedTriggerText: string): void {
  if (!view.isDestroyed) {
    view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, {
      kind: "pin",
      from,
      to,
      expectedTriggerText,
    } satisfies TokenPinMeta));
  }
}

export function clearTokenAnchor(view: EditorView): void {
  if (!view.isDestroyed) {
    view.dispatch(view.state.tr.setMeta(tcbTokenPinPluginKey, { kind: "clear" } satisfies TokenPinMeta));
  }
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
  if (!livePin) return REJECTED_PIN_PLAN;
  const result = dispatchPinnedCompletion(view, livePin, candidateReplacement);
  clearTokenAnchor(view);
  return result;
}

/**
 * Exact conversion from a flat `doc.textContent` character offset to a valid
 * ProseMirror document position inside the owning text/paragraph node.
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

  return resolved ?? lastTextEndPos ?? Math.min(1, doc.content.size);
}

/** Exact inverse of `proseMirrorPosOfFlatTextOffset` across multi-paragraph docs. */
export function flatTextOffsetOfProseMirrorPos(doc: PmNode, pmPos: number): number {
  const clamped = Math.max(0, Math.min(pmPos, doc.content.size));
  let acc = 0;
  doc.nodesBetween(0, clamped, (node, pos) => {
    if (node.isText && node.text) {
      const end = pos + node.text.length;
      acc += clamped >= end ? node.text.length : Math.max(0, clamped - pos);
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
  readonly event: Event;
  readonly inputType: string;
  readonly data: string | null;
  readonly isComposing: boolean;
  readonly hasExplicitRange: boolean;
  readonly fromKeydown: boolean;
  readonly preEditText: string;
  readonly selFrom: number;
  readonly selTo: number;
}

/** Compare the complete prefix and suffix, not just the change in length. */
function matchesDeletion(input: PendingTrustedNativeInput, tr: Transaction): boolean {
  const before = normalizeDomSpaces(input.preEditText);
  const after = normalizeDomSpaces(tr.doc.textContent);
  const start = ifcNativeDeleteStart({
    before: before.length,
    after: after.length,
    start: flatTextOffsetOfProseMirrorPos(tr.before, input.selFrom),
    end: flatTextOffsetOfProseMirrorPos(tr.before, input.selTo),
    backward: input.inputType.endsWith("Backward"),
  });
  return start >= 0 && before.slice(0, start) + before.slice(start + before.length - after.length) === after;
}

function resolveBeforeInputProseMirrorRange(
  view: EditorView,
  event: InputEvent,
): { readonly from: number; readonly to: number; readonly hasExplicitRange: boolean } {
  if (typeof event.getTargetRanges === "function") {
    try {
      const first = event.getTargetRanges()?.[0] ?? null;
      if (first && view.dom.contains(first.startContainer) && view.dom.contains(first.endContainer)) {
        const startPos = view.posAtDOM(first.startContainer, first.startOffset);
        const endPos = view.posAtDOM(first.endContainer, first.endOffset);
        return { from: Math.min(startPos, endPos), to: Math.max(startPos, endPos), hasExplicitRange: true };
      }
    } catch {
      // Fall back to EditorState selection if the StaticRange cannot be mapped cleanly.
    }
  }
  return { from: view.state.selection.from, to: view.state.selection.to, hasExplicitRange: false };
}

/**
 * Bounded fallback for iOS WebKit Dictation hypothesis updates with collapsed/empty
 * `getTargetRanges()`, replacing strictly inside `[minReplaceStart, flatTo]`.
 */
function matchBoundedDictationReplacementStart(
  preEditText: string,
  flatFrom: number,
  flatTo: number,
  minReplaceStart: number,
  data: string,
  observed: string,
): number | null {
  if (data.length === 0 || flatFrom !== flatTo || minReplaceStart < 0 || minReplaceStart >= flatFrom) return null;
  const tail = preEditText.slice(flatTo);
  if (!observed.endsWith(tail)) return null;
  const headObserved = observed.slice(0, observed.length - tail.length);
  if (!headObserved.endsWith(data)) return null;
  const replaceStart = headObserved.length - data.length;
  if (replaceStart < minReplaceStart || replaceStart >= flatFrom) return null;
  return headObserved.slice(0, replaceStart) === preEditText.slice(0, replaceStart) ? replaceStart : null;
}

function computeWholeDocDiffBounds(
  prevText: string,
  nextText: string,
): { readonly lcp: number; readonly lcs: number; readonly prevChangeEnd: number; readonly delta: number } {
  const minLen = Math.min(prevText.length, nextText.length);
  let lcp = 0;
  while (lcp < minLen && prevText.charCodeAt(lcp) === nextText.charCodeAt(lcp)) lcp += 1;
  let lcs = 0;
  const maxLcs = minLen - lcp;
  while (
    lcs < maxLcs
    && prevText.charCodeAt(prevText.length - 1 - lcs) === nextText.charCodeAt(nextText.length - 1 - lcs)
  ) {
    lcs += 1;
  }
  return { lcp, lcs, prevChangeEnd: prevText.length - lcs, delta: nextText.length - prevText.length };
}

function mapSpanAcrossWholeDocDiff(
  prevText: string,
  nextText: string,
  span: { readonly start: number; readonly end: number; readonly text: string },
): { readonly start: number; readonly end: number } | null {
  const { lcp, prevChangeEnd, delta } = computeWholeDocDiffBounds(prevText, nextText);
  if (span.end <= lcp) {
    return nextText.slice(span.start, span.end) === span.text ? { start: span.start, end: span.end } : null;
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

function mapCaretAcrossWholeDocDiff(prevText: string, nextText: string, pos: number): number {
  const clamped = Math.max(0, Math.min(pos, prevText.length));
  const { lcp, lcs, prevChangeEnd, delta } = computeWholeDocDiffBounds(prevText, nextText);
  if (clamped <= lcp) return clamped;
  if (clamped >= prevChangeEnd) return Math.max(0, Math.min(nextText.length, clamped + delta));
  return Math.max(0, Math.min(nextText.length, nextText.length - lcs));
}

const OTHER_NATIVE_EVENTS = [
  "input",
  "paste",
  "cut",
  "drop",
  "keydown",
  "keyup",
  "pointerdown",
  "compositionupdate",
  "compositionend",
] as const;

/**
 * ProseMirror `filterTransaction` + `handleTextInput` physical write gate.
 * Rejects any document-mutating transaction — EVEN if it forges plain string metadata —
 * unless it originates from an explicitly sealed command, real `ySync`/`yUndo` CRDT
 * sync/undo, or real browser `isTrusted === true` native editing verified against
 * the captured `beforeinput` envelope.
 */
export function createTcbInputGuardPlugin(callbacks: TcbGuardCallbacks = {}): Plugin {
  let pendingTrusted: PendingTrustedNativeInput | null = null;
  let beforeInputConsumedInTurn = false;
  let activeView: EditorView | null = null;
  type DictationSpan = { start: number; end: number; text: string; relStart?: unknown; relEnd?: unknown };
  let activeDictationSpan: DictationSpan | null = null;
  // A candidate validated by this filter can still be declined by a later
  // plugin. Publish its range only when ProseMirror applies that transaction.
  const dictationUpdates = new WeakMap<Transaction, DictationSpan | null>();

  const liveView = () => (activeView && !activeView.isDestroyed ? activeView : null);
  const ownsEventTarget = (event: Event) => {
    const view = liveView();
    return !view || isTargetOwnedByEditorDom(view.dom, event.target);
  };

  const captureDictationRelativePositions = (view: EditorView | null) => {
    if (!view || view.isDestroyed || !activeDictationSpan) return;
    const binding = readYSyncState(view.state)?.binding;
    if (!binding) return;
    try {
      const pmStart = proseMirrorPosOfFlatTextOffset(
        view.state.doc,
        activeDictationSpan.start,
        activeDictationSpan.start < activeDictationSpan.end,
      );
      const pmEnd = proseMirrorPosOfFlatTextOffset(view.state.doc, activeDictationSpan.end, false);
      activeDictationSpan = {
        ...activeDictationSpan,
        relStart: absolutePositionToRelativePosition(pmStart, binding.type, binding.mapping),
        relEnd: absolutePositionToRelativePosition(pmEnd, binding.type, binding.mapping),
      };
    } catch {
      // Relative position capture is best-effort; whole-doc diff fallback handles non-Yjs / unmapped ticks.
    }
  };

  const closeInput = () => {
    pendingTrusted = null;
    beforeInputConsumedInTurn = false;
  };

  const onBeforeInput = (event: Event) => {
    if (!event.isTrusted || !ownsEventTarget(event)) return;
    const view = liveView();
    beforeInputConsumedInTurn = false;
    const ie = event as InputEvent;
    const range = view
      ? resolveBeforeInputProseMirrorRange(view, ie)
      : { from: 1, to: 1, hasExplicitRange: false };
    const inputType = ie.inputType ?? "insertText";
    const fromKeydown = pendingTrusted?.event.type === "keydown";
    const isDictationRewriteType =
      inputType === "insertText"
      || inputType === "insertReplacementText"
      || inputType === "insertCompositionText"
      || (inputType === "deleteContentBackward" && activeDictationSpan !== null);
    if (fromKeydown || !isDictationRewriteType) activeDictationSpan = null;
    pendingTrusted = {
      event,
      inputType,
      data: ie.data ?? null,
      isComposing: Boolean(ie.isComposing),
      hasExplicitRange: range.hasExplicitRange,
      fromKeydown,
      preEditText: view ? view.state.doc.textContent : "",
      selFrom: range.from,
      selTo: range.to,
    };
  };

  const onBlurResetDictation = (event: Event) => {
    if (!ownsEventTarget(event)) return;
    activeDictationSpan = null;
    closeInput();
  };

  const onTrustedEvent = (event: Event) => {
    if (!event.isTrusted || !ownsEventTarget(event)) return;
    if (event.type === "keyup" || event.type === "pointerdown") {
      closeInput();
      return;
    }
    const view = liveView();
    if (!view) return;
    const terminal = event.type === "input" || event.type === "compositionend";
    if (event.type === "keydown") closeInput();
    if (event.type === "compositionend") activeDictationSpan = null;
    // The DOM observer may have dispatched before the trailing input.
    // Never reopen that operation for a second document change.
    if (terminal && beforeInputConsumedInTurn) {
      closeInput();
      return;
    }
    if (!pendingTrusted || pendingTrusted.event.type !== "beforeinput") {
      const ie = event as InputEvent;
      pendingTrusted = {
        event,
        inputType: ie.inputType || event.type,
        data: ie.data ?? null,
        isComposing: Boolean(ie.isComposing) || event.type === "compositionupdate",
        hasExplicitRange: false,
        fromKeydown: event.type === "keydown" || pendingTrusted?.event.type === "keydown",
        preEditText: view.state.doc.textContent,
        selFrom: view.state.selection.from,
        selTo: view.state.selection.to,
      };
    }
    if (terminal) {
      // Drain WebKit's deferred table edits and the final IME mutation
      // while the owning operation is still present. No elapsed-time grant.
      try {
        flushViewDomObserver(view);
      } finally {
        closeInput();
      }
    }
  };

  return new Plugin({
    key: tcbInputGuardPluginKey,
    view(editorView) {
      activeView = editorView;
      const unbind = bindDomListeners(editorView.dom, [
        ["beforeinput", onBeforeInput, true],
        ["blur", onBlurResetDictation, true],
        ...OTHER_NATIVE_EVENTS.map((evt) => [evt, onTrustedEvent, true] as const),
      ]);
      return {
        update(view) {
          if (activeDictationSpan && !activeDictationSpan.relStart) {
            captureDictationRelativePositions(view);
          }
        },
        destroy() {
          activeView = null;
          closeInput();
          activeDictationSpan = null;
          unbind();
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
          const toFlatRange = (absStart: number, absEnd: number) => {
            if (absStart > absEnd || tr.doc.textBetween(absStart, absEnd, "\n", "\n") !== prevSpan.text) return null;
            const start = flatTextOffsetOfProseMirrorPos(tr.doc, absStart);
            return { start, end: Math.max(start, flatTextOffsetOfProseMirrorPos(tr.doc, absEnd)) };
          };
          let mapped: { readonly start: number; readonly end: number } | null = null;
          // Path A: Exact Yjs RelativePosition resolution when `y-prosemirror` binding is live.
          const ySyncState = readYSyncState(state);
          if (prevSpan.relStart && prevSpan.relEnd && ySyncState?.doc && ySyncState.type && ySyncState.binding) {
            try {
              const absStart = relativePositionToAbsolutePosition(
                ySyncState.doc,
                ySyncState.type,
                prevSpan.relStart as Parameters<typeof relativePositionToAbsolutePosition>[2],
                ySyncState.binding.mapping,
              );
              const absEnd = relativePositionToAbsolutePosition(
                ySyncState.doc,
                ySyncState.type,
                prevSpan.relEnd as Parameters<typeof relativePositionToAbsolutePosition>[2],
                ySyncState.binding.mapping,
              );
              if (absStart !== null && absEnd !== null) mapped = toFlatRange(absStart, absEnd);
            } catch {
              mapped = null;
            }
          }
          // Path B: Fine-grained ProseMirror step mapping.
          if (!mapped) {
            const mappedStart = tr.mapping.mapResult(
              proseMirrorPosOfFlatTextOffset(prevDoc, prevSpan.start, prevSpan.start < prevSpan.end),
              1,
            );
            const mappedEnd = tr.mapping.mapResult(proseMirrorPosOfFlatTextOffset(prevDoc, prevSpan.end, false), -1);
            if (!mappedStart.deleted && !mappedEnd.deleted) {
              mapped = toFlatRange(mappedStart.pos, mappedEnd.pos);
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
          pendingTrusted = {
            ...pendingTrusted,
            preEditText: tr.doc.textContent,
            selFrom: nextSelFrom,
            selTo: Math.max(nextSelFrom, tr.mapping.map(pendingTrusted.selTo, -1)),
          };
        }
        return null;
      },
    },
    filterTransaction(tr, state) {
      if (!tr.docChanged) return true;
      // 1. Explicitly sealed application command
      if (isDocumentCommand(tr)) return true;
      // 2. Authorized Yjs CRDT synchronization or Yjs undo/redo via imported PluginKey objects
      const ySyncMeta = tr.getMeta(ySyncPluginKey);
      if (ySyncMeta && typeof ySyncMeta === "object" && "isChangeOrigin" in ySyncMeta) return true;
      if (tr.getMeta(yUndoPluginKey) !== undefined) return true;
      // 3. Real browser-native editing ONLY while a real `isTrusted === true` native event was captured.
      const nativeEvent = pendingTrusted?.event;
      const view = liveView();
      const isInputRuleTr = Boolean(
        pendingTrusted
        && state.plugins.some((p) => Boolean((p.spec as { isInputRules?: boolean }).isInputRules) && tr.getMeta(p) !== undefined),
      );
      const matchesDom = Boolean(
        view
        && nativeEvent?.type === "beforeinput"
        && nativeEvent.eventPhase === 0
        && (isInputRuleTr || normalizeDomSpaces(readEditableDomText(view.dom)) === normalizeDomSpaces(tr.doc.textContent)),
      );
      if (pendingTrusted && nativeEvent && !nativeEvent.defaultPrevented && (nativeEvent.eventPhase !== 0 || matchesDom)) {
        const trusted = pendingTrusted;
        if (!trusted.isComposing && isDirectDeletion(trusted.inputType) && !matchesDeletion(trusted, tr)) {
          pendingTrusted = null;
          beforeInputConsumedInTurn = true;
          callbacks.onRejectedTransaction?.("NATIVE_DELETE_TARGET_MISMATCH");
          return false;
        }
        const tracker = view ? domInputTrackers.get(view.dom) : undefined;
        // Guard against mid-input DOM tamper on single-line `insertText` DOMObserver flushes,
        // permitting ProseMirror `inputRules`, browser-specified `getTargetRanges()`, and
        // replacements strictly bounded to the active dictation session span.
        if (
          !isInputRuleTr
          && (trusted.inputType === "insertText" || trusted.inputType === "insertReplacementText")
          && trusted.data !== null
          && !/[\r\n]/u.test(trusted.data)
          && view
        ) {
          const flatFrom = flatTextOffsetOfProseMirrorPos(view.state.doc, trusted.selFrom);
          const flatTo = flatTextOffsetOfProseMirrorPos(view.state.doc, trusted.selTo);
          const expected = trusted.preEditText.slice(0, flatFrom) + trusted.data + trusted.preEditText.slice(flatTo);
          const canUseSessionFallback =
            !(trusted.hasExplicitRange && flatFrom < flatTo)
            && flatFrom === flatTo
            && activeDictationSpan !== null
            && activeDictationSpan.end === flatTo;
          const normalizedObserved = normalizeDomSpaces(tr.doc.textContent);
          let boundedReplaceStart: number | null = null;
          if (normalizedObserved === normalizeDomSpaces(expected)) {
            boundedReplaceStart = flatFrom;
          } else if (canUseSessionFallback && activeDictationSpan) {
            const sessionExpected =
              trusted.preEditText.slice(0, activeDictationSpan.start)
              + trusted.data
              + trusted.preEditText.slice(flatTo);
            boundedReplaceStart =
              trusted.isComposing && normalizedObserved === normalizeDomSpaces(sessionExpected)
                ? activeDictationSpan.start
                : matchBoundedDictationReplacementStart(
                    normalizeDomSpaces(trusted.preEditText),
                    flatFrom,
                    flatTo,
                    activeDictationSpan.start,
                    normalizeDomSpaces(trusted.data),
                    normalizedObserved,
                  );
          }
          if (boundedReplaceStart === null) {
            callbacks.onTamperRejected?.({ expected, observed: tr.doc.textContent });
            const pendingToken = tracker?.tokenFor(trusted.event);
            pendingTrusted = null;
            activeDictationSpan = null;
            beforeInputConsumedInTurn = true;
            const safeFrom = Math.max(0, Math.min(trusted.selFrom, view.state.doc.content.size));
            const safeTo = Math.max(safeFrom, Math.min(trusted.selTo, view.state.doc.content.size));
            queueMicrotask(() => {
              if (!view.isDestroyed && !trusted.event.defaultPrevented && view.state.doc === state.doc) {
                view.dispatch(
                  sealKernelTransaction(
                    view.state.tr.insertText(trusted.data ?? "", safeFrom, safeTo),
                    pendingToken !== undefined ? { txToken: pendingToken } : undefined,
                  ),
                );
                view.updateState(view.state);
              }
            });
            return false;
          }
          const end = boundedReplaceStart + trusted.data.length;
          const start =
            activeDictationSpan
            && flatFrom >= activeDictationSpan.start
            && flatTo <= activeDictationSpan.end
            && boundedReplaceStart >= activeDictationSpan.start
              ? activeDictationSpan.start
              : boundedReplaceStart;
          dictationUpdates.set(tr, trusted.fromKeydown ? null : {
            start,
            end,
            text: tr.doc.textContent.slice(start, end),
          });
        } else if (
          !trusted.fromKeydown
          && view
          && (trusted.inputType === "insertCompositionText" || trusted.inputType === "deleteContentBackward")
        ) {
          const nextText = tr.doc.textContent;
          const flatTo = flatTextOffsetOfProseMirrorPos(view.state.doc, trusted.selTo);
          if (trusted.inputType === "insertCompositionText" && trusted.data !== null) {
            const flatFrom = flatTextOffsetOfProseMirrorPos(view.state.doc, trusted.selFrom);
            const start =
              activeDictationSpan && flatFrom >= activeDictationSpan.start && flatTo <= activeDictationSpan.end
                ? activeDictationSpan.start
                : flatFrom;
            const end = Math.min(nextText.length, flatFrom + trusted.data.length);
            dictationUpdates.set(tr, end >= start ? { start, end, text: nextText.slice(start, end) } : null);
          } else if (trusted.inputType === "deleteContentBackward" && activeDictationSpan) {
            const deleted = trusted.preEditText.length - nextText.length;
            const nextEnd = activeDictationSpan.end - deleted;
            const inSpan = deleted > 0 && flatTo <= activeDictationSpan.end && flatTo - deleted >= activeDictationSpan.start;
            dictationUpdates.set(tr, inSpan
              ? {
                start: activeDictationSpan.start,
                end: nextEnd,
                text: nextText.slice(activeDictationSpan.start, nextEnd),
              }
              : null);
          } else {
            dictationUpdates.set(tr, null);
          }
        } else if (trusted.fromKeydown || (trusted.inputType !== "insertText" && trusted.inputType !== "insertReplacementText")) {
          dictationUpdates.set(tr, null);
        }

        if (tracker) {
          const activeIme = tracker.getActiveImeSession();
          const isComp =
            tr.getMeta("composition") !== undefined
            || trusted.inputType === "insertCompositionText"
            || (activeIme !== null && (
              trusted.isComposing
              || trusted.inputType === "compositionupdate"
              || trusted.inputType === "compositionend"
              || trusted.inputType === "input"
            ));
          if (isComp) {
            if (activeIme) {
              tr.setMeta(tcbInputIdentityMetaKey, {
                seal: INPUT_IDENTITY_SEAL,
                imeSessionId: activeIme.sessionId,
                imeUpdateSeq: activeIme.updateSeq,
                ...(activeIme.txToken !== null ? { txToken: activeIme.txToken } : {}),
              });
            }
          } else {
            tr.setMeta(tcbInputIdentityMetaKey, {
              seal: INPUT_IDENTITY_SEAL,
              txToken: tracker.tokenFor(trusted.event),
            });
          }
        }
        pendingTrusted = null;
        beforeInputConsumedInTurn = true;
        return true;
      }
      if (callbacks.isAllowedLegacyMeta?.(tr) === true) return true;
      callbacks.onRejectedTransaction?.("UNTRUSTED_TRANSACTION_REJECTED");
      if (view && normalizeDomSpaces(readEditableDomText(view.dom)) !== normalizeDomSpaces(view.state.doc.textContent)) {
        queueMicrotask(() => {
          if (!view.isDestroyed) view.updateState(view.state);
        });
      }
      return false;
    },
  });
}

/**
 * Execute a validated 4-part `LiveTokenPin` completion inside TCB, attaching the
 * editor command seal so only narrow pinned replacements pass.
 */
export function dispatchPinnedCompletion(
  view: EditorView,
  pin: LiveTokenPinInput,
  candidateReplacement: string,
): PinnedCompletionPlan {
  if (view.isDestroyed) return REJECTED_PIN_PLAN;
  const docSize = view.state.doc.content.size;
  const safeFrom = Math.max(0, Math.min(pin.startPos, docSize));
  const safeTo = Math.max(0, Math.min(pin.endPos, docSize));
  const currentSlice = safeFrom < safeTo ? view.state.doc.textBetween(safeFrom, safeTo, "\n", "\n") : "";
  const plan = planPinnedCompletion({
    ...pin,
    startPos: safeFrom,
    endPos: safeTo,
  }, currentSlice, candidateReplacement);
  if (!plan.allowed) return plan;

  const tr = view.state.tr
    .insertText(plan.insertText, plan.replaceFrom, plan.replaceTo)
    .setMeta("liveBlockPinnedCompletion", true);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(plan.replaceFrom + plan.insertText.length, tr.doc.content.size))));
  view.dispatch(sealDocumentCommand(tr));
  return plan;
}

/**
 * Seal a TCB-authorized ProseMirror transaction, optionally carrying an unforgeable
 * local input or IME session identity.
 */
export function sealKernelTransaction(tr: Transaction, identity?: TcbInputIdentity): Transaction {
  sealDocumentCommand(tr);
  if (identity) {
    tr.setMeta(tcbInputIdentityMetaKey, { seal: INPUT_IDENTITY_SEAL, ...identity });
  }
  return tr;
}

// ============================================================================
// Capture-Phase Trusted DOM Envelope + Pure IME & Tamper Reconciliation Shell
// ============================================================================

export interface TrustedDomEnvelope {
  readonly event: InputEvent;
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
 * ProseMirror transaction via Z3-verified `ifcLiveAnchorRebaseMode`.
 */
function rebaseLiveAnchorAcrossTransaction(
  tr: Transaction,
  prevFrom: number,
  prevTo: number,
): { readonly from: number; readonly to: number; readonly collapsed: boolean } {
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
    textUnchanged = tr.doc.textBetween(startRes.pos, endRes.pos, "\n", "\n") === prevDoc.textBetween(oldPmFrom, oldPmTo, "\n", "\n");
  } else {
    const diffSpan = mapSpanAcrossWholeDocDiff(prevText, nextText, {
      start: prevFrom,
      end: prevTo,
      text: prevText.slice(prevFrom, prevTo),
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

  if (ifcLiveAnchorRebaseMode({
    isSelection: true,
    anchorIntact,
    textUnchanged,
  }) === "replace_intact_selection") {
    return { from: mappedFrom, to: mappedTo, collapsed: false };
  }
  const caretPos = anchorIntact ? mappedFrom : mapCaretAcrossWholeDocDiff(prevText, nextText, prevFrom);
  return { from: caretPos, to: caretPos, collapsed: true };
}

/** Convenience adapter wiring a ProseMirror `EditorView` to `attachTcbDomInputEnvelope`. */
export function attachViewTcbDomInputEnvelope(
  view: EditorView,
  callbacks: Pick<DomBridgeCallbacks, "applyHistoryIntent" | "onImeEffect" | "onNativeImeCommit" | "onTamperRejected">,
): DomEnvelopeController {
  return attachTcbDomInputEnvelope(view.dom, {
    ...callbacks,
    readAuthoritativeText: () => (view.isDestroyed ? "" : view.state.doc.textContent),
    applyTrustedInsert: (from, to, text, txToken) => {
      if (view.isDestroyed || text.length === 0) return;
      const selFrom = view.state.selection.from;
      const pmFrom = from === to && flatTextOffsetOfProseMirrorPos(view.state.doc, selFrom) === from
        ? selFrom
        : proseMirrorPosOfFlatTextOffset(view.state.doc, from, from < to);
      const pmTo = to === from
        ? pmFrom
        : Math.max(pmFrom, proseMirrorPosOfFlatTextOffset(view.state.doc, to, false));
      view.dispatch(sealKernelTransaction(view.state.tr.insertText(text, pmFrom, pmTo), { txToken }));
    },
    reconcileDomFromAuthoritative: () => {
      if (!view.isDestroyed) view.updateState(view.state);
    },
  });
}

export function attachTcbDomInputEnvelope(
  dom: HTMLElement,
  callbacks: DomBridgeCallbacks,
): DomEnvelopeController {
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
  const imeAppliedBySession = new Map<number, {
    readonly updateSeq: number;
    readonly from: number;
    readonly to: number
  }>();

  function recordAppliedToken(txToken: number) {
    if (!appliedTxTokens.has(txToken)) {
      appliedTxTokens.add(txToken);
      settledLedger.push({
        opId: `dom-tx-${txToken}`,
        disposition: "applied",
        appliedVersion: Number(kernelDocState.committedVersion) + 1,
      });
      if (settledLedger.length > 128) settledLedger.shift();
    }
    if (appliedTxTokens.size > 128) {
      const oldest = appliedTxTokens.values().next().value;
      if (oldest !== undefined) appliedTxTokens.delete(oldest);
    }
  }

  function applyInsertOnce(from: number, to: number, text: string, txToken: number) {
    if (appliedTxTokens.has(txToken)) return;
    const step = stepUnidirectionalKernel(kernelDocState, {
      kind: "authored_op",
      opBodyHash: BigInt(text.length + txToken * 31),
      opCommitNow: true,
    });
    if (step.writePlanKind !== "atomic_commit_plan") return;
    callbacks.applyTrustedInsert(from, to, text, txToken);
    if (appliedTxTokens.has(txToken)) kernelDocState = step.next;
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
      lastImeSessionTxToken = nextDomTxToken++;
      return;
    }
    if (imeState.candidateText.length > 0 && imeState.candidateText !== prevCandidate) {
      imeCandidateUpdateSeq += 1;
      lastImeSessionTxToken = nextDomTxToken++;
    }
  }

  function runEffects(effects: readonly ImeEffect[]) {
    for (const effect of effects) {
      if (effect.kind === "emit_authored_insert") {
        const txToken = lastImeSessionTxToken ?? nextDomTxToken++;
        lastImeSessionTxToken = null;
        const applied = imeAppliedBySession.get(effect.sessionId);
        const alreadyAppliedExactCandidate =
          applied !== undefined && applied.updateSeq > 0 && applied.updateSeq === imeCandidateUpdateSeq;
        if (!alreadyAppliedExactCandidate) {
          applyInsertOnce(applied ? applied.from : effect.from, applied ? applied.to : effect.to, effect.text, txToken);
          if (!appliedTxTokens.has(txToken)) continue;
        }
      } else if (effect.kind === "emit_history_intent") {
        callbacks.applyHistoryIntent(effect.direction);
      }
      callbacks.onImeEffect?.(effect);
    }
  }

  function dispatchIme(event: ImeInputEvent, options?: {
    runEffectsFirst?: boolean;
    countedCandidate?: string
  }) {
    const res = reduceImeEnvelope(imeState, event);
    if (options?.runEffectsFirst) {
      runEffects(res.effects);
      transitionImeState(res.next, options.countedCandidate);
    } else {
      transitionImeState(res.next, options?.countedCandidate);
      runEffects(res.effects);
    }
  }

  const isImeActive = () => imeState.core.phase === "composing" || imeState.core.phase === "uncertain_candidate";

  domInputTrackers.set(dom, {
    tokenFor,
    getActiveImeSession: () => (
      isImeActive()
        ? {
          sessionId: imeState.core.sessionId,
          updateSeq: imeCandidateUpdateSeq,
          txToken: lastImeSessionTxToken,
        }
        : null
    ),
  });

  function domRangeToFlatOffsets(
    range: Pick<StaticRange, "startContainer" | "startOffset" | "endContainer" | "endOffset">,
    textLength: number,
  ): { from: number; to: number } | null {
    if (!dom.ownerDocument || !dom.contains(range.startContainer) || !dom.contains(range.endContainer)) return null;
    const measureTo = (container: Node, offset: number) => {
      const r = dom.ownerDocument.createRange();
      r.selectNodeContents(dom);
      r.setEnd(container, offset);
      return Math.min(r.toString().length, textLength);
    };
    const from = measureTo(range.startContainer, range.startOffset);
    const to = measureTo(range.endContainer, range.endOffset);
    return { from: Math.min(from, to), to: Math.max(from, to) };
  }

  function currentSelectionOffsets(): { from: number; to: number } {
    const len = callbacks.readAuthoritativeText().length;
    const sel = dom.ownerDocument?.defaultView?.getSelection?.();
    if (!sel || sel.rangeCount === 0) return { from: len, to: len };
    return domRangeToFlatOffsets(sel.getRangeAt(0), len) ?? { from: len, to: len };
  }

  function beforeInputTargetOffsets(e: InputEvent): { from: number; to: number } {
    const len = callbacks.readAuthoritativeText().length;
    if (typeof e.getTargetRanges === "function") {
      try {
        const first = e.getTargetRanges()?.[0];
        const resolved = first ? domRangeToFlatOffsets(first, len) : null;
        if (resolved) return resolved;
      } catch {
        // Fall back to DOM Selection below.
      }
    }
    return currentSelectionOffsets();
  }

  const confirmCandidate = (targetFrom: number, targetTo: number, data: string | null) =>
    dispatchIme(
      {
        kind: "independent_trusted_confirm",
        isTrusted: true,
        isComposing: false,
        data,
        targetFrom,
        targetTo,
      },
      { runEffectsFirst: true },
    );

  const markFocusLeaveGesture = (isComposing: boolean) => {
    imeState = reduceImeEnvelope(imeState, {
      kind: "user_focus_leave_gesture",
      isTrusted: true,
      isComposing,
      data: null,
      targetFrom: 0,
      targetTo: 0,
    }).next;
  };

  const onCompositionStart = (e: CompositionEvent) => {
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
    if (e.isTrusted) lastImeSessionTxToken = nextDomTxToken++;
    const sel = currentSelectionOffsets();
    dispatchIme({
      kind: "composition_start",
      isTrusted: e.isTrusted,
      isComposing: true,
      data: e.data ?? "",
      targetFrom: sel.from,
      targetTo: sel.to,
    });
  };

  const onCompositionUpdate = (e: CompositionEvent) => {
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
    const sel = currentSelectionOffsets();
    const text = e.data ?? "";
    dispatchIme({
      kind: text.length === 0 ? "composition_cancel" : "composition_update",
      isTrusted: e.isTrusted,
      isComposing: text.length > 0,
      data: text,
      targetFrom: sel.from,
      targetTo: sel.to,
    });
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
    dispatchIme(
      {
        kind,
        isTrusted: e.isTrusted,
        isComposing: false,
        data: text,
        targetFrom: sel.from,
        targetTo: sel.to,
      },
      { runEffectsFirst: true, countedCandidate },
    );
  };

  const onBeforeInput = (e: InputEvent) => {
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
    textInputToken = null;
    const authText = callbacks.readAuthoritativeText();
    const domText = readEditableDomText(dom);
    if (imeState.core.phase === "idle" && !e.isComposing && normalizeDomSpaces(domText) !== normalizeDomSpaces(authText)) {
      callbacks.onTamperRejected?.({ expected: authText, observed: domText });
      callbacks.reconcileDomFromAuthoritative(authText);
    }
    if (!e.isTrusted) return;

    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      lastTrustedEnvelope = null;
      if (e.cancelable) e.preventDefault();
      dispatchIme(
        {
          kind: "history_intent",
          isTrusted: true,
          isComposing: false,
          data: null,
          targetFrom: 0,
          targetTo: 0,
          historyDirection: e.inputType === "historyUndo" ? "undo" : "redo",
        },
        { runEffectsFirst: true },
      );
      return;
    }

    const sel = beforeInputTargetOffsets(e);
    if (e.inputType === "insertCompositionText" || e.inputType === "deleteCompositionText") {
      lastTrustedEnvelope = null;
      const data = e.data ?? "";
      dispatchIme({
        kind: e.inputType === "deleteCompositionText" || data.length === 0 ? "composition_cancel" : "composition_update",
        isTrusted: true,
        isComposing: e.isComposing,
        data,
        targetFrom: sel.from,
        targetTo: sel.to,
      });
      return;
    }

    if (!e.isComposing && imeState.core.phase === "uncertain_candidate") {
      confirmCandidate(sel.from, sel.to, e.data);
    }

    if (
      !e.isComposing
      && (e.inputType === "insertText" || e.inputType === "insertReplacementText" || e.inputType === "insertFromPaste")
    ) {
      lastTrustedEnvelope = {
        event: e,
        txToken: tokenFor(e),
        inputType: e.inputType,
        data: e.data,
        preEditText: callbacks.readAuthoritativeText(),
        selectionStart: sel.from,
        selectionEnd: sel.to,
      };
    } else {
      lastTrustedEnvelope = null;
    }
  };

  // Blink emits a trusted textInput on acceptance, not pre-edit updates; its trailing compositionend may be untrusted.
  const onTextInput = (event: Event) => {
    if (
      event.isTrusted
      && event.target === dom
      && imeState.core.phase === "composing"
      && "data" in event
      && event.data
      && event.data === imeState.candidateText
    ) {
      textInputToken = lastImeSessionTxToken;
    }
  };

  const onInputSettled = (event: Event) => {
    const token = textInputToken;
    textInputToken = null;
    if (
      token !== null
      && token === lastImeSessionTxToken
      && event.isTrusted
      && event.target === dom
      && (event as InputEvent).inputType === "insertCompositionText"
      && (event as InputEvent).data === imeState.candidateText
    ) {
      clearTimeout(nativeCommitTimer);
      nativeCommitTimer = setTimeout(() => {
        if (
          imeState.core.phase !== "uncertain_candidate"
          || token !== lastImeSessionTxToken
          || imeAppliedBySession.get(imeState.core.sessionId)?.updateSeq !== imeCandidateUpdateSeq
        ) {
          return;
        }
        confirmCandidate(imeState.targetFrom, imeState.targetTo, null);
        callbacks.onNativeImeCommit?.();
      }, 0);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.isTrusted || !isTargetOwnedByEditorDom(dom, e.target)) return;
    if (e.metaKey || e.ctrlKey || e.key === "Backspace" || e.key === "Delete" || e.key === "Escape") {
      lastTrustedEnvelope = null;
    }
    if (e.key === "Tab") markFocusLeaveGesture(e.isComposing);
    if (!e.isComposing && imeState.core.phase === "uncertain_candidate") {
      const sel = currentSelectionOffsets();
      confirmCandidate(sel.from, sel.to, null);
    }
  };

  const onDocumentPointerDown = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    const target = e.target as Node | null;
    if (target && !isTargetOwnedByEditorDom(dom, target)) markFocusLeaveGesture(false);
  };

  const onBlur = (e: FocusEvent) => {
    if (!isTargetOwnedByEditorDom(dom, e.target)) return;
    const sel = currentSelectionOffsets();
    dispatchIme(
      {
        kind: "blur",
        isTrusted: e.isTrusted,
        isComposing: false,
        data: null,
        targetFrom: sel.from,
        targetTo: sel.to,
      },
      { runEffectsFirst: true },
    );
  };

  const unbindDom = bindDomListeners(dom, [
    ["compositionstart", onCompositionStart as EventListener, true],
    ["compositionupdate", onCompositionUpdate as EventListener, true],
    ["compositionend", onCompositionEnd as EventListener, true],
    ["beforeinput", onBeforeInput as EventListener, true],
    ["textInput", onTextInput, true],
    ["input", onInputSettled, false],
    ["keydown", onKeyDown as EventListener, true],
    ["blur", onBlur as EventListener, true],
  ]);
  const unbindDoc = bindDomListeners(dom.ownerDocument, [
    ["pointerdown", onDocumentPointerDown as EventListener, true],
  ]);

  return {
    getImeState: () => imeState,
    getPendingInputIdentity() {
      if (isImeActive()) {
        return {
          imeSessionId: imeState.core.sessionId,
          imeUpdateSeq: imeCandidateUpdateSeq,
          ...(lastImeSessionTxToken !== null ? { txToken: lastImeSessionTxToken } : {}),
        };
      }
      if (lastTrustedEnvelope && !lastTrustedEnvelope.event.defaultPrevented) {
        return { txToken: lastTrustedEnvelope.txToken };
      }
      return null;
    },
    markTransactionApplied(tr: Transaction) {
      const idMeta = tr.getMeta(tcbInputIdentityMetaKey) as TcbInputIdentityMeta | undefined;
      if (!idMeta || idMeta.seal !== INPUT_IDENTITY_SEAL) {
        if (!tr.docChanged || tr.docs.length === 0) return;
        if (lastTrustedEnvelope) {
          const rebased = rebaseLiveAnchorAcrossTransaction(tr, lastTrustedEnvelope.selectionStart, lastTrustedEnvelope.selectionEnd);
          lastTrustedEnvelope = {
            ...lastTrustedEnvelope,
            preEditText: tr.doc.textContent,
            selectionStart: rebased.from,
            selectionEnd: rebased.to,
          };
        }
        if (isImeActive()) {
          const rebased = rebaseLiveAnchorAcrossTransaction(tr, imeState.targetFrom, imeState.targetTo);
          imeState = reduceImeEnvelope(imeState, {
            kind: "rebase_anchor",
            isTrusted: true,
            isComposing: imeState.core.phase === "composing",
            data: null,
            targetFrom: rebased.from,
            targetTo: rebased.to,
          }).next;
          const appliedSpan = imeAppliedBySession.get(imeState.core.sessionId);
          if (appliedSpan) {
            const rebasedSpan = rebaseLiveAnchorAcrossTransaction(tr, appliedSpan.from, appliedSpan.to);
            if (appliedSpan.from < appliedSpan.to && rebasedSpan.collapsed) {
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
        return;
      }

      if (idMeta.txToken !== undefined) {
        recordAppliedToken(idMeta.txToken);
        if (lastTrustedEnvelope?.txToken === idMeta.txToken) lastTrustedEnvelope = null;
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

      if (normalizeDomSpaces(observedDomText) === normalizeDomSpaces(authText)) {
        return { accepted: true, tampered: false, resultingText: authText };
      }
      if (!env || env.event.defaultPrevented || appliedTxTokens.has(env.txToken)) {
        callbacks.onTamperRejected?.({ expected: authText, observed: observedDomText });
        callbacks.reconcileDomFromAuthoritative(authText);
        return { accepted: false, tampered: true, resultingText: authText };
      }

      const insertStr = env.data ?? "";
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
      const expectedText = env.preEditText.slice(0, env.selectionStart) + insertStr + env.preEditText.slice(env.selectionEnd);
      const matchesExpected = normalizeDomSpaces(observedDomText) === normalizeDomSpaces(expectedText);
      if (!matchesExpected) {
        callbacks.onTamperRejected?.({ expected: expectedText, observed: observedDomText });
      }
      applyInsertOnce(env.selectionStart, env.selectionEnd, insertStr, env.txToken);
      const resultingText = callbacks.readAuthoritativeText();
      const accepted = matchesExpected && appliedTxTokens.has(env.txToken);
      if (!accepted) callbacks.reconcileDomFromAuthoritative(resultingText);
      return { accepted, tampered: !matchesExpected, resultingText };
    },
    destroy() {
      lastTrustedEnvelope = null;
      clearTimeout(nativeCommitTimer);
      domInputTrackers.delete(dom);
      unbindDom();
      unbindDoc();
    },
  };
}
