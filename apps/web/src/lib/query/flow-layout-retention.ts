import type { Query, QueryCache } from "@tanstack/react-query";

// An unchanged history can outlive its opening queries. Keep recently
// viewed data through a half-hour absence without extending freshness.
// A stale mount still refreshes, using the same versioned query keys.
export const flowLayoutRetention = {
  gcTime: 60 * 60_000,
  meta: { flowLayout: true },
} as const;

// Each edit scope and each immutable revision has a distinct key. Bound the
// idle working set per reader even during a stream of new revisions. Only
// the QueryCache owns data, fetches and expiration timers.
const MAX_IDLE_LAYOUT_QUERIES = 128;

export function boundIdleFlowLayout(cache: QueryCache) {
  // Like gcTime, membership survives changes in observer options. A Page
  // can also be mounted by a chip that doesn't ask for longer retention.
  const viewed = new WeakSet<Query>();
  const idle = new Set<Query>();
  return cache.subscribe((event) => {
    const { type, query } = event;
    // A background refresh of the last visited Flow can finish before
    // its next observer mounts. It counts against the same idle limit.
    if ((type === "observerAdded" && event.observer.options.meta?.flowLayout)
      || (type === "updated" && query.meta?.flowLayout)) viewed.add(query);
    if (type === "removed" || type === "observerAdded") {
      idle.delete(query);
      // Query.fetch schedules a GC timer in its finally block, even if
      // removal just aborted it. Release that timer on the detached query.
      if (type === "removed" && viewed.has(query) && query.promise) {
        const release = () => query.destroy();
        void query.promise.then(release, release);
      }
      return;
    }
    if (type !== "observerRemoved" && type !== "updated") return;
    if (!viewed.has(query) || query.getObserversCount()) return;
    if (cache.get(query.queryHash) !== query) return;
    // An explicit invalidation is stronger than time-based staleness.
    // No mounted reader needs the old data while the replacement loads.
    // Cancel a speculative read overtaken by a new push as well. Let
    // a read *started* on invalidated data finish normally.
    if (query.state.fetchStatus !== "idle" && !(type === "updated" && event.action.type === "invalidate")) return;
    if (query.state.isInvalidated || query.state.status === "error") {
      cache.remove(query);
      return;
    }
    if (query.state.status !== "success") return;
    idle.add(query);
    if (idle.size <= MAX_IDLE_LAYOUT_QUERIES) return;
    const oldest = idle.values().next().value;
    if (!oldest) return;
    idle.delete(oldest);
    if (!oldest.getObserversCount() && oldest.state.fetchStatus === "idle") cache.remove(oldest);
  });
}
