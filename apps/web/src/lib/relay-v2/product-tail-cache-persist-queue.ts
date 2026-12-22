import {
  createPersistQueueState,
  persistQueueCancelTimers,
  persistQueueFlushPending,
  persistQueueHoldTimers,
  persistQueueOnBatchTimerFired,
  persistQueueOnImmediateTimerFired,
  persistQueuePurgeAll,
  persistQueuePurgeChannel,
  persistQueueRecordPersisted,
  persistQueueSchedule,
  persistQueueShouldDeleteMissing,
} from "#mbt/lib_core";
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

function knownKeyState(store: TailCachePersistStoreLike, channelId: string): number {
  const known = store.hasKnownKey(channelId);
  if (known === undefined) return -1;
  return known ? 1 : 0;
}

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
  const state = createPersistQueueState(options.debounceMs);
  const immediateTokens = new Map<string, unknown>();
  let batchToken: unknown = null;

  const cancelHandles = (channelIds: readonly string[], cancelBatch: boolean) => {
    for (const channelId of channelIds) {
      const token = immediateTokens.get(channelId);
      if (token !== undefined) {
        clock.cancelScheduled(token);
        immediateTokens.delete(channelId);
      }
    }
    if (cancelBatch && batchToken !== null) {
      clock.cancelScheduled(batchToken);
      batchToken = null;
    }
  };

  const flushSingleImmediate = (channelId: string) => {
    const store = options.getStore();
    if (!store) return;
    const built = options.buildEntry(channelId);
    if (!built.ready) return;
    persistQueueRecordPersisted(state, channelId, clock.now());
    if (built.entry) {
      void store.put(built.entry);
    } else if (persistQueueShouldDeleteMissing(knownKeyState(store, channelId))) {
      void store.delete(channelId);
    }
  };

  const flushBatchIds = (store: TailCachePersistStoreLike | null, ids: readonly string[]) => {
    if (!store || ids.length === 0) return;
    const stamp = clock.now();
    const puts: ProductTailCacheEntry[] = [];
    const deletes: string[] = [];
    for (const channelId of ids) {
      const built = options.buildEntry(channelId);
      if (!built.ready) continue;
      persistQueueRecordPersisted(state, channelId, stamp);
      if (built.entry) {
        puts.push(built.entry);
      } else if (persistQueueShouldDeleteMissing(knownKeyState(store, channelId))) {
        deletes.push(channelId);
      }
    }
    if (puts.length > 0 || deletes.length > 0) {
      void store.putMany(puts, deletes);
    }
  };

  return {
    schedule(channelId: string, immediate: boolean) {
      const store = options.getStore();
      const plan = persistQueueSchedule(state, channelId, immediate, clock.now(), Boolean(store));
      if (plan.action === "flush_immediate") {
        flushSingleImmediate(channelId);
      } else if (plan.action === "start_batch_timer") {
        batchToken = clock.scheduleAfter(() => {
          batchToken = null;
          const activeStore = options.getStore();
          const ids = persistQueueOnBatchTimerFired(state, Boolean(activeStore));
          flushBatchIds(activeStore, ids);
        }, plan.delayMs);
      } else if (plan.action === "start_immediate_timer") {
        immediateTokens.set(channelId, clock.scheduleAfter(() => {
          immediateTokens.delete(channelId);
          persistQueueOnImmediateTimerFired(state, channelId);
          flushSingleImmediate(channelId);
        }, plan.delayMs));
      }
    },

    /**
     * Cancel any in-flight timers while retaining dirty channel IDs in
     * `backgroundDirty` so an active foreground channel switch can paint Frame 0
     * first and then flush via `flushPending()` post-paint (or immediately on
     * `visibilitychange` / `pagehide`).
     */
    holdTimersForPostPaintFlush(): boolean {
      const held = persistQueueHoldTimers(state);
      cancelHandles(held.cancelChannelIds, held.cancelBatch);
      return held.hasDirty;
    },

    /** Flush every pending immediate timer and background batch synchronously into one transaction. */
    flushPending() {
      const store = options.getStore();
      const flushed = persistQueueFlushPending(state, Boolean(store));
      cancelHandles(flushed.cancelChannelIds, flushed.cancelBatch);
      flushBatchIds(store, flushed.flushChannelIds);
    },

    purge(channelId?: string) {
      const store = options.getStore();
      if (channelId === undefined) {
        const cancelled = persistQueuePurgeAll(state);
        cancelHandles(cancelled.cancelChannelIds, cancelled.cancelBatch);
        void store?.clear();
        return;
      }
      if (persistQueuePurgeChannel(state, channelId)) {
        const pending = immediateTokens.get(channelId);
        if (pending !== undefined) {
          clock.cancelScheduled(pending);
          immediateTokens.delete(channelId);
        }
      }
      void store?.delete(channelId);
    },

    cancelTimers() {
      const cancelled = persistQueueCancelTimers(state);
      cancelHandles(cancelled.cancelChannelIds, cancelled.cancelBatch);
    },
  };
}
