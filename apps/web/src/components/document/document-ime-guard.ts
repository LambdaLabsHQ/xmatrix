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
  readonly onBareImeKeySettled?: () => void;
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
 * Unified CJK/IME composition guard shared across Memory (`PageEditor`) and Flow
 * (`LiveBlockEditor`). Defers non-document decoration transactions and pauses
 * disruptive UI/sync timers while IME composition is active or settling so
 * `contenteditable` DOM mutations never abort active CJK composition.
 */
export function createDocumentImeGuard(options: DocumentImeGuardOptions): DocumentImeGuard {
  const settleMs = options.settleMs ?? LIVE_BLOCK_IME_SETTLE_MS;
  let composing = false;
  let settling = false;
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
    const activeView = view ?? options.getView();
    return (
      shouldDeferLiveBlockCommit({
        composing,
        viewComposing: Boolean(activeView && !activeView.isDestroyed && activeView.composing),
        settling,
      })
      || keyGraceTimer !== null
    );
  };

  const enterComposition = () => {
    if (destroyed) return;
    composing = true;
    settling = false;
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
        syncBusyRef();
        return;
      }
      if (view.composing && attempt < 5) {
        scheduleSettle(attempt + 1);
        return;
      }
      settling = false;
      syncBusyRef();
      const snapshot = new Map(deferredMetas);
      deferredMetas.clear();
      options.onSettled?.(view, snapshot);
    }, settleMs);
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
          if (view && !view.isDestroyed && !view.composing) {
            const snapshot = new Map(deferredMetas);
            deferredMetas.clear();
            if (snapshot.size > 0) {
              options.onSettled?.(view, snapshot);
            } else {
              options.onBareImeKeySettled?.();
            }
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

  const domEvents = {
    beforeinput: (_view: EditorView, event: Event) => {
      if (isLiveBlockImeInputEvent(event as InputEvent)) {
        enterComposition();
      }
      return false;
    },
    input: (inputView: EditorView, event: Event) => {
      if (isLiveBlockImeInputEvent(event as InputEvent)) {
        enterComposition();
      } else if (composing && !inputView.composing) {
        scheduleSettle();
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
