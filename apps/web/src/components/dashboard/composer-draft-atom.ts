/**
 * Thin functional reactive cell (`ComposerDraftAtom`) + RAII-scoped ephemeral
 * DOM surface registry.
 *
 * - Holds an immutable `DraftBook` updated solely via pure functions
 *   (`book => DraftBook` or `overChannel(book, ch, draft => Draft)`).
 * - Exposes per-channel `useSyncExternalStore` subscriptions so typing in
 *   channel A re-renders ONLY channel A's mounted `<Composer>`, never the shell.
 * - Manages debounced sessionStorage persistence and window visibility flushes
 *   through an RAII `Scope` (recreated per account so timers/listeners never
 *   leak across account switches or unmount).
 * - Dispatches DOM-only impulses (`focus`, `syncCaret`, `reopenCompletion`,
 *   `dismissCompletion`) directly to the live mounted surface registered by
 *   `<Composer>` — zero sticky request state, zero `handled*Ref`.
 */

import { createScope, type Disposer, type Scope, type ScopeKind } from "@/lib/lifecycle/scope";
import {
  createDraftBook,
  emptyDraftBook,
  mergeHydratedDraftBook,
  overChannel,
  persistDraftBook,
  readChannel,
  type AccountId,
  type ChannelKey,
  type ComposerDraft,
  type DraftBook,
  type ReplyTargetRef,
  type StorageLike,
} from "./composer-draft-algebra";

export type PersistMode = "none" | "debounced" | "immediate";

export interface ComposerSurfaceHandlers {
  focus(): void;
  reopenCompletion(): void;
  dismissCompletion(): void;
  syncCaret(cursor: number, text: string): void;
  readLiveCursor(): number | undefined;
}

export interface ComposerDraftAtomOptions {
  readonly accountId?: AccountId | null;
  readonly storage?: StorageLike | null;
  readonly debounceMs?: number;
  readonly label?: string;
}

export interface ComposerDraftAtom<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
> {
  getBook(): DraftBook<TAttachment, TReply>;
  read(channel: ChannelKey | null | undefined): ComposerDraft<TAttachment, TReply>;
  /** Applies a pure `DraftBook → DraftBook` transformation and notifies affected channels. */
  update(
    transform: (book: DraftBook<TAttachment, TReply>) => DraftBook<TAttachment, TReply>,
    options?: { readonly persist?: PersistMode },
  ): DraftBook<TAttachment, TReply>;
  /** Lifts a pure `Draft → Draft` transformation via `overChannel` and notifies only `channel`. */
  updateChannel(
    channel: ChannelKey,
    transform: (draft: ComposerDraft<TAttachment, TReply>) => ComposerDraft<TAttachment, TReply>,
    options?: { readonly persist?: PersistMode },
  ): ComposerDraft<TAttachment, TReply>;
  /** Switches the active account, tearing down the prior account Scope and hydrating the next. */
  setAccount(nextAccount: AccountId | null): void;
  /** Cancels any pending debounce timer and writes the current book to storage immediately. */
  flush(): void;
  /** Attaches `pagehide` / `visibilitychange` flush listeners to `scope` (RAII-managed). */
  attachWindowPersistence(scope: Scope<ScopeKind>): void;
  /** Subscribes to changes of a single channel's draft (for `useSyncExternalStore`). */
  subscribeChannel(channel: ChannelKey | null | undefined, listener: () => void): Disposer;
  /** Subscribes to any change in the book. */
  subscribe(listener: () => void): Disposer;
  /** Registers a mounted Composer's ephemeral DOM handlers; auto-unregisters when `scope` disposes. */
  registerSurface(scope: Scope<ScopeKind>, channel: ChannelKey, handlers: ComposerSurfaceHandlers): void;
  /** Focuses `channel`'s composer now if mounted, or hands off for 1 animation frame if mounting next commit. */
  focusChannel(channel: ChannelKey): void;
  /** Reads the live DOM caret of `channel`'s mounted composer, if any. */
  readLiveCursor(channel: ChannelKey): number | undefined;
  /** Synchronizes caret & completion UI on the live mounted composer after a programmatic insert. */
  syncSurfaceAfterInsert(
    channel: ChannelKey,
    options: {
      readonly cursor: number;
      readonly text: string;
      readonly completion: "reopen" | "dismiss";
      readonly focus?: boolean;
    },
  ): void;
  /** Disposes all owned scopes, timers, listeners, and surface bindings. */
  dispose(): void;
}

