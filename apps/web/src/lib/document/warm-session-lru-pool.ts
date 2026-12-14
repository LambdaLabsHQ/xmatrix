export interface WarmParkedEntry<TSession, TMeta> {
  readonly session: TSession;
  meta: TMeta;
  readonly unsubEvict: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

const DESKTOP_MAX_PARKED = 6;
const DESKTOP_IDLE_TTL_MS = 120_000;
const MOBILE_MAX_PARKED = 2;
const MOBILE_IDLE_TTL_MS = 30_000;

/**
 * Returns the parked-WebSocket LRU budget for the current viewport/pointer tier:
 * phones keep at most 2 parked CRDT sockets for 30s to avoid radio/heartbeat
 * drain while desktop keeps 6 for 120s.
 */
export function warmSessionPoolBudget(): { readonly maxParked: number; readonly idleTtlMs: number } {
  if (
    typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && (window.matchMedia("(max-width: 767px)").matches || window.matchMedia("(pointer: coarse)").matches)
  ) {
    return { maxParked: MOBILE_MAX_PARKED, idleTtlMs: MOBILE_IDLE_TTL_MS };
  }
  return { maxParked: DESKTOP_MAX_PARKED, idleTtlMs: DESKTOP_IDLE_TTL_MS };
}

export interface WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions = undefined> {
  readonly maxParked: number;
  readonly idleTtlMs: number;
  readonly subscribeEvict: (session: TSession, onEvict: () => void) => () => void;
  readonly onDestroy: (
    session: TSession,
    meta: TMeta,
    reason: "replace" | "lru" | "ttl" | "evict" | "clear",
    options?: TDestroyOptions,
  ) => void;
}

/**
 * Shared bounded LRU + idle-TTL keep-alive pool for active + parked hibernatable
 * WebSocket sessions. Reused directly by both `ChannelBlockYjsPool` (Flow blocks)
 * and `DocumentSessionPool` (Memory documents) with zero duplicated lifecycle logic.
 */
interface WarmActiveEntry<TSession, TMeta> {
  readonly session: TSession;
  meta: TMeta;
  count: number;
}

export class WarmSessionLruPool<TSession, TMeta = undefined, TDestroyOptions = undefined> {
  private readonly maxParked: number;
  private readonly idleTtlMs: number;
  private readonly subscribeEvict: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>["subscribeEvict"];
  private readonly onDestroy: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>["onDestroy"];
  private readonly activeEntries = new Map<string, WarmActiveEntry<TSession, TMeta>>();
  private readonly parkedEntries = new Map<string, WarmParkedEntry<TSession, TMeta>>();

  constructor(config: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>) {
    this.maxParked = Math.max(1, config.maxParked);
    this.idleTtlMs = Math.max(1_000, config.idleTtlMs);
    this.subscribeEvict = config.subscribeEvict;
    this.onDestroy = config.onDestroy;
  }

  get parkedSize(): number {
    return this.parkedEntries.size;
  }

  get activeSize(): number {
    return this.activeEntries.size;
  }

  hasActive(key: string): boolean {
    return this.activeEntries.has(key);
  }

  *activeValues(): IterableIterator<TSession> {
    for (const entry of this.activeEntries.values()) {
      yield entry.session;
    }
  }

  parkedValues(): IterableIterator<WarmParkedEntry<TSession, TMeta>> {
    return this.parkedEntries.values();
  }

  peekParked(key: string): WarmParkedEntry<TSession, TMeta> | undefined {
    return this.parkedEntries.get(key);
  }

  activate(key: string, session: TSession, meta: TMeta): void {
    const existing = this.activeEntries.get(key);
    if (existing && existing.session === session) {
      existing.meta = meta;
      existing.count += 1;
      return;
    }
    this.activeEntries.set(key, { session, meta, count: 1 });
  }

  deactivate(key: string, session: TSession): number {
    const existing = this.activeEntries.get(key);
    if (!existing || existing.session !== session) return 0;
    if (existing.count > 1) {
      existing.count -= 1;
      return existing.count;
    }
    this.activeEntries.delete(key);
    return 0;
  }

  clearActive(): void {
    this.activeEntries.clear();
  }

  destroyActive(options?: TDestroyOptions): void {
    for (const [key, entry] of Array.from(this.activeEntries.entries())) {
      this.activeEntries.delete(key);
      this.onDestroy(entry.session, entry.meta, "clear", options);
    }
  }

  park(key: string, session: TSession, meta: TMeta): void {
    if (this.parkedEntries.has(key)) {
      this.evict(key, "replace");
    }
    const unsubEvict = this.subscribeEvict(session, () => {
      const current = this.parkedEntries.get(key);
      if (current && current.session === session) {
        this.detach(key, current);
      }
    });
    const entry: WarmParkedEntry<TSession, TMeta> = {
      session,
      meta,
      unsubEvict,
      timer: this.armTimer(key, session),
    };
    this.parkedEntries.set(key, entry);
    while (this.parkedEntries.size > this.maxParked) {
      const oldestKey = this.parkedEntries.keys().next().value;
      if (oldestKey === undefined || oldestKey === key) break;
      this.evict(oldestKey, "lru");
    }
  }

  touch(key: string): WarmParkedEntry<TSession, TMeta> | undefined {
    const entry = this.parkedEntries.get(key);
    if (!entry) return undefined;
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = this.armTimer(key, entry.session);
    this.parkedEntries.delete(key);
    this.parkedEntries.set(key, entry);
    return entry;
  }

  takeParked(key: string): { readonly session: TSession; readonly meta: TMeta } | undefined {
    const entry = this.parkedEntries.get(key);
    if (!entry) return undefined;
    this.detach(key, entry);
    return { session: entry.session, meta: entry.meta };
  }

  /**
   * Acquires a warm parked session when `canReuse` passes, otherwise creates and
   * activates a fresh session through `createFresh`.
   */
  acquireOrCreate(
    key: string,
    options: {
      readonly canReuse: (session: TSession, meta: TMeta) => boolean;
      readonly onReuse: (session: TSession, meta: TMeta) => void;
      readonly onDiscardStale: (session: TSession, meta: TMeta) => void;
      readonly createFresh: () => TSession;
      readonly meta: TMeta;
    },
  ): { readonly session: TSession; readonly reused: boolean } {
    const active = this.activeEntries.get(key);
    if (active) {
      if (options.canReuse(active.session, active.meta)) {
        options.onReuse(active.session, active.meta);
        active.meta = options.meta;
        active.count += 1;
        return { session: active.session, reused: true };
      }
      this.activeEntries.delete(key);
      options.onDiscardStale(active.session, active.meta);
    }
    const taken = this.takeParked(key);
    if (taken) {
      if (options.canReuse(taken.session, taken.meta)) {
        options.onReuse(taken.session, taken.meta);
        this.activate(key, taken.session, options.meta);
        return { session: taken.session, reused: true };
      }
      options.onDiscardStale(taken.session, taken.meta);
    }
    const session = options.createFresh();
    this.activate(key, session, options.meta);
    return { session, reused: false };
  }

  /**
   * Speculatively parks a fresh session if `key` is neither active nor already
   * parked with a reusable session.
   */
  prewarmIfIdle(
    key: string,
    options: {
      readonly canReuse: (session: TSession, meta: TMeta) => boolean;
      readonly onTouch?: (session: TSession, meta: TMeta) => void;
      readonly onEvictStale: () => void;
      readonly createParked: () => { readonly session: TSession; readonly meta: TMeta };
    },
  ): void {
    if (this.hasActive(key)) return;
    const existing = this.peekParked(key);
    if (existing) {
      if (options.canReuse(existing.session, existing.meta)) {
        options.onTouch?.(existing.session, existing.meta);
        this.touch(key);
        return;
      }
      options.onEvictStale();
    }
    const next = options.createParked();
    this.park(key, next.session, next.meta);
  }

  evict(
    key: string,
    reason: "replace" | "lru" | "ttl" | "evict" | "clear" = "evict",
    options?: TDestroyOptions,
  ): boolean {
    const entry = this.parkedEntries.get(key);
    if (!entry) return false;
    this.detach(key, entry);
    this.onDestroy(entry.session, entry.meta, reason, options);
    return true;
  }

  clearParked(options?: TDestroyOptions): void {
    for (const [key, entry] of Array.from(this.parkedEntries.entries())) {
      this.detach(key, entry);
      this.onDestroy(entry.session, entry.meta, "clear", options);
    }
  }

  private armTimer(key: string, session: TSession): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      const current = this.parkedEntries.get(key);
      if (current && current.session === session) {
        this.evict(key, "ttl");
      }
    }, this.idleTtlMs);
    (timer as unknown as { unref?: () => void }).unref?.();
    return timer;
  }

  private detach(key: string, entry: WarmParkedEntry<TSession, TMeta>): void {
    this.parkedEntries.delete(key);
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    entry.unsubEvict();
  }
}

/**
 * Holds a session/parser factory injected by a lazy chunk (zero static import
 * in the initial app bundle) and resolves it dynamically on speculative prewarm.
 */
export class LazyFactorySlot<T> {
  private current: T | undefined;
  private readonly loader: () => Promise<T>;

  constructor(initial: T | undefined, loader: () => Promise<T>) {
    this.current = initial;
    this.loader = loader;
  }

  peek(): T | undefined {
    return this.current;
  }

  resolve(provided: T | undefined, errorMessage: string): T {
    if (provided && !this.current) this.current = provided;
    const factory = provided ?? this.current;
    if (!factory) throw new Error(errorMessage);
    return factory;
  }

  withFactory(onReady: (factory: T) => void, isStillValid: () => boolean): void {
    if (this.current) {
      onReady(this.current);
      return;
    }
    void this.loader().then((loaded) => {
      if (!this.current) this.current = loaded;
      if (isStillValid()) onReady(this.current);
    }).catch(() => undefined);
  }
}
