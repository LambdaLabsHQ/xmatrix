import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  isDeferrableImeDecorationTransaction,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  LIVE_BLOCK_IME_SETTLE_MS,
  shouldDeferLiveBlockCommit,
} from "@/components/dashboard/live-block-editor-helpers";

export interface DocumentImeGuardOptions {
  /** Returns the current live EditorView, or null before mount / after destroy. */
  readonly getView: () => EditorView | null;
  /** Optional ref mirror kept in sync for React hooks/effects outside ProseMirror. */
  readonly busyRef?: { current: boolean };
  /** Called immediately when composition starts or continues. */
  readonly onEnterComposition?: () => void;
  /** Called on a bare `Process`/keyCode-229 keydown (not yet `isComposing`). */
  readonly onBareImeKey?: () => void;
  /** Called once the bare IME key grace window elapses while idle. */
  readonly onBareImeKeySettled?: (view: EditorView) => void;
  /** Called after `compositionend` settles and `view.composing` is false. */
  readonly onSettled?: (view: EditorView, deferredMetas: ReadonlyMap<unknown, unknown>) => void;
  /** Override settle delay (ms); defaults to `LIVE_BLOCK_IME_SETTLE_MS`. */
  readonly settleMs?: number;
}

export interface DocumentImeGuard {
  /** True while CJK/IME composition, post-composition settle, or bare IME key grace is active. */
  isBusy(view?: EditorView | null): boolean;
  /** True while an active composition session (`compositionstart`..`compositionend`) is open. */
  isComposing(): boolean;
  /** Enter active IME composition and cancel any pending settle/grace timers. */
  enterComposition(): void;
  /** Schedule post-`compositionend` settle flush (re-checks `view.composing` up to 5 times). */
  scheduleSettle(attempt?: number): void;
  /**
   * Synchronously flushes pending DOM mutations and settles any stuck/pending
   * composition or voice-dictation state when focus genuinely leaves the editor.
   */
  settleNow(view?: EditorView | null): void;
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
    readonly compositionstart: () => boolean;
    readonly compositionupdate: () => boolean;
    readonly compositionend: () => boolean;
  };
  /** Cancels timers and clears queued metadata on editor unmount. */
  destroy(): void;
}

/**
 * Synchronously flushes any pending ProseMirror `DOMObserver` mutations (such as
 * post-`compositionend` or voice-dictation text written into `contenteditable`
 * before ProseMirror's microtask or 20ms settle timer runs) into `view.state.doc`.
 */
export function flushViewDomObserver(view: EditorView | null | undefined): void {
  if (!view || view.isDestroyed) return;
  const observer = (view as EditorView & {
    domObserver?: { forceFlush?: () => void; flush?: () => void };
  }).domObserver;
  if (!observer) return;
  observer.forceFlush?.();
  observer.flush?.();
}

/**
 * Unified CJK/IME composition guard shared across Memory (`PageEditor`) and Flow
 * (`LiveBlockEditor`). Defers non-document decoration transactions and pauses
 * disruptive UI/sync timers while IME composition is active or settling so
 * `contenteditable` DOM mutations never abort active CJK composition.
 */