const DEFAULT_DEBOUNCE_MS = 250;
const NOOP: Disposer = () => {};

export function createComposerDraftAtom<
  TAttachment = unknown,
  TReply extends ReplyTargetRef = ReplyTargetRef,
>(options: ComposerDraftAtomOptions = {}): ComposerDraftAtom<TAttachment, TReply> {
  const storage = options.storage;
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const appScope = createScope("app", options.label ?? "composer-draft-atom");

  let accountScope: Scope<"account"> = appScope.child("account", "composer-account-initial");
  let hydratedAccount: AccountId | null = options.accountId ?? null;
  let book: DraftBook<TAttachment, TReply> =
    hydratedAccount !== null
      ? createDraftBook<TAttachment, TReply>(hydratedAccount, storage)
      : emptyDraftBook<TAttachment, TReply>(null);

  let cancelPersistTimer: Disposer = NOOP;
  let pendingFocus: { readonly channel: ChannelKey; readonly cancel: Disposer } | null = null;

  const globalListeners = new Set<() => void>();
  const channelListeners = new Map<ChannelKey, Set<() => void>>();
  const surfaces = new Map<ChannelKey, ComposerSurfaceHandlers>();

  function clearPendingFocus() {
    if (!pendingFocus) return;
    const current = pendingFocus;
    pendingFocus = null;
    current.cancel();
  }

  function notifyGlobal() {
    for (const listener of Array.from(globalListeners)) listener();
  }

  function notifyChannel(channel: ChannelKey) {
    const listeners = channelListeners.get(channel);
    if (!listeners) return;
    for (const listener of Array.from(listeners)) listener();
  }

  function notifyChangedChannels(
    prev: DraftBook<TAttachment, TReply>,
    next: DraftBook<TAttachment, TReply>,
  ) {
    if (prev === next) return;
    if (prev.accountId !== next.accountId) {
      for (const channel of Array.from(channelListeners.keys())) {
        notifyChannel(channel);
      }
      notifyGlobal();
      return;
    }
    const keys = new Set<ChannelKey>([...prev.drafts.keys(), ...next.drafts.keys()]);
    let anyChanged = false;
    for (const key of keys) {
      if (readChannel(prev, key) !== readChannel(next, key)) {
        anyChanged = true;
        notifyChannel(key);
      }
    }
    if (anyChanged) notifyGlobal();
  }

  function schedulePersist(mode: PersistMode) {
    if (mode === "none" || !book.accountId || !appScope.alive) return;
    cancelPersistTimer();
    cancelPersistTimer = NOOP;
    if (mode === "immediate") {
      persistDraftBook(book, storage);
      return;
    }
    cancelPersistTimer = accountScope.timeout(() => {
      cancelPersistTimer = NOOP;
      persistDraftBook(book, storage);
    }, debounceMs);
  }

  function flush() {
    cancelPersistTimer();
    cancelPersistTimer = NOOP;
    if (book.accountId) {
      persistDraftBook(book, storage);
    }
  }

  const atom: ComposerDraftAtom<TAttachment, TReply> = {
    getBook() {
      return book;
    },

    read(channel) {
      return readChannel(book, channel);
    },

    update(transform, opts) {
      const prev = book;
      const next = transform(prev);
      if (next !== prev) {
        book = next;
        notifyChangedChannels(prev, next);
      }
      schedulePersist(opts?.persist ?? "none");
      return book;
    },

    updateChannel(channel, transform, opts) {
      const prev = book;
      const next = overChannel(prev, channel, transform);
      if (next !== prev) {
        book = next;
        if (readChannel(prev, channel) !== readChannel(next, channel)) {
          notifyChannel(channel);
          notifyGlobal();
        }
      }
      schedulePersist(opts?.persist ?? "none");
      return readChannel(book, channel);
    },

    setAccount(nextAccount) {
      const prev = book;
      if (prev.accountId === nextAccount) {
        if (nextAccount !== null && hydratedAccount !== nextAccount) {
          hydratedAccount = nextAccount;
          const hydrated = createDraftBook<TAttachment, TReply>(nextAccount, storage);
          const merged = mergeHydratedDraftBook(prev, hydrated);
          if (merged !== prev) {
            book = merged;
            notifyChangedChannels(prev, merged);
          }
        }
        return;
      }

      // Account changed: dispose prior account scope (cancels pending timers & focus handoff).
      cancelPersistTimer();
      cancelPersistTimer = NOOP;
      clearPendingFocus();
      accountScope.dispose();
      accountScope = appScope.child("account", `composer-account:${nextAccount ?? "signed-out"}`);
      hydratedAccount = nextAccount;

      // Law #8: new account's DraftBook is constructed exclusively from nextAccount + its own storage.
      const next =
        nextAccount !== null
          ? createDraftBook<TAttachment, TReply>(nextAccount, storage)
          : emptyDraftBook<TAttachment, TReply>(null);
      book = next;
      notifyChangedChannels(prev, next);
    },

    flush,

    attachWindowPersistence(scope) {
      if (typeof window === "undefined" || typeof document === "undefined") return;
      scope.listen(window, "pagehide", flush);
      scope.listen(document, "visibilitychange", () => {
        if (document.visibilityState === "hidden") flush();
      });
      scope.defer(() => {
        clearPendingFocus();
        flush();
      });
    },

    subscribeChannel(channel, listener) {
      if (!channel) return NOOP;
      let listeners = channelListeners.get(channel);
      if (!listeners) {
        listeners = new Set();
        channelListeners.set(channel, listeners);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) channelListeners.delete(channel);
      };
    },

    subscribe(listener) {
      globalListeners.add(listener);
      return () => {
        globalListeners.delete(listener);
      };
    },

    registerSurface(scope, channel, handlers) {
      if (!scope.alive) return;
      surfaces.set(channel, handlers);
      scope.defer(() => {
        if (surfaces.get(channel) === handlers) {
          surfaces.delete(channel);
        }
      });
      if (pendingFocus && pendingFocus.channel === channel) {
        clearPendingFocus();
        handlers.focus();
      }
    },

    focusChannel(channel) {
      const surface = surfaces.get(channel);
      if (surface) {
        clearPendingFocus();
        surface.focus();
        return;
      }
      if (!accountScope.alive) return;
      // 1-frame self-expiring handoff for cross-navigation focus: never becomes sticky state.
      clearPendingFocus();
      const cancel = accountScope.raf(() => {
        const live = surfaces.get(channel);
        if (pendingFocus?.channel === channel) pendingFocus = null;
        live?.focus();
      });
      pendingFocus = { channel, cancel };
    },

    readLiveCursor(channel) {
      return surfaces.get(channel)?.readLiveCursor();
    },

    syncSurfaceAfterInsert(channel, opts) {
      const surface = surfaces.get(channel);
      if (surface) {
        surface.syncCaret(opts.cursor, opts.text);
        if (opts.completion === "reopen") surface.reopenCompletion();
        else surface.dismissCompletion();
      }
      if (opts.focus) atom.focusChannel(channel);
    },

    dispose() {
      cancelPersistTimer();
      cancelPersistTimer = NOOP;
      clearPendingFocus();
      surfaces.clear();
      channelListeners.clear();
      globalListeners.clear();
      appScope.dispose();
    },
  };

  return atom;
}
