import * as rlm from "#mbt/relay_and_lib_models";

export interface WarmParkedEntry<TSession, TMeta> {
  readonly session: TSession; meta: TMeta; readonly unsubEvict: () => void; timer: ReturnType<typeof setTimeout> | null;
}

export function warmSessionPoolBudget(): { readonly maxParked: number; readonly idleTtlMs: number } {
  const isMobile = typeof window !== "undefined" && typeof window.matchMedia === "function"
    && (window.matchMedia("(max-width: 767px)").matches || window.matchMedia("(pointer: coarse)").matches);
  const b = rlm.wpSessionPoolBudget(isMobile);
  return { maxParked: b.max_parked, idleTtlMs: b.idle_ttl_ms };
}

export interface WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions = undefined> {
  readonly maxParked: number;
  readonly idleTtlMs: number;
  readonly subscribeEvict: (session: TSession, onEvict: () => void) => () => void;
  readonly onDestroy: (session: TSession, meta: TMeta, reason: "replace" | "lru" | "ttl" | "evict" | "clear", options?: TDestroyOptions) => void;
}
interface WarmActiveEntry<TSession, TMeta> { readonly session: TSession; meta: TMeta; count: number }

export class WarmSessionLruPool<TSession, TMeta = undefined, TDestroyOptions = undefined> {
  private readonly maxParked: number;
  private readonly idleTtlMs: number;
  private readonly subscribeEvict: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>["subscribeEvict"];
  private readonly onDestroy: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>["onDestroy"];
  private readonly activeEntries = new Map<string, WarmActiveEntry<TSession, TMeta>>();
  private readonly parkedEntries = new Map<string, WarmParkedEntry<TSession, TMeta>>();

  constructor(config: WarmSessionLruPoolConfig<TSession, TMeta, TDestroyOptions>) {
    const n = rlm.wpNormalizePoolConfig(config.maxParked, config.idleTtlMs);
    this.maxParked = n.max_parked; this.idleTtlMs = n.idle_ttl_ms;
    this.subscribeEvict = config.subscribeEvict; this.onDestroy = config.onDestroy;
  }

  get parkedSize(): number { return this.parkedEntries.size; }
  get activeSize(): number { return this.activeEntries.size; }
  hasActive(key: string): boolean { return this.activeEntries.has(key); }
  *activeValues(): IterableIterator<TSession> { for (const entry of this.activeEntries.values()) yield entry.session; }
  parkedValues(): IterableIterator<WarmParkedEntry<TSession, TMeta>> { return this.parkedEntries.values(); }
  peekParked(key: string): WarmParkedEntry<TSession, TMeta> | undefined { return this.parkedEntries.get(key); }

  activate(key: string, session: TSession, meta: TMeta): void {
    const existing = this.activeEntries.get(key);
    if (existing && existing.session === session) { existing.meta = meta; existing.count += 1; return; }
    this.activeEntries.set(key, { session, meta, count: 1 });
  }

  deactivate(key: string, session: TSession): number {
    const existing = this.activeEntries.get(key);
    if (!existing || existing.session !== session) return 0;
    if (existing.count > 1) { existing.count -= 1; return existing.count; }
    this.activeEntries.delete(key);
    return 0;
  }

  clearActive(): void { this.activeEntries.clear(); }

  destroyActive(options?: TDestroyOptions): void {
    for (const [key, entry] of Array.from(this.activeEntries.entries())) {
      this.activeEntries.delete(key);
      this.onDestroy(entry.session, entry.meta, "clear", options);
    }
  }

  park(key: string, session: TSession, meta: TMeta): void {
    if (this.parkedEntries.has(key)) this.evict(key, "replace");
    const unsubEvict = this.subscribeEvict(session, () => {
      const current = this.parkedEntries.get(key);
      if (current && current.session === session) this.detach(key, current);
    });
    this.parkedEntries.set(key, { session, meta, unsubEvict, timer: this.armTimer(key, session) });
    for (const victim of rlm.wpPlanLruEvictions(Array.from(this.parkedEntries.keys()), key, this.maxParked)) this.evict(victim, "lru");
  }

  touch(key: string): WarmParkedEntry<TSession, TMeta> | undefined {
    const entry = this.parkedEntries.get(key);
    if (!entry) return undefined;
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = this.armTimer(key, entry.session);
    this.parkedEntries.delete(key); this.parkedEntries.set(key, entry);
    return entry;
  }

