import type { IfcImePhase } from "@xmatrix/core-mbt";
import { flushViewDomObserver, isDirectEdit } from "./document-native-input";
import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isTargetOwnedByEditorDom } from "./editor-foreign-ui";
import {
  isDeferrableImeDecorationTransaction,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  LIVE_BLOCK_IME_SETTLE_MS,
  shouldDeferLiveBlockCommit,
} from "@/components/dashboard/live-block-editor-helpers";

export type DeferredImeMetaEntry = readonly [key: unknown, value: unknown];

export const ACTIVE_INPUT_PROTECT_MS = 450;
export const ACTIVE_DICTATION_PROTECT_MS = 1_200;

function isCoarsePointerDevice(): boolean {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(pointer: coarse)").matches;
}

function resolveInputProtectionWindowMs(
  inputType: string | null | undefined,
  inputProtectMs: number,
  dictationProtectMs: number,
): number {
  if (
    inputType === "insertFromDictation"
    || inputType === "insertReplacementText"
    || isCoarsePointerDevice()
  ) {
    return dictationProtectMs;
  }
  return inputProtectMs;
}

export interface DocumentImeGuardOptions {
  /** Returns the current live EditorView, or null before mount / after destroy. */
  readonly getView: () => EditorView | null;
  /** The input envelope owns candidate confirmation, including after DOM composition ends. */
  readonly getCandidatePhase?: () => IfcImePhase | undefined;
  /** Optional ref mirror kept in sync for legacy callers outside ProseMirror. */
  readonly busyRef?: { current: boolean };
  /** Called immediately when composition starts or continues. */
  readonly onEnterComposition?: () => void;
  /** Called on a bare `Process`/keyCode-229 keydown (not yet `isComposing`). */
  readonly onBareImeKey?: () => void;
  /** Called once the bare IME key grace window elapses while idle. */
  readonly onBareImeKeySettled?: (view: EditorView) => void;
  /** Called after `compositionend` settles and `view.composing` is false. */
  readonly onSettled?: (view: EditorView, deferredMetas: readonly DeferredImeMetaEntry[]) => void;
  /** Called once the active typing/dictation protection window settles while idle. */
  readonly onInputIdle?: (view: EditorView, deferredMetas: readonly DeferredImeMetaEntry[]) => void;
  /** Override settle delay (ms); defaults to `LIVE_BLOCK_IME_SETTLE_MS`. */
  readonly settleMs?: number;
  /** Override quiet window (ms) after non-composing typing; defaults to `ACTIVE_INPUT_PROTECT_MS`. */
  readonly inputProtectMs?: number;
  /** Override quiet window (ms) after dictation / touch input; defaults to `ACTIVE_DICTATION_PROTECT_MS`. */
  readonly dictationProtectMs?: number;
}

