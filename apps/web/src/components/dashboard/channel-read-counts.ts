import { useSyncExternalStore, type SetStateAction } from "react";

type ReadCounts = Record<string, number>;
const emptyCounts: ReadCounts = {};
const emptySnapshot = () => emptyCounts;
const noSubscription = () => () => {};

/** The shell's device read mirror. The Hub still owns read state. Publish
 * only to the lists and conversations that actually show a receipt. */
export function createChannelReadCounts(initial: ReadCounts = {}) {
  let counts = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => counts,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    set(update: SetStateAction<ReadCounts>) {
      const next = typeof update === "function" ? update(counts) : update;
      if (next === counts) return;
      counts = next;
      for (const notify of listeners) notify();
    },
  };
}

export type ChannelReadCounts = ReturnType<typeof createChannelReadCounts>;

export function useChannelReadCounts(store: ChannelReadCounts, enabled = true) {
  const read = enabled ? store.getSnapshot : emptySnapshot;
  return useSyncExternalStore(enabled ? store.subscribe : noSubscription, read, read);
}
