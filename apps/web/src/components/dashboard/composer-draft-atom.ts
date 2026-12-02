/** Thin functional reactive cell (`ComposerDraftAtom`) + RAII-scoped ephemeral DOM surface registry. */

import { createScope, type Disposer, type Scope } from "@/lib/lifecycle/scope";
import {
  createDraftBook, emptyDraftBook, mergeHydratedDraftBook, overChannel, persistDraftBook, readChannel,
  type AccountId, type ChannelKey, type ComposerDraft, type DraftBook, type StorageLike,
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
  let accountScope = appScope.child("account", "composer-account-initial");
  let hydratedAccount: AccountId | null = options.accountId ?? null;
  let book: DraftBook = hydratedAccount !== null ? createDraftBook(hydratedAccount, storage) : emptyDraftBook(null);
  let cancelPersist: Disposer = NOOP;
  let pendingFocus: { readonly channel: ChannelKey; readonly cancel: Disposer } | null = null;
  let pendingSurfaceSync: {
    readonly channel: ChannelKey;
    readonly opts: { readonly cursor: number; readonly text: string; readonly completion: "reopen" | "dismiss"; readonly focus?: boolean };
  } | null = null;

  const globalListeners = new Set<() => void>();
  const channelListeners = new Map<ChannelKey, Set<() => void>>();
  const surfaces = new Map<ChannelKey, ComposerSurfaceHandlers>();

  const stopPersist = () => { cancelPersist(); cancelPersist = NOOP; };
  const clearPendingFocus = () => { if (pendingFocus) { const c = pendingFocus; pendingFocus = null; c.cancel(); } };
  const clearPendingSurfaceSync = () => { pendingSurfaceSync = null; };
  const notifyGlobal = () => { for (const fn of Array.from(globalListeners)) fn(); };
  const notifyChannel = (ch: ChannelKey) => {
    const list = channelListeners.get(ch);
    if (list) for (const fn of Array.from(list)) fn();
  };

  const notifyDiff = (prev: DraftBook, next: DraftBook, onlyChannel?: ChannelKey) => {
    if (prev === next) return;
    if (onlyChannel) {
      if (readChannel(prev, onlyChannel) !== readChannel(next, onlyChannel)) { notifyChannel(onlyChannel); notifyGlobal(); }
      return;
    }
    if (prev.accountId !== next.accountId) {
      for (const ch of Array.from(channelListeners.keys())) notifyChannel(ch);
      notifyGlobal();
      return;
    }
    let any = false;
    for (const key of new Set([...prev.drafts.keys(), ...next.drafts.keys()])) {
      if (readChannel(prev, key) !== readChannel(next, key)) { any = true; notifyChannel(key); }
    }
    if (any) notifyGlobal();
  };

  const flush = () => { stopPersist(); if (book.accountId) persistDraftBook(book, storage); };
  const schedulePersist = (mode: PersistMode) => {
    if (mode === "none" || !book.accountId || !appScope.alive) return;
    stopPersist();
    if (mode === "immediate") { persistDraftBook(book, storage); return; }
    cancelPersist = accountScope.timeout(() => { cancelPersist = NOOP; persistDraftBook(book, storage); }, debounceMs);
  };

  const applyBook = (next: DraftBook, mode: PersistMode, onlyChannel?: ChannelKey) => {
    const prev = book;
    if (next !== prev) { book = next; notifyDiff(prev, next, onlyChannel); }
    schedulePersist(mode);
  };

  const focusChannel = (channel: ChannelKey) => {
    clearPendingFocus();
    const surface = surfaces.get(channel);
    if (surface) { surface.focus(); return; }
    if (!accountScope.alive) return;
    const cancel = accountScope.raf(() => {
      if (pendingFocus?.channel === channel) pendingFocus = null;
      surfaces.get(channel)?.focus();
    });
    pendingFocus = { channel, cancel };
  };

  return {
    getBook: () => book,
    read: (channel: ChannelKey | null | undefined) => readChannel(book, channel),
    update: (transform: (current: DraftBook) => DraftBook, opts?: { readonly persist?: PersistMode }): DraftBook => {
      applyBook(transform(book), opts?.persist ?? "none");
      return book;
    },
    updateChannel: (channel: ChannelKey, transform: (draft: ComposerDraft) => ComposerDraft, opts?: { readonly persist?: PersistMode }): ComposerDraft => {
      applyBook(overChannel(book, channel, transform), opts?.persist ?? "none", channel);
      return readChannel(book, channel);
    },
    setAccount(nextAccount: AccountId | null): void {
      const prev = book;
      if (prev.accountId === nextAccount) {
        if (nextAccount !== null && hydratedAccount !== nextAccount) {
          hydratedAccount = nextAccount;
          applyBook(mergeHydratedDraftBook(prev, createDraftBook(nextAccount, storage)), "none");
        }
        return;
      }
      stopPersist();
      clearPendingFocus();
      clearPendingSurfaceSync();
      accountScope.dispose();
      accountScope = appScope.child("account", `composer-account:${nextAccount ?? "signed-out"}`);
      hydratedAccount = nextAccount;
      book = nextAccount !== null ? createDraftBook(nextAccount, storage) : emptyDraftBook(null);
      notifyDiff(prev, book);
    },
    flush,
    attachWindowPersistence(scope: Scope): void {
      if (typeof window === "undefined" || typeof document === "undefined") return;
      scope.listen(window, "pagehide", flush);
      scope.listen(document, "visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
      scope.defer(() => { clearPendingFocus(); flush(); });
    },
    subscribeChannel(channel: ChannelKey | null | undefined, listener: () => void): Disposer {
      if (!channel) return NOOP;
      const listeners = channelListeners.get(channel) ?? new Set<() => void>();
      channelListeners.set(channel, listeners);
      listeners.add(listener);
      return () => { listeners.delete(listener); if (listeners.size === 0) channelListeners.delete(channel); };
    },
    subscribe(listener: () => void): Disposer {
      globalListeners.add(listener);
      return () => { globalListeners.delete(listener); };
    },
    registerSurface(scope: Scope, channel: ChannelKey, handlers: ComposerSurfaceHandlers): void {
      if (!scope.alive) return;
      surfaces.set(channel, handlers);
      scope.defer(() => { if (surfaces.get(channel) === handlers) surfaces.delete(channel); });
      if (pendingSurfaceSync?.channel === channel) {
        const { opts } = pendingSurfaceSync;
        pendingSurfaceSync = null;
        if (opts.focus) { clearPendingFocus(); handlers.focus(); }
        handlers.syncCaret(opts.cursor, opts.text);
        if (opts.completion === "reopen") handlers.reopenCompletion(); else handlers.dismissCompletion();
        return;
      }
      if (pendingFocus?.channel === channel) { clearPendingFocus(); handlers.focus(); }
    },
    focusChannel,
    readLiveCursor: (channel: ChannelKey) => surfaces.get(channel)?.readLiveCursor(),
    syncSurfaceAfterInsert(channel: ChannelKey, opts: { readonly cursor: number; readonly text: string; readonly completion: "reopen" | "dismiss"; readonly focus?: boolean }): void {
      const surface = surfaces.get(channel);
      if (surface) {
        pendingSurfaceSync = null;
        if (opts.focus) focusChannel(channel);
        surface.syncCaret(opts.cursor, opts.text);
        if (opts.completion === "reopen") surface.reopenCompletion(); else surface.dismissCompletion();
        return;
      }
      pendingSurfaceSync = { channel, opts };
      if (opts.focus) focusChannel(channel);
    },
    dispose(): void {
      stopPersist();
      clearPendingFocus();
      clearPendingSurfaceSync();
      surfaces.clear();
      channelListeners.clear();
      globalListeners.clear();
      appScope.dispose();
    },
  };
}

export type ComposerDraftAtom = ReturnType<typeof createComposerDraftAtom>;
