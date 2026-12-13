import type { ProductTailCacheEntry } from "./product-tail-cache";

export interface TailCachePersistStoreLike {
  put(entry: ProductTailCacheEntry): Promise<void>;
  putMany(entries: readonly ProductTailCacheEntry[], deleteIds?: readonly string[]): Promise<void>;
  delete(channelId: string): Promise<void>;
  clear(): Promise<void>;
  hasKnownKey(channelId: string): boolean | undefined;
}

type Timers = {
  readonly setTimeout: (run: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
  readonly now: () => number;
};

const defaultTimers: Timers = {
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
  now: () => Date.now(),
};

/**
 * Coordinates write-through persistence for the durable tail cache:
 * - Focused/immediate channels write on the leading edge (0 ms latency) and
 *   coalesce rapid follow-ups per channel within `debounceMs`.
 * - Background channels record only their dirty `channelId` (never a stale
 *   message snapshot) and flush together in a single `IDBTransaction` (`putMany`)
 *   every `debounceMs`, or immediately on channel switch / `visibilitychange` / `pagehide`.
 * - `purge` synchronously cancels pending dirty writes before issuing `delete`
 *   so an expiring batch never resurrects deleted or recalled history.
 */
export function createProductTailCachePersistQueue(options: {
  readonly getStore: () => TailCachePersistStoreLike | null;
  readonly buildEntry: (channelId: string) => { readonly ready: boolean; readonly entry: ProductTailCacheEntry | null };
  readonly debounceMs: number;
  readonly timers?: Timers;
}) {
  const timers = options.timers ?? defaultTimers;
  const immediateTimers = new Map<string, unknown>();
  const lastPersistAt = new Map<string, number>();
  const backgroundDirty = new Set<string>();
  let batchTimer: unknown = null;

  const shouldDeleteMissingEntry = (store: TailCachePersistStoreLike, channelId: string): boolean => {
    // Fail-closed until `readAll()` has established the authoritative on-disk key set.
    return store.hasKnownKey(channelId) !== false;
  };

  const flushSingleImmediate = (channelId: string) => {
    backgroundDirty.delete(channelId);
    const store = options.getStore();
    if (!store) return;
    const built = options.buildEntry(channelId);
    if (!built.ready) return;
    lastPersistAt.set(channelId, timers.now());
    if (built.entry) {
      void store.put(built.entry);
    } else if (shouldDeleteMissingEntry(store, channelId)) {
      void store.delete(channelId);
    }
  };

  const flushBackgroundBatch = () => {
    if (batchTimer !== null) {
      timers.clearTimeout(batchTimer);
      batchTimer = null;
    }
    if (backgroundDirty.size === 0) return;
    const store = options.getStore();
    if (!store) {
      backgroundDirty.clear();
      return;
    }
    const ids = Array.from(backgroundDirty);
    backgroundDirty.clear();
    const stamp = timers.now();
    const puts: ProductTailCacheEntry[] = [];
    const deletes: string[] = [];
    for (const channelId of ids) {
      const built = options.buildEntry(channelId);
      if (!built.ready) continue;
      lastPersistAt.set(channelId, stamp);
      if (built.entry) {
        puts.push(built.entry);
      } else if (shouldDeleteMissingEntry(store, channelId)) {
        deletes.push(channelId);
      }
    }
    if (puts.length > 0 || deletes.length > 0) {
      void store.putMany(puts, deletes);
    }
  };

  return {
    schedule(channelId: string, immediate: boolean) {
      if (!channelId || !options.getStore()) return;
      if (!immediate) {
        // If an immediate trailing timer is already pending for this channel, let it own the flush.
        if (immediateTimers.has(channelId)) return;
        backgroundDirty.add(channelId);
        if (batchTimer === null) {
          batchTimer = timers.setTimeout(() => {
            batchTimer = null;
            flushBackgroundBatch();
          }, options.debounceMs);
        }
        return;
      }
      backgroundDirty.delete(channelId);
      const now = timers.now();
      const last = lastPersistAt.get(channelId) ?? 0;
      const elapsed = now - last;
      if (elapsed >= options.debounceMs && !immediateTimers.has(channelId)) {
        flushSingleImmediate(channelId);
        return;
      }
      if (immediateTimers.has(channelId)) return;
      const waitMs = Math.max(0, options.debounceMs - elapsed);
      immediateTimers.set(channelId, timers.setTimeout(() => {
        immediateTimers.delete(channelId);
        flushSingleImmediate(channelId);
      }, waitMs));
    },

    /** Flush every pending immediate timer and background batch synchronously into one transaction. */
    flushPending() {
      for (const [channelId, handle] of immediateTimers) {
        timers.clearTimeout(handle);
        backgroundDirty.add(channelId);
      }
      immediateTimers.clear();
      flushBackgroundBatch();
    },

    purge(channelId?: string) {
      const store = options.getStore();
      if (channelId === undefined) {
        for (const handle of immediateTimers.values()) timers.clearTimeout(handle);
        immediateTimers.clear();
        if (batchTimer !== null) {
          timers.clearTimeout(batchTimer);
          batchTimer = null;
        }
        backgroundDirty.clear();
        lastPersistAt.clear();
        void store?.clear();
        return;
      }
      const pending = immediateTimers.get(channelId);
      if (pending !== undefined) {
        timers.clearTimeout(pending);
        immediateTimers.delete(channelId);
      }
      backgroundDirty.delete(channelId);
      lastPersistAt.delete(channelId);
      void store?.delete(channelId);
    },

    cancelTimers() {
      for (const handle of immediateTimers.values()) timers.clearTimeout(handle);
      immediateTimers.clear();
      if (batchTimer !== null) {
        timers.clearTimeout(batchTimer);
        batchTimer = null;
      }
      backgroundDirty.clear();
    },
  };
}