export interface DocumentImeGuard {
  /** True while CJK/IME composition, post-composition settle, or bare IME key grace is active. */
  isBusy(view?: EditorView | null): boolean;
  /** True while an active composition session (`compositionstart`..`compositionend`) is open. */
  isComposing(): boolean;
  /**
   * True while the editor is actively receiving user input (IME composition, settling,
   * bare IME key grace, or a focused typing / mobile voice-dictation burst) so inbound
   * remote CRDT updates, awareness ticks, and overlay decorations never interrupt input.
   */
  isInputProtected(view?: EditorView | null): boolean;
  /** Arms or extends the active-input / voice-dictation protection window while focused. */
  markInputActivity(inputType?: string | null, view?: EditorView | null): void;
  /** Immediately ends the active-input protection window (e.g. on blur) and flushes deferred work. */
  releaseInputProtection(view?: EditorView | null): void;
  /** Enter active IME composition and cancel any pending settle/grace timers. */
  enterComposition(): void;
  /** Schedule post-`compositionend` settle flush (re-checks `view.composing` up to 5 times). */
  scheduleSettle(attempt?: number): void;
  /**
   * Synchronously flushes pending DOM mutations and settles any stuck/pending
   * composition or voice-dictation state when focus genuinely leaves the editor.
   */
  settleNow(view?: EditorView | null): void;
  /** Finish only the post-composition timer for an independent desktop shortcut. */
  settleForShortcut(view: EditorView): void;
  /**
   * Handle an IME keydown event. Returns true if it was an IME key event (so caller
   * knows to return `false` to ProseMirror and skip shortcuts/completion navigation).
   */
  handleKeyDown(event: KeyboardEvent): boolean;
  /**
   * Defers a decoration-only transaction while IME is busy if any of `deferrableKeys`
   * is present in its metadata. Returns true when deferred (caller must skip `updateState`).
   */
  deferTransaction(
    tr: Transaction,
    view: EditorView,
    deferrableKeys: readonly unknown[],
  ): boolean;
  /** Standard ProseMirror `handleDOMEvents` slice for IME events. */
  readonly domEvents: {
    readonly beforeinput: (view: EditorView, event: Event) => boolean;
    readonly input: (view: EditorView, event: Event) => boolean;
    readonly compositionstart: (view?: EditorView, event?: Event) => boolean;
    readonly compositionupdate: (view?: EditorView, event?: Event) => boolean;
    readonly compositionend: (view?: EditorView, event?: Event) => boolean;
  };
  /** Cancels timers and clears queued metadata on editor unmount. */
  destroy(): void;
}

export { flushViewDomObserver };

type DocumentImePhase = "idle" | "composing" | "settling" | "key_grace" | "destroyed";

/**
 * Unified single-owner CJK/IME composition FSM shared across Memory (`PageEditor`)
 * and Flow (`LiveBlockEditor`). Defers non-document decoration transactions in an
 * ordered non-clobbering queue and pauses disruptive UI/sync timers while IME
 * composition is active or settling so `contenteditable` DOM mutations never abort
 * active CJK composition.
 */