  takeParked(key: string): { readonly session: TSession; readonly meta: TMeta } | undefined {
    const entry = this.parkedEntries.get(key);
    if (!entry) return undefined;
    this.detach(key, entry);
    return { session: entry.session, meta: entry.meta };
  }

  acquireOrCreate(key: string, options: {
    readonly canReuse: (session: TSession, meta: TMeta) => boolean; readonly onReuse: (session: TSession, meta: TMeta) => void;
    readonly onDiscardStale: (session: TSession, meta: TMeta) => void; readonly createFresh: () => TSession; readonly meta: TMeta;
  }): { readonly session: TSession; readonly reused: boolean } {
    const active = this.activeEntries.get(key);
    const activeReusable = active ? options.canReuse(active.session, active.meta) : false;
    if (active && !activeReusable) { this.activeEntries.delete(key); options.onDiscardStale(active.session, active.meta); }
    const taken = activeReusable ? undefined : this.takeParked(key);
    const parkedReusable = taken ? options.canReuse(taken.session, taken.meta) : false;
    const action = rlm.wpPlanAcquireAction(Boolean(active), activeReusable, Boolean(taken), parkedReusable);
    if (action === "reuse_active" && active) { options.onReuse(active.session, active.meta); active.meta = options.meta; active.count += 1; return { session: active.session, reused: true }; }
    if ((action === "reuse_parked" || action === "discard_active_reuse_parked") && taken) { options.onReuse(taken.session, taken.meta); this.activate(key, taken.session, options.meta); return { session: taken.session, reused: true }; }
    if (taken && !parkedReusable) options.onDiscardStale(taken.session, taken.meta);
    const session = options.createFresh();
    this.activate(key, session, options.meta);
    return { session, reused: false };
  }

  prewarmIfIdle(key: string, options: {
    readonly canReuse: (session: TSession, meta: TMeta) => boolean; readonly onTouch?: (session: TSession, meta: TMeta) => void;
    readonly onEvictStale: () => void; readonly createParked: () => { readonly session: TSession; readonly meta: TMeta };
  }): void {
    const existing = this.hasActive(key) ? undefined : this.peekParked(key);
    const action = rlm.wpPlanPrewarmAction(this.hasActive(key), Boolean(existing), existing ? options.canReuse(existing.session, existing.meta) : false);
    if (action === "noop") return;
    if (action === "touch" && existing) { options.onTouch?.(existing.session, existing.meta); this.touch(key); return; }
    if (action === "evict_and_park") options.onEvictStale();
    const next = options.createParked();
    this.park(key, next.session, next.meta);
  }

  evict(key: string, reason: "replace" | "lru" | "ttl" | "evict" | "clear" = "evict", options?: TDestroyOptions): boolean {
    const entry = this.parkedEntries.get(key);
    if (!entry) return false;
    this.detach(key, entry);
    this.onDestroy(entry.session, entry.meta, reason, options);
    return true;
  }

  clearParked(options?: TDestroyOptions): void {
    for (const [key, entry] of Array.from(this.parkedEntries.entries())) { this.detach(key, entry); this.onDestroy(entry.session, entry.meta, "clear", options); }
  }

  private armTimer(key: string, session: TSession): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => { const cur = this.parkedEntries.get(key); if (cur && cur.session === session) this.evict(key, "ttl"); }, this.idleTtlMs);
    (timer as unknown as { unref?: () => void }).unref?.();
    return timer;
  }

  private detach(key: string, entry: WarmParkedEntry<TSession, TMeta>): void {
    this.parkedEntries.delete(key);
    if (entry.timer !== null) { clearTimeout(entry.timer); entry.timer = null; }
    entry.unsubEvict();
  }
}

export class LazyFactorySlot<T> {
  private current: T | undefined;
  private readonly loader: () => Promise<T>;
  constructor(initial: T | undefined, loader: () => Promise<T>) { this.current = initial; this.loader = loader; }
  peek(): T | undefined { return this.current; }
  resolve(provided: T | undefined, errorMessage: string): T {
    if (provided && !this.current) this.current = provided;
    const factory = provided ?? this.current;
    if (!factory) throw new Error(errorMessage);
    return factory;
  }
  withFactory(onReady: (factory: T) => void, isStillValid: () => boolean): void {
    if (this.current) { onReady(this.current); return; }
    void this.loader().then((loaded) => { if (!this.current) this.current = loaded; if (isStillValid()) onReady(this.current); }).catch(() => undefined);
  }
}
