import { CHANNEL_LOAD_PLAN_SPEC } from "@xmatrix/protocol";
import { isCachedHistoryStaleForChannel, type ChannelCatalogVersion } from "./channel-history-warmup";

type Preload<T> = {
  key: string;
  controller: AbortController;
  createdAtWallMs: number;
  readonly warmupClaimBy?: number;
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
  private readonly warming = new Map<string, { readonly promise: Promise<T>; readonly claimBy: number }>();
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
    const entry = { promise: request, claimBy: now + MAX_REUSABLE_WARMUP_AGE_MS };
    this.warming.set(key, entry);
    try {
      const page = await request;
      return this.warming.get(key)?.promise === request ? page : undefined;
    } finally {
      if (this.warming.get(key)?.promise === request) this.warming.delete(key);
    }
  }

  private reusableWarmup(key: string, now: number) {
    const entry = this.warming.get(key);
    return entry && now <= entry.claimBy ? entry : undefined;
  }

  // A hover can join a sidebar request without claiming it for the active
  // Channel. Until take(), every reader sees the original lane's deadline.
  // Settled pages and active claims keep the ordinary preload lifetime.
  private available(key: string, now: number): Preload<T> | undefined {
    const entry = this.opening?.key === key && this.opening.expiresAt > now ? this.opening : this.pending;
    if (entry?.key !== key || entry.expiresAt <= now || entry.controller.signal.aborted) return;
    if (entry === this.pending && !entry.settled && entry.warmupClaimBy !== undefined && now > entry.warmupClaimBy) return;
    return entry;
  }

  isWarming(key: string, now = Date.now()): boolean {
    return this.reusableWarmup(key, now) !== undefined;
  }

  private attachSettlement(entry: Preload<T>, promise: Promise<T>): Promise<T | undefined> {
    return promise.then(
      (value) => {
        if (!entry.controller.signal.aborted) entry.settled = { value };
        return value;
      },
      () => {
        entry.settled = { value: undefined };
        return undefined;
      },
    );
  }

  start(key: string, read: (signal: AbortSignal, warmup?: Promise<T>) => Promise<T>, now = Date.now()): boolean {
    if (this.has(key, now)) return false;
    const warmup = this.reusableWarmup(key, now);
    cancel(this.pending);
    const controller = new AbortController();
    const entry: Preload<T> = {
      key, controller, createdAtWallMs: now, expiresAt: now + PRELOAD_TTL_MS,
      warmupClaimBy: warmup?.claimBy,
      timer: setTimeout(() => {
        if (this.pending?.controller === controller) this.pending = undefined;
        if (this.opening?.controller === controller) this.opening = undefined;
        controller.abort();
      }, PRELOAD_TTL_MS),
      // A speculative failure must not become an unhandled rejection or poison
      // the normal authorized read's retry path.
      promise: Promise.resolve(undefined),
    };
    entry.promise = this.attachSettlement(entry, read(controller.signal, warmup?.promise));
    this.pending = entry;
    return true;
  }

  has(key: string, now = Date.now()): boolean {
    return Boolean(this.available(key, now));
  }

  /**
   * Registers a foreground `/open` read started directly by `fetchChannelHistoryQuery`
   * (for example after a stale/expired preload was rejected by `take()`) so
   * `openingBundle(key)` keeps suppressing standalone Memory waterfalls until
   * this foreground bundle settles or `client_bundle_grace` expires.
   */
  trackOpening(key: string, promise: Promise<T>, signal?: AbortSignal, now = Date.now()): boolean {
    if (this.hasPendingBundle(key) || signal?.aborted) return false;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const entry: Preload<T> = {
      key,
      controller,
      createdAtWallMs: now,
      expiresAt: now + PRELOAD_TTL_MS,
      timer: setTimeout(() => {
        if (this.opening?.controller === controller) this.opening = undefined;
        controller.abort();
      }, PRELOAD_TTL_MS),
      promise: Promise.resolve(undefined),
    };
    entry.promise = this.attachSettlement(entry, promise).finally(() => {
      signal?.removeEventListener("abort", onAbort);
      clearTimeout(entry.timer);
      if (this.opening === entry) this.opening = undefined;
    });
    cancel(this.opening);
    this.opening = entry;
    return true;
  }

  private pendingBundle(key: string) {
    const now = Date.now();
    const entry = this.available(key, now);
    if (!entry || entry.settled) return;
    const graceMs = CHANNEL_LOAD_PLAN_SPEC.stages.client_bundle_grace.baseUpperUs / 1000;
    const remainingMs = graceMs - Math.max(0, now - entry.createdAtWallMs);
    if (remainingMs > 0) return { entry, remainingMs };
  }

  hasPendingBundle(key: string): boolean {
    return Boolean(this.pendingBundle(key));
  }

  /** Observe only the request present at entry. A later hover cannot hold
   * a painted visit. Never expose its contents or consume the history claim.
   * A stalled bundle gets a bounded head start before independent reads race it. */
  openingBundle(key: string) {
    const bundle = this.pendingBundle(key);
    if (!bundle) return;
    const { entry, remainingMs } = bundle;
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
    const page = this.available(key, now)?.settled?.value;
    return page && !isCachedHistoryStaleForChannel(page, catalog()) ? page : undefined;
  }

  async take(key: string, catalog: () => ChannelCatalogVersion | undefined, now = Date.now()): Promise<T | undefined> {
    const entry = this.available(key, now);
    if (!entry) {
      if (this.pending?.key === key) {
        cancel(this.pending);
        this.pending = undefined;
      }
      return;
    }
    if (entry === this.pending) {
      this.pending = undefined;
      // Moving across the sidebar may replace the next hover, never the
      // network read the active history query is already waiting on.
      cancel(this.opening);
      this.opening = entry;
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
