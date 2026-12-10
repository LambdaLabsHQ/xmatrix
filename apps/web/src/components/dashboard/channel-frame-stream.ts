import {
  filterRecords,
  filterStream,
  mapStream,
  pipeStream,
  upsertByKey,
  type StreamEmit,
} from "@xmatrix/protocol";
import { resolveIosThermalPolicy } from "./mobile-dock-policy";

export interface ChannelFrameStreamConfig<TRecord> {
  /** Validates and extracts a typed record for the focused `channelId`, or returns `undefined`. */
  readonly parse: (frame: unknown, channelId: string) => TRecord | undefined;
  /** Globally unique key within the channel (at most one record per key). */
  readonly keyOf: (record: TRecord) => string;
  /** Returns `false` to delete the keyed record (e.g. `active: false` or `idle` without anchor). */
  readonly shouldKeep: (record: TRecord) => boolean;
  /** Optional liveness predicate evaluated on commit / prune (e.g. Human TTL expiry). */
  readonly isAlive?: (record: TRecord, now: number) => boolean;
  /** Optional next-expiry epoch timestamp for automatic TTL pruning. */
  readonly nextExpiry?: (records: readonly TRecord[]) => number | undefined;
  readonly now?: () => number;
}

export interface ChannelFrameStream<TRecord> {
  readonly receive: (frame: unknown) => void;
  readonly focus: (channelId: string | null) => void;
  readonly clear: () => void;
  readonly prune: () => void;
  readonly transform: (fn: (records: readonly TRecord[]) => readonly TRecord[]) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly records: () => readonly TRecord[];
  readonly focusedChannelId: () => string | null;
}

const EMPTY_RECORDS: readonly never[] = Object.freeze([]);

/**
 * Channel-scoped functional frame stream built directly on `@xmatrix/protocol`'s `pipeStream`.
 *
 * Replaces imperative per-feature Map/timer store classes with one pure, reusable pipeline:
 *   frame -> filter(forFocusedChannel) -> map(parse) -> upsertByKey -> pruneExpired -> emit
 */
export function createChannelFrameStream<TRecord>(
  config: ChannelFrameStreamConfig<TRecord>,
): ChannelFrameStream<TRecord> {
  const now = config.now ?? Date.now;
  const listeners = new Set<() => void>();
  let channelId: string | null = null;
  let current: readonly TRecord[] = EMPTY_RECORDS;
  let pruneTimer: ReturnType<typeof setTimeout> | null = null;
  let notifyTimer: ReturnType<typeof setTimeout> | null = null;
  let lastNotifiedAt = -Infinity;

  function clearPruneTimer(): void {
    if (pruneTimer !== null) {
      clearTimeout(pruneTimer);
      pruneTimer = null;
    }
  }

  function clearNotifyTimer(): void {
    if (notifyTimer !== null) {
      clearTimeout(notifyTimer);
      notifyTimer = null;
    }
  }

  function flushNotify(): void {
    clearNotifyTimer();
    lastNotifiedAt = now();
    for (const notify of listeners) notify();
  }

  function scheduleNotify(immediate: boolean): void {
    if (listeners.size === 0) return;
    if (immediate || typeof window === "undefined") {
      flushNotify();
      return;
    }
    const coalesceMs = resolveIosThermalPolicy({
      wsPushLive: true,
      paneActive: !document.hidden,
      requestedClockMs: 5_000,
    }).streamCoalesceMs;
    const elapsed = now() - lastNotifiedAt;
    if (elapsed >= coalesceMs) {
      flushNotify();
      return;
    }
    if (notifyTimer === null) {
      notifyTimer = setTimeout(() => {
        notifyTimer = null;
        flushNotify();
      }, Math.max(1, coalesceMs - elapsed));
    }
  }

  function schedulePrune(): void {
    clearPruneTimer();
    if (!config.nextExpiry || current.length === 0) return;
    const soonest = config.nextExpiry(current);
    if (soonest === undefined || !Number.isFinite(soonest)) return;
    const delay = Math.max(50, soonest - now() + 25);
    pruneTimer = setTimeout(() => {
      pruneTimer = null;
      commit(current, true);
    }, delay);
  }

  function commit(next: readonly TRecord[], immediate = false): void {
    const pruned = config.isAlive
      ? filterRecords(next, (record) => config.isAlive!(record, now()))
      : next;
    if (pruned === current) {
      schedulePrune();
      return;
    }
    current = pruned.length === 0 ? EMPTY_RECORDS : pruned;
    schedulePrune();
    scheduleNotify(immediate);
  }

  const buildPipe = (targetChannelId: string): StreamEmit<unknown> =>
    pipeStream(
      mapStream((frame: unknown) => config.parse(frame, targetChannelId)),
      filterStream((record): record is TRecord => record !== undefined),
    )((record) => {
      commit(upsertByKey(current, config.keyOf, record, config.shouldKeep(record)));
    });

  let pushFrame: StreamEmit<unknown> | null = null;

  return {
    receive(frame: unknown): void {
      pushFrame?.(frame);
    },
    focus(nextChannelId: string | null): void {
      if (nextChannelId === channelId) return;
      channelId = nextChannelId;
      pushFrame = nextChannelId ? buildPipe(nextChannelId) : null;
      clearNotifyTimer();
      commit(EMPTY_RECORDS, true);
    },
    clear(): void {
      channelId = null;
      pushFrame = null;
      clearNotifyTimer();
      commit(EMPTY_RECORDS, true);
    },
    prune(): void {
      commit(current, true);
    },
    transform(fn: (records: readonly TRecord[]) => readonly TRecord[]): void {
      commit(fn(current), true);
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    records: () => current,
    focusedChannelId: () => channelId,
  };
}
