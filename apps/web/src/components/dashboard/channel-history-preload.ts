import { CHANNEL_LOAD_PLAN_SPEC } from "@xmatrix/protocol";
import { isCachedHistoryStaleForChannel, type ChannelCatalogVersion } from "./channel-history-warmup";

type Preload<T> = {
  key: string;
  controller: AbortController;
  createdAtWallMs: number;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
  promise: Promise<T | undefined>;
  settled?: { readonly value: T | undefined };
};

function cancel(entry?: Preload<unknown>): void {
  if (!entry) return;
  clearTimeout(entry.timer);
  entry.controller.abort();
}

const PRELOAD_TTL_MS = 7_500;
const MAX_REUSABLE_WARMUP_AGE_MS = 2_500;

/** One speculative read and the one already claimed by the active Channel.
 * Neither grants permission to render. */
export class ChannelHistoryPreload<T extends {
  historyHeadSequence?: number;
  contentRevision?: number;
  messages: readonly { sequence?: number }[];
}> {
  private pending?: Preload<T>;
  private opening?: Preload<T>;

  // The bounded sidebar lanes own these reads and their abort signals. Expose
  // only fresh in-flight work, never a second cache of resolved history or a
  // stalled low-priority warmup that would delay a foreground click.
  private readonly warming = new Map<string, { readonly promise: Promise<T>; readonly startedAt: number }>();
  private readonly openingHolds = new Map<string, { count: number; onEmpty: Set<() => void> }>();

  /**
   * Holds `openingBundle(key)` across the microtask gap between preload settlement
   * and `applyChannelHistory(...)` committing the window to `historyBook`, so
   * revision-keyed consumers (`useMessagePageEdits`) never render an older window
   * against newly-seeded higher-revision sidecars.
   */
  holdOpening(key: string): () => void {
    let hold = this.openingHolds.get(key);
    if (!hold) {
      hold = { count: 0, onEmpty: new Set() };
      this.openingHolds.set(key, hold);
    }
    hold.count += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const current = this.openingHolds.get(key);
      if (!current) return;
      current.count -= 1;
      if (current.count <= 0) {
        this.openingHolds.delete(key);
        for (const notify of current.onEmpty) notify();
      }
    };
  }

  async warm(key: string, read: () => Promise<T>, now = Date.now()): Promise<T | undefined> {
    if (this.has(key, now) || this.warming.has(key)) return undefined;
    const request = read();
    const entry = { promise: request, startedAt: now };
    this.warming.set(key, entry);
    try {
      const page = await request;
      return this.warming.get(key)?.promise === request ? page : undefined;
    } finally {
      if (this.warming.get(key)?.promise === request) this.warming.delete(key);
    }
  }

  private reusableWarmup(key: string, now = Date.now()): Promise<T> | undefined {
    const entry = this.warming.get(key);
    if (!entry || now - entry.startedAt > MAX_REUSABLE_WARMUP_AGE_MS) return undefined;
    return entry.promise;
  }

  isWarming(key: string, now = Date.now()): boolean {
    return this.reusableWarmup(key, now) !== undefined;
  }

  start(key: string, read: (signal: AbortSignal, warmup?: Promise<T>) => Promise<T>, now = Date.now()): boolean {
    if (this.pending?.key === key && this.pending.expiresAt > now) return false;
    if (this.opening?.key === key && this.opening.expiresAt > now) return false;
    cancel(this.pending);
    const controller = new AbortController();
    const entry: Preload<T> = {
      key, controller, createdAtWallMs: Date.now(), expiresAt: now + PRELOAD_TTL_MS,
      timer: setTimeout(() => {
        if (this.pending?.controller === controller) this.pending = undefined;
        if (this.opening?.controller === controller) this.opening = undefined;
        controller.abort();
      }, PRELOAD_TTL_MS),
      // A speculative failure must not become an unhandled rejection or poison
      // the normal authorized read's retry path.
      promise: Promise.resolve(undefined),
    };
    entry.promise = read(controller.signal, this.reusableWarmup(key, now)).then(
      (value) => {
        if (!controller.signal.aborted) entry.settled = { value };
        return value;
      },
      () => {
        entry.settled = { value: undefined };
        return undefined;
      },
    );
    this.pending = entry;
    return true;
  }

  has(key: string, now = Date.now()): boolean {
    return (
      (this.pending?.key === key && this.pending.expiresAt > now)
      || (this.opening?.key === key && this.opening.expiresAt > now)
    );
  }

  /** True while an unsettled preload for `key` is still within `client_bundle_grace`. */
  hasPendingBundle(key: string): boolean {
    const entry = this.opening?.key === key ? this.opening : this.pending;
    if (entry?.key !== key || entry.settled || entry.controller.signal.aborted) return false;
    const graceMs = CHANNEL_LOAD_PLAN_SPEC.stages.client_bundle_grace.baseUpperUs / 1000;
    return Date.now() - entry.createdAtWallMs < graceMs;
  }

  /** Observe only the request present at entry. A later hover cannot hold
   * a painted visit. Never expose its contents or consume the history claim.
   * A stalled bundle gets a bounded head start before independent reads race it. */
  openingBundle(key: string) {
    const entry = this.opening?.key === key ? this.opening : this.pending;
    if (entry?.key !== key || entry.settled || entry.controller.signal.aborted) return;
    const graceMs = CHANNEL_LOAD_PLAN_SPEC.stages.client_bundle_grace.baseUpperUs / 1000;
    const remainingMs = Math.max(0, graceMs - Math.max(0, Date.now() - entry.createdAtWallMs));
    if (remainingMs <= 0) return;
    const settled = new AbortController();
    void entry.promise.then(() => {
      const hold = this.openingHolds.get(key);
      if (hold && hold.count > 0) hold.onEmpty.add(() => settled.abort());
      else settled.abort();
    });
    const signal = AbortSignal.any([entry.controller.signal, settled.signal, AbortSignal.timeout(remainingMs)]);
    return {
      pending: () => !signal.aborted,
      subscribe(notify: () => void) {
        signal.addEventListener("abort", notify, { once: true });
        return () => signal.removeEventListener("abort", notify);
      },
    };
  }

  /** Frame-zero preview. Leave the authoritative claim to the entry read,
   * which checks freshness again against the catalog at consumption. */
  peekResolved(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): T | undefined {
    const entry = this.opening?.key === key ? this.opening : this.pending;
    if (entry?.key !== key || entry.expiresAt <= now || entry.controller.signal.aborted) return undefined;
    const page = entry.settled?.value;
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  async take(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): Promise<T | undefined> {
    const joinedOpening = this.opening?.key === key && this.opening.expiresAt > now ? this.opening : undefined;
    let entry: Preload<T> | undefined = joinedOpening;
    if (!entry) {
      const candidate = this.pending;
      if (!candidate || candidate.key !== key) return undefined;
      this.pending = undefined;
      if (candidate.expiresAt <= now) {
        cancel(candidate);
        return undefined;
      }
      // Moving across the sidebar may replace the next hover, never the
      // network read the active history query is already waiting on.
      cancel(this.opening);
      this.opening = candidate;
      entry = candidate;
    }
    const page = await entry.promise;
    if (entry.controller.signal.aborted) return undefined;
    if (this.opening === entry) {
      clearTimeout(entry.timer);
      this.opening = undefined;
    }
    // Read the bound after awaiting hover, since the directory can advance
    // while the page is in flight. The same verified predicate admits a
    // position tail with sequence evidence but no explicit head field.
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  clear(): void {
    this.warming.clear();
    for (const hold of this.openingHolds.values()) {
      for (const notify of hold.onEmpty) notify();
    }
    this.openingHolds.clear();
    cancel(this.pending);
    cancel(this.opening);
    this.opening = undefined;
    this.pending = undefined;
  }
}
