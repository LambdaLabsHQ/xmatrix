/**
 * Thin functional reactive cell (`ComposerDraftAtom`) + RAII-scoped ephemeral DOM surface registry.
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

const NOOP: Disposer = () => {};

export function createComposerDraftAtom(options: ComposerDraftAtomOptions = {}) {
  const { storage, debounceMs = 250 } = options;
  const appScope = createScope("app", options.label ?? "composer-draft-atom");
  let accountScope: Scope<"account"> = appScope.child("account", "composer-account-initial");
  let hydratedAccount: AccountId | null = options.accountId ?? null;
  let book: DraftBook = hydratedAccount !== null ? createDraftBook(hydratedAccount, storage) : emptyDraftBook(null);
  let cancelPersist: Disposer = NOOP;
  let pendingFocus: { readonly channel: ChannelKey; readonly cancel: Disposer } | null = null;

  const globalListeners = new Set<() => void>();
  const channelListeners = new Map<ChannelKey, Set<() => void>>();
  const surfaces = new Map<ChannelKey, ComposerSurfaceHandlers>();

  const clearPendingFocus = () => {
    if (!pendingFocus) return;
    const current = pendingFocus;
    pendingFocus = null;
    current.cancel();
  };

  const notifyGlobal = () => { for (const fn of Array.from(globalListeners)) fn(); };
  const notifyChannel = (ch: ChannelKey) => {
    const listeners = channelListeners.get(ch);
    if (listeners) for (const fn of Array.from(listeners)) fn();
  };

  const notifyDiff = (prev: DraftBook, next: DraftBook) => {
    if (prev === next) return;
    if (prev.accountId !== next.accountId) {
      for (const ch of Array.from(channelListeners.keys())) notifyChannel(ch);
      notifyGlobal();
      return;
    }
    let any = false;
    for (const key of new Set<ChannelKey>([...prev.drafts.keys(), ...next.drafts.keys()])) {
      if (readChannel(prev, key) !== readChannel(next, key)) { any = true; notifyChannel(key); }
    }
    if (any) notifyGlobal();
  };

  const flush = () => {
    cancelPersist();
    cancelPersist = NOOP;
    if (book.accountId) persistDraftBook(book, storage);
  };

  const schedulePersist = (mode: PersistMode) => {
    if (mode === "none" || !book.accountId || !appScope.alive) return;
    cancelPersist();
    cancelPersist = NOOP;
    if (mode === "immediate") { persistDraftBook(book, storage); return; }
    cancelPersist = accountScope.timeout(() => { cancelPersist = NOOP; persistDraftBook(book, storage); }, debounceMs);
  };

  const focusChannel = (channel: ChannelKey) => {
    const surface = surfaces.get(channel);
    if (surface) { clearPendingFocus(); surface.focus(); return; }
    if (!accountScope.alive) return;
    clearPendingFocus();
    const cancel = accountScope.raf(() => {
      const live = surfaces.get(channel);
      if (pendingFocus?.channel === channel) pendingFocus = null;
      live?.focus();
    });
    pendingFocus = { channel, cancel };
  };

  return {
    getBook: () => book,
    read: (channel: ChannelKey | null | undefined) => readChannel(book, channel),

    update(transform: (current: DraftBook) => DraftBook, opts?: { readonly persist?: PersistMode }): DraftBook {
      const prev = book;
      const next = transform(prev);
      if (next !== prev) { book = next; notifyDiff(prev, next); }
      schedulePersist(opts?.persist ?? "none");
      return book;
    },

    updateChannel(
      channel: ChannelKey,
      transform: (draft: ComposerDraft) => ComposerDraft,
      opts?: { readonly persist?: PersistMode },
    ): ComposerDraft {
      const prev = book;
      const next = overChannel(prev, channel, transform);
      if (next !== prev) {
        book = next;
        if (readChannel(prev, channel) !== readChannel(next, channel)) { notifyChannel(channel); notifyGlobal(); }
      }
      schedulePersist(opts?.persist ?? "none");
      return readChannel(book, channel);
    },

    setAccount(nextAccount: AccountId | null): void {
      const prev = book;
      if (prev.accountId === nextAccount) {
        if (nextAccount !== null && hydratedAccount !== nextAccount) {
          hydratedAccount = nextAccount;
          const merged = mergeHydratedDraftBook(prev, createDraftBook(nextAccount, storage));
          if (merged !== prev) { book = merged; notifyDiff(prev, merged); }
        }
        return;
      }
      cancelPersist();
      cancelPersist = NOOP;
      clearPendingFocus();
      accountScope.dispose();
      accountScope = appScope.child("account", `composer-account:${nextAccount ?? "signed-out"}`);
      hydratedAccount = nextAccount;
      book = nextAccount !== null ? createDraftBook(nextAccount, storage) : emptyDraftBook(null);
      notifyDiff(prev, book);
    },

    flush,

    attachWindowPersistence(scope: Scope<ScopeKind>): void {
      if (typeof window === "undefined" || typeof document === "undefined") return;
      scope.listen(window, "pagehide", flush);
      scope.listen(document, "visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
      scope.defer(() => { clearPendingFocus(); flush(); });
    },

    subscribeChannel(channel: ChannelKey | null | undefined, listener: () => void): Disposer {
      if (!channel) return NOOP;
      let listeners = channelListeners.get(channel);
      if (!listeners) { listeners = new Set(); channelListeners.set(channel, listeners); }
      listeners.add(listener);
      return () => { listeners.delete(listener); if (listeners.size === 0) channelListeners.delete(channel); };
    },

    subscribe(listener: () => void): Disposer {
      globalListeners.add(listener);
      return () => { globalListeners.delete(listener); };
    },

    registerSurface(scope: Scope<ScopeKind>, channel: ChannelKey, handlers: ComposerSurfaceHandlers): void {
      if (!scope.alive) return;
      surfaces.set(channel, handlers);
      scope.defer(() => { if (surfaces.get(channel) === handlers) surfaces.delete(channel); });
      if (pendingFocus?.channel === channel) { clearPendingFocus(); handlers.focus(); }
    },

    focusChannel,
    readLiveCursor: (channel: ChannelKey) => surfaces.get(channel)?.readLiveCursor(),

    syncSurfaceAfterInsert(
      channel: ChannelKey,
      opts: { readonly cursor: number; readonly text: string; readonly completion: "reopen" | "dismiss"; readonly focus?: boolean },
    ): void {
      const surface = surfaces.get(channel);
      if (surface) {
        surface.syncCaret(opts.cursor, opts.text);
        if (opts.completion === "reopen") surface.reopenCompletion();
        else surface.dismissCompletion();
      }
      if (opts.focus) focusChannel(channel);
    },

    dispose(): void {
      cancelPersist();
      cancelPersist = NOOP;
      clearPendingFocus();
      surfaces.clear();
      channelListeners.clear();
      globalListeners.clear();
      appScope.dispose();
    },
  };
}

export type ComposerDraftAtom = ReturnType<typeof createComposerDraftAtom>;