export function createDocumentImeGuard(options: DocumentImeGuardOptions): DocumentImeGuard {
  const settleMs = options.settleMs ?? LIVE_BLOCK_IME_SETTLE_MS;
  let composing = false;
  let settling = false;
  let pendingSettle = false;
  let staleViewComposing = false;
  let destroyed = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let keyGraceTimer: ReturnType<typeof setTimeout> | null = null;
  const deferredMetas = new Map<unknown, unknown>();

  const syncBusyRef = () => {
    if (options.busyRef) {
      options.busyRef.current = composing || settling || keyGraceTimer !== null;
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

  const isBusy = (view?: EditorView | null): boolean => {
    if (destroyed) return false;
    const activeView = view ?? options.getView();
    const rawViewComposing = Boolean(activeView && !activeView.isDestroyed && activeView.composing);
    if (!rawViewComposing) staleViewComposing = false;
    return (
      shouldDeferLiveBlockCommit({
        composing,
        viewComposing: rawViewComposing && !staleViewComposing,
        settling,
      })
      || keyGraceTimer !== null
    );
  };

  const flushBareKeySettle = (view: EditorView) => {
    if (destroyed || view.isDestroyed || composing || settling) return;
    if (view.composing && !staleViewComposing) {
      scheduleSettle(0);
      return;
    }
    const snapshot = new Map(deferredMetas);
    deferredMetas.clear();
    const shouldFlushSettle = pendingSettle || snapshot.size > 0;
    pendingSettle = false;
    if (shouldFlushSettle) {
      options.onSettled?.(view, snapshot);
    } else {
      options.onBareImeKeySettled?.(view);
    }
  };

  const enterComposition = () => {
    if (destroyed) return;
    composing = true;
    settling = false;
    pendingSettle = false;
    staleViewComposing = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    syncBusyRef();
    options.onEnterComposition?.();
  };

  const scheduleSettle = (attempt = 0) => {
    if (destroyed) return;
    composing = false;
    settling = true;
    syncBusyRef();
    clearSettleTimer();
    settleTimer = setTimeout(() => {
      settleTimer = null;
      if (destroyed || composing) return;
      const view = options.getView();
      if (!view || view.isDestroyed) {
        settling = false;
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
      settling = false;
      syncBusyRef();
      if (keyGraceTimer !== null) {
        // A bare IME keydown (e.g. Shift+2 `@` right after compositionend) extended the busy
        // window; hand off the settle callback so it runs once `isBusy()` is actually false.
        pendingSettle = true;
        return;
      }
      pendingSettle = false;
      const snapshot = new Map(deferredMetas);
      deferredMetas.clear();
      options.onSettled?.(view, snapshot);
    }, settleMs);
  };

  const settleNow = (view?: EditorView | null) => {
    if (destroyed) return;
    const activeView = view ?? options.getView();
    const rawViewComposing = Boolean(activeView && !activeView.isDestroyed && activeView.composing);
    const hadPending =
      composing
      || settling
      || pendingSettle
      || keyGraceTimer !== null
      || deferredMetas.size > 0
      || (rawViewComposing && !staleViewComposing);
    if (!hadPending) return;
    if (activeView && !activeView.isDestroyed) {
      flushViewDomObserver(activeView);
      if (activeView.composing) {
        staleViewComposing = true;
      }
    }
    composing = false;
    settling = false;
    pendingSettle = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    syncBusyRef();
    const snapshot = new Map(deferredMetas);
    deferredMetas.clear();
    if (activeView && !activeView.isDestroyed) {
      options.onSettled?.(activeView, snapshot);
    }
  };

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (!isLiveBlockImeKeyEvent(event)) return false;
    if (event.isComposing) {
      enterComposition();
    } else {
      options.onBareImeKey?.();
      clearKeyGraceTimer();
      keyGraceTimer = setTimeout(() => {
        keyGraceTimer = null;
        syncBusyRef();
        if (!destroyed && !composing && !settling) {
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
    if (!isDeferrableImeDecorationTransaction(tr, isBusy(view))) return false;
    let captured = false;
    for (const key of deferrableKeys) {
      const value = tr.getMeta(key as Parameters<typeof tr.getMeta>[0]);
      if (value !== undefined) {
        deferredMetas.set(key, value);
        captured = true;
      }
    }
    return captured;
  };

  const isDirectNonComposingTextInput = (event: InputEvent, view: EditorView): boolean =>
    !isLiveBlockImeInputEvent(event)
    && event.inputType === "insertText"
    && !composing
    && !settling
    && !view.composing;

  const domEvents = {
    beforeinput: (inputView: EditorView, event: Event) => {
      const inputEvent = event as InputEvent;
      if (isLiveBlockImeInputEvent(inputEvent)) {
        enterComposition();
      } else if (keyGraceTimer !== null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        // Chinese/CJK IMEs fire a bare `Process`/keyCode-229 keydown for punctuation like `@`/`＠`
        // followed immediately by a plain non-composing `insertText`. Clear the speculative grace
        // window before ProseMirror's transaction so `@` completion opens with zero delay.
        clearKeyGraceTimer();
        syncBusyRef();
      }
      return false;
    },
    input: (inputView: EditorView, event: Event) => {
      const inputEvent = event as InputEvent;
      if (isLiveBlockImeInputEvent(inputEvent)) {
        enterComposition();
      } else if (composing) {
        // Voice dictation / macOS Dictation / IMEs can deliver finalized non-composing
        // `input` (`insertText`, `insertReplacementText`, `insertFromDictation`, etc.)
        // before ProseMirror clears `view.composing` (or without firing `compositionend`).
        // Always enter the settle window so `composing` can never stay permanently stuck.
        scheduleSettle();
      } else if (keyGraceTimer !== null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        clearKeyGraceTimer();
        syncBusyRef();
        flushBareKeySettle(inputView);
      } else if ((pendingSettle || deferredMetas.size > 0) && keyGraceTimer === null && isDirectNonComposingTextInput(inputEvent, inputView)) {
        flushBareKeySettle(inputView);
      }
      return false;
    },
    compositionstart: () => {
      enterComposition();
      return false;
    },
    compositionupdate: () => {
      enterComposition();
      return false;
    },
    compositionend: () => {
      scheduleSettle();
      return false;
    },
  };

  const destroy = () => {
    destroyed = true;
    composing = false;
    settling = false;
    pendingSettle = false;
    staleViewComposing = false;
    clearSettleTimer();
    clearKeyGraceTimer();
    deferredMetas.clear();
    syncBusyRef();
  };

  return {
    isBusy,
    isComposing: () => composing,
    enterComposition,
    scheduleSettle,
    settleNow,
    handleKeyDown,
    deferTransaction,
    domEvents,
    destroy,
  };
}

/** Dispatches a single combined ProseMirror transaction for all deferred IME meta entries. */
export function dispatchDeferredImeMetas(
  view: EditorView,
  deferredMetas: ReadonlyMap<unknown, unknown>,
): void {
  if (view.isDestroyed || deferredMetas.size === 0) return;
  let tr = view.state.tr;
  for (const [key, value] of deferredMetas) {
    tr = tr.setMeta(key as Parameters<typeof tr.setMeta>[0], value);
  }
  view.dispatch(tr);
}