export function createDocumentImeGuard(options: DocumentImeGuardOptions): DocumentImeGuard {
  const settleMs = options.settleMs ?? LIVE_BLOCK_IME_SETTLE_MS;
  const inputProtectMs = options.inputProtectMs ?? ACTIVE_INPUT_PROTECT_MS;
  const dictationProtectMs = options.dictationProtectMs ?? ACTIVE_DICTATION_PROTECT_MS;
  let phase: DocumentImePhase = "idle";
  let pendingSettle = false;
  let staleViewComposing = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let keyGraceTimer: ReturnType<typeof setTimeout> | null = null;
  let inputProtectTimer: ReturnType<typeof setTimeout> | null = null;
  let deferredMetas: DeferredImeMetaEntry[] = [];

  const isComposing = () => phase !== "destroyed"
    && (phase === "composing" || options.getCandidatePhase?.() === "composing");

  const syncBusyRef = () => {
    if (options.busyRef) {
      options.busyRef.current = isBusy();
    }
  };

  const clearSettleTimer = () => {
    if (settleTimer !== null) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  };

  const clearKeyGraceTimer = () => {
    if (keyGraceTimer !== null) {
      clearTimeout(keyGraceTimer);
      keyGraceTimer = null;
    }
  };

  const clearInputProtectTimer = () => {
    if (inputProtectTimer !== null) {
      clearTimeout(inputProtectTimer);
      inputProtectTimer = null;
    }
  };

  const drainDeferredMetas = (): readonly DeferredImeMetaEntry[] => {
    if (deferredMetas.length === 0) return [];
    const snapshot = deferredMetas;
    deferredMetas = [];
    return snapshot;
  };

  const viewHasFocus = (view?: EditorView | null): boolean => {
    const activeView = view ?? options.getView();
    return Boolean(
      activeView
      && !activeView.isDestroyed
      && typeof activeView.hasFocus === "function"
      && activeView.hasFocus(),
    );
  };

  const isBusy = (view?: EditorView | null): boolean => {
    if (phase === "destroyed") return false;
    const activeView = view ?? options.getView();
    const rawViewComposing = Boolean(activeView && !activeView.isDestroyed && activeView.composing);
    return (
      shouldDeferLiveBlockCommit({
        composing: isComposing(),
        viewComposing: rawViewComposing && !staleViewComposing,
        settling: phase === "settling" || options.getCandidatePhase?.() === "uncertain_candidate",
      })
      || phase === "key_grace"
      || keyGraceTimer !== null
    );
  };

  const isInputProtected = (view?: EditorView | null): boolean => {
    if (phase === "destroyed") return false;
    if (isBusy(view)) return true;
    return inputProtectTimer !== null && viewHasFocus(view);
  };

  const notifyInputIdle = (activeView: EditorView) => {
    const snapshot = drainDeferredMetas();
    if (options.onInputIdle) {
      options.onInputIdle(activeView, snapshot);
    } else if (snapshot.length > 0) {
      options.onSettled?.(activeView, snapshot);
    }
  };

  const markInputActivity = (inputType?: string | null, view?: EditorView | null) => {
    if (phase === "destroyed") return;
    if (!viewHasFocus(view)) return;
    clearInputProtectTimer();
    const delay = resolveInputProtectionWindowMs(inputType, inputProtectMs, dictationProtectMs);
    inputProtectTimer = setTimeout(() => {
      inputProtectTimer = null;
      if (phase === "destroyed") return;
      const activeView = options.getView();
      if (!activeView || activeView.isDestroyed) return;
      if (isBusy(activeView)) return;
      notifyInputIdle(activeView);
    }, delay);
  };

  const releaseInputProtection = (view?: EditorView | null) => {
    if (phase === "destroyed") return;
    const hadTimer = inputProtectTimer !== null;
    clearInputProtectTimer();
    if (!hadTimer && deferredMetas.length === 0) return;
    const activeView = view ?? options.getView();
    if (!activeView || activeView.isDestroyed || isBusy(activeView)) return;
    notifyInputIdle(activeView);
  };

  const flushBareKeySettle = (view: EditorView) => {
    if (phase === "destroyed" || view.isDestroyed || phase === "composing" || phase === "settling") return;
    if (view.composing && !staleViewComposing) {
      scheduleSettle(0);
      return;
    }
    const snapshot = drainDeferredMetas();
    const shouldFlushSettle = pendingSettle || snapshot.length > 0;
    pendingSettle = false;
    phase = "idle";
    syncBusyRef();
    if (shouldFlushSettle) {
      options.onSettled?.(view, snapshot);
    } else {
      options.onBareImeKeySettled?.(view);
    }
  };

  const enterComposition = () => {
    if (phase === "destroyed") return;
    phase = "composing";
    pendingSettle = false;
    staleViewComposing = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    syncBusyRef();
    options.onEnterComposition?.();
  };

  const scheduleSettle = (attempt = 0) => {
    if (phase === "destroyed") return;
    phase = "settling";
    syncBusyRef();
    clearSettleTimer();
    settleTimer = setTimeout(() => {
      settleTimer = null;
      if (phase === "destroyed" || phase === "composing") return;
      const view = options.getView();
      if (!view || view.isDestroyed) {
        phase = "idle";
        pendingSettle = false;
        syncBusyRef();
        return;
      }
      if (view.composing && attempt < 5) {
        scheduleSettle(attempt + 1);
        return;
      }
      if (view.composing) {
        // Composition/voice-dictation already ended (`compositionend` or finalized
        // non-composing `input`), so ProseMirror's `view.composing` is stale. Flush
        // any pending DOM mutations and release the busy lock so commits proceed.
        flushViewDomObserver(view);
        staleViewComposing = true;
      }
      if (keyGraceTimer !== null) {
        // A bare IME keydown (e.g. Shift+2 `@` right after compositionend) extended the busy
        // window; hand off the settle callback so it runs once `isBusy()` is actually false.
        phase = "key_grace";
        pendingSettle = true;
        syncBusyRef();
        return;
      }
      phase = "idle";
      pendingSettle = false;
      syncBusyRef();
      const snapshot = drainDeferredMetas();
      options.onSettled?.(view, snapshot);
    }, settleMs);
  };

  const settleNow = (view?: EditorView | null) => {
    if (phase === "destroyed") return;
    const activeView = view ?? options.getView();
    const rawViewComposing = Boolean(activeView && !activeView.isDestroyed && activeView.composing);
    const hadPending =
      phase !== "idle"
      || pendingSettle
      || keyGraceTimer !== null
      || inputProtectTimer !== null
      || deferredMetas.length > 0
      || (rawViewComposing && !staleViewComposing);
    if (!hadPending) return;
    if (activeView && !activeView.isDestroyed) {
      flushViewDomObserver(activeView);
      if (activeView.composing) {
        staleViewComposing = true;
      }
    }
    phase = "idle";
    pendingSettle = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    clearInputProtectTimer();
    syncBusyRef();
    const snapshot = drainDeferredMetas();
    if (activeView && !activeView.isDestroyed) {
      options.onSettled?.(activeView, snapshot);
    }
  };

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    const activeView = options.getView();
    if (activeView?.dom && !activeView.isDestroyed && !isTargetOwnedByEditorDom(activeView.dom, event.target)) {
      return false;
    }
    if (!isLiveBlockImeKeyEvent(event)) return false;
    if (event.isComposing) {
      enterComposition();
    } else {
      options.onBareImeKey?.();
      clearKeyGraceTimer();
      if (phase === "idle") phase = "key_grace";
      keyGraceTimer = setTimeout(() => {
        keyGraceTimer = null;
        if (phase === "key_grace") phase = "idle";
        syncBusyRef();
        if (phase === "idle") {
          const view = options.getView();
          if (view && !view.isDestroyed) {
            flushBareKeySettle(view);
          }
        }
      }, settleMs);
      syncBusyRef();
    }
    return true;
  };

  const deferTransaction = (
    tr: Transaction,
    view: EditorView,
    deferrableKeys: readonly unknown[],
  ): boolean => {
    if (!isDeferrableImeDecorationTransaction(tr, isInputProtected(view))) return false;
    let captured = false;
    for (const key of deferrableKeys) {
      const value = tr.getMeta(key as Parameters<typeof tr.getMeta>[0]);
      if (value !== undefined) {
        deferredMetas.push([key, value]);
        captured = true;
      }
    }
    return captured;
  };

  const isDirectNonComposingTextInput = (event: InputEvent, view: EditorView): boolean =>
    !isLiveBlockImeInputEvent(event)
    && isDirectEdit(event.inputType)
    && !isComposing()
    && phase !== "settling"
    && (!view.composing || staleViewComposing);

  const isForeignEvent = (targetView: EditorView | undefined, event: Event | undefined): boolean =>
    Boolean(targetView?.dom && event && !isTargetOwnedByEditorDom(targetView.dom, event.target));

  const onCompositionEnter = (compView?: EditorView, event?: Event) => {
    if (!isForeignEvent(compView, event)) enterComposition();
    return false;
  };

  const beginOwnedInputEvent = (inputView: EditorView, event: Event): InputEvent | null => {
    if (isForeignEvent(inputView, event)) return null;
    const inputEvent = event as InputEvent;
    markInputActivity(inputEvent.inputType, inputView);
    if (isLiveBlockImeInputEvent(inputEvent)) {
      enterComposition();
      return null;
    }
    return inputEvent;
  };

  const domEvents = {
    beforeinput: (inputView: EditorView, event: Event) => {
      const inputEvent = beginOwnedInputEvent(inputView, event);
      if (!inputEvent) return false;
      if (keyGraceTimer !== null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        // A direct edit resolves Process/229 before command bindings run.
        clearKeyGraceTimer();
        if (phase === "key_grace") phase = "idle";
        syncBusyRef();
        // A command can consume beforeinput without a trailing input.
        // Drain once after dispatch unless another composition has started.
        queueMicrotask(() => {
          if ((pendingSettle || deferredMetas.length > 0) && !isInputProtected(inputView)) flushBareKeySettle(inputView);
        });
      }
      return false;
    },
    input: (inputView: EditorView, event: Event) => {
      // `prosemirror-view` does not run widget `stopEvent` for `input`, so bubbling
      // `insertCompositionText` from a nested comment `<textarea>` or embedded Memory
      // editor would otherwise lock the outer `DocumentImeGuard` in `composing`.
      const inputEvent = beginOwnedInputEvent(inputView, event);
      if (!inputEvent) return false;
      if (phase === "composing") {
        // Voice dictation / macOS Dictation / IMEs can deliver finalized non-composing
        // `input` (`insertText`, `insertReplacementText`, `insertFromDictation`, etc.)
        // before ProseMirror clears `view.composing` (or without firing `compositionend`).
        // Always enter the settle window so `composing` can never stay permanently stuck.
        scheduleSettle();
      } else if (keyGraceTimer !== null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        clearKeyGraceTimer();
        if (phase === "key_grace") phase = "idle";
        syncBusyRef();
        if (!isInputProtected(inputView)) flushBareKeySettle(inputView);
      } else if ((pendingSettle || deferredMetas.length > 0) && keyGraceTimer === null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        if (!isInputProtected(inputView)) flushBareKeySettle(inputView);
      }
      return false;
    },
    compositionstart: onCompositionEnter,
    compositionupdate: onCompositionEnter,
    compositionend: (compView?: EditorView, event?: Event) => {
      if (!isForeignEvent(compView, event)) scheduleSettle();
      return false;
    },
  };

  const destroy = () => {
    phase = "destroyed";
    pendingSettle = false;
    staleViewComposing = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    clearInputProtectTimer();
    deferredMetas = [];
    syncBusyRef();
  };

  return {
    isBusy,
    isComposing,
    isInputProtected,
    markInputActivity,
    releaseInputProtection,
    enterComposition,
    scheduleSettle,
    settleNow,
    settleForShortcut(view) {
      if (phase === "settling" && keyGraceTimer === null && !view.composing && !isComposing()
        && options.getCandidatePhase?.() !== "uncertain_candidate") settleNow(view);
    },
    handleKeyDown,
    deferTransaction,
    domEvents,
    destroy,
  };
}

