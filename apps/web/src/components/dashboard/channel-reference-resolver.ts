/**
 * Batched, idempotent resolver for `channel:<id>` references that are not in
 * the reader's currently paged channel catalog.
 *
 * Delegates every lookup to the Space's catalog resolver (which enforces Hub
 * authorization and merges readable Channels into the single `channels` store).
 * Channels omitted by the Hub are recorded as settled so inaccessible or
 * deleted references settle as `unavailable` without re-requesting.
 */

export type ChannelReferenceResolutionState = "resolving" | "unavailable";

export const CHANNEL_REFERENCE_RESOLVE_BATCH_LIMIT = 100;

export interface ChannelReferenceResolver {
  /** Queue a missing Channel id for batched resolution in `spaceId`. */
  request(spaceId: string | null | undefined, channelId: string): void;
  /** Whether a Channel absent from the loaded catalog is still resolving or confirmed unavailable. */
  stateOf(spaceId: string | null | undefined, channelId: string): ChannelReferenceResolutionState;
  /** Allow previously failed lookups (e.g. from a transient network error) to retry. */
  resetFailed(): void;
  /** Stop scheduling further flushes (e.g. on unmount). */
  dispose(): void;
}

export interface CreateChannelReferenceResolverInput {
  /**
   * Perform the batched catalog resolve for `spaceId`. Return `false` if the
   * Space catalog was not ready (e.g. inert during cold boot) so the ids stay
   * eligible to resolve once the catalog activates instead of settling empty.
   */
  resolveBatch: (spaceId: string, channelIds: string[]) => Promise<boolean | void>;
  onSettled: () => void;
  scheduleFlush?: (flush: () => void) => void;
  batchLimit?: number;
}

function compositeKey(spaceId: string, channelId: string): string {
  return `${spaceId}\0${channelId}`;
}

export function createChannelReferenceResolver(
  input: CreateChannelReferenceResolverInput,
): ChannelReferenceResolver {
  const schedule = input.scheduleFlush ?? ((flush: () => void) => queueMicrotask(flush));
  const batchLimit = Math.max(1, input.batchLimit ?? CHANNEL_REFERENCE_RESOLVE_BATCH_LIMIT);
  const queued = new Map<string, Set<string>>();
  const inFlight = new Set<string>();
  const settled = new Set<string>();
  const failed = new Set<string>();
  let flushScheduled = false;
  let disposed = false;

  const flush = () => {
    flushScheduled = false;
    if (disposed || queued.size === 0) {
      queued.clear();
      return;
    }
    const entries = [...queued.entries()].map(([spaceId, ids]) => [spaceId, [...ids]] as const);
    queued.clear();

    for (const [spaceId, ids] of entries) {
      for (let offset = 0; offset < ids.length; offset += batchLimit) {
        const chunk = ids.slice(offset, offset + batchLimit);
        const keys = chunk.map((channelId) => compositeKey(spaceId, channelId));
        for (const key of keys) inFlight.add(key);
        void input.resolveBatch(spaceId, chunk).then(
          (completed) => {
            for (const key of keys) {
              inFlight.delete(key);
              if (completed !== false) settled.add(key);
            }
            if (!disposed && completed !== false) input.onSettled();
          },
          () => {
            for (const key of keys) {
              inFlight.delete(key);
              failed.add(key);
            }
            if (!disposed) input.onSettled();
          },
        );
      }
    }
  };

  return {
    request(spaceId, channelId) {
      if (disposed) return;
      const trimmedSpace = spaceId?.trim();
      const trimmedChannel = channelId.trim();
      if (!trimmedSpace || !trimmedChannel) return;
      const key = compositeKey(trimmedSpace, trimmedChannel);
      if (settled.has(key) || failed.has(key) || inFlight.has(key)) return;
      let bucket = queued.get(trimmedSpace);
      if (!bucket) {
        bucket = new Set<string>();
        queued.set(trimmedSpace, bucket);
      }
      if (bucket.has(trimmedChannel)) return;
      bucket.add(trimmedChannel);
      if (!flushScheduled) {
        flushScheduled = true;
        schedule(flush);
      }
    },

    stateOf(spaceId, channelId) {
      const trimmedSpace = spaceId?.trim();
      const trimmedChannel = channelId.trim();
      if (!trimmedSpace || !trimmedChannel) return "unavailable";
      const key = compositeKey(trimmedSpace, trimmedChannel);
      return settled.has(key) || failed.has(key) ? "unavailable" : "resolving";
    },

    resetFailed() {
      if (disposed || failed.size === 0) return;
      failed.clear();
      input.onSettled();
    },

    dispose() {
      disposed = true;
      queued.clear();
    },
  };
}
