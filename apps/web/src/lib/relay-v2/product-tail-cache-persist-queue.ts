import type { ProductTailCacheEntry } from "./product-tail-cache";

export interface TailCachePersistStoreLike {
  put(entry: ProductTailCacheEntry): Promise<void>;
  putMany(entries: readonly ProductTailCacheEntry[], deleteIds?: readonly string[]): Promise<void>;
  delete(channelId: string): Promise<void>;
  clear(): Promise<void>;
  hasKnownKey(channelId: string): boolean | undefined;
}

export interface TailCachePersistClock {
  now(): number;
  scheduleAfter(callback: () => void, delayMs: number): unknown;
  cancelScheduled(token: unknown): void;
}

const systemPersistClock: TailCachePersistClock = {
  now: () => Date.now(),
  scheduleAfter: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  cancelScheduled: (token) => globalThis.clearTimeout(token as ReturnType<typeof globalThis.setTimeout>),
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
  readonly clock?: TailCachePersistClock;
}) {
  const clock = options.clock ?? systemPersistClock;
  const immediateTimers = new Map<string, unknown>();
  const lastPersistAt = new Map<string, number>();
  const backgroundDirty = new Set<string>();
  let batchTimer: unknown = null;

  const shouldDeleteMissingEntry = (store: TailCachePersistStoreLike, channelId: string): boolean => {
    // Fail-closed until `readAll()` has established the authoritative on-disk key set.
    return store.hasKnownKey(channelId) !== false;
  };

  const clearScheduledWork = () => {
    for (const token of immediateTimers.values()) clock.cancelScheduled(token);
    immediateTimers.clear();
    if (batchTimer !== null) {
      clock.cancelScheduled(batchTimer);
      batchTimer = null;
    }
    backgroundDirty.clear();
  };

  const flushSingleImmediate = (channelId: string) => {
    backgroundDirty.delete(channelId);
    const store = options.getStore();
    if (!store) return;
    const built = options.buildEntry(channelId);
    if (!built.ready) return;
    lastPersistAt.set(channelId, clock.now());
    if (built.entry) {
      void store.put(built.entry);
    } else if (shouldDeleteMissingEntry(store, channelId)) {
      void store.delete(channelId);
    }
  };

  const flushBackgroundBatch = () => {
    if (batchTimer !== null) {
      clock.cancelScheduled(batchTimer);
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
    const stamp = clock.now();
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
          batchTimer = clock.scheduleAfter(() => {
            batchTimer = null;
            flushBackgroundBatch();
          }, options.debounceMs);
        }
        return;
      }
      backgroundDirty.delete(channelId);
      const now = clock.now();
      const last = lastPersistAt.get(channelId) ?? 0;
      const elapsed = now - last;
      if (elapsed >= options.debounceMs && !immediateTimers.has(channelId)) {
        flushSingleImmediate(channelId);
        return;
      }
      if (immediateTimers.has(channelId)) return;
      const waitMs = Math.max(0, options.debounceMs - elapsed);
      immediateTimers.set(channelId, clock.scheduleAfter(() => {
        immediateTimers.delete(channelId);
        flushSingleImmediate(channelId);
      }, waitMs));
    },

    /**
     * Cancel any in-flight timers while retaining dirty channel IDs in
     * `backgroundDirty` so an active foreground channel switch can paint Frame 0
     * first and then flush via `flushPending()` post-paint (or immediately on
     * `visibilitychange` / `pagehide`).
     */
    holdTimersForPostPaintFlush(): boolean {
      for (const [channelId, token] of immediateTimers) {
        clock.cancelScheduled(token);
        backgroundDirty.add(channelId);
      }
      immediateTimers.clear();
      if (batchTimer !== null) {
        clock.cancelScheduled(batchTimer);
        batchTimer = null;
      }
      return backgroundDirty.size > 0;
    },

    /** Flush every pending immediate timer and background batch synchronously into one transaction. */
    flushPending() {
      for (const [channelId, token] of immediateTimers) {
        clock.cancelScheduled(token);
        backgroundDirty.add(channelId);
      }
      immediateTimers.clear();
      flushBackgroundBatch();
    },

    purge(channelId?: string) {
      const store = options.getStore();
      if (channelId === undefined) {
        clearScheduledWork();
        lastPersistAt.clear();
        void store?.clear();
        return;
      }
      const pending = immediateTimers.get(channelId);
      if (pending !== undefined) {
        clock.cancelScheduled(pending);
        immediateTimers.delete(channelId);
      }
      backgroundDirty.delete(channelId);
      lastPersistAt.delete(channelId);
      void store?.delete(channelId);
    },

    cancelTimers() {
      clearScheduledWork();
    },
  };
}