/**
 * Dispatches all deferred IME meta entries in exact arrival order. Consecutive
 * entries with distinct keys are batched into one ProseMirror transaction; when
 * a key repeats (e.g. `discussionsKey` receiving `{ discussions }` followed by
 * `{ focused, read }`), a fresh transaction is dispatched so earlier payloads
 * are never overwritten.
 */
export function dispatchDeferredImeMetas(
  view: EditorView,
  deferredMetas: readonly DeferredImeMetaEntry[] | ReadonlyMap<unknown, unknown>,
): void {
  if (view.isDestroyed) return;
  const entries: readonly DeferredImeMetaEntry[] = Array.isArray(deferredMetas)
    ? deferredMetas
    : Array.from((deferredMetas as ReadonlyMap<unknown, unknown>).entries());
  if (entries.length === 0) return;
  let tr = view.state.tr;
  const batchKeys = new Set<unknown>();
  for (const [key, value] of entries) {
    if (batchKeys.has(key)) {
      view.dispatch(tr);
      if (view.isDestroyed) return;
      tr = view.state.tr;
      batchKeys.clear();
    }
    tr = tr.setMeta(key as Parameters<typeof tr.setMeta>[0], value);
    batchKeys.add(key);
  }
  if (batchKeys.size > 0) {
    view.dispatch(tr);
  }
}
