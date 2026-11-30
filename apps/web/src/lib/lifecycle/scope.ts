/**
 * Structured RAII lifetime Scope for frontend resources (`app` > `account` > `space` > `visit` > `task`).
 * Disposes children and registered cleanups idempotently in LIFO order and asserts zero leaks in dev/test.
 */

export type ScopeKind = "app" | "account" | "space" | "visit" | "task";
export type Disposer = () => void;

export interface ManagedObjectUrl {
  readonly url: string;
  moveTo(target: Scope<ScopeKind>): ManagedObjectUrl;
  revoke(): void;
}

export interface Scope<K extends ScopeKind = ScopeKind> {
  readonly kind: K;
  readonly label: string;
  readonly signal: AbortSignal;
  readonly alive: boolean;
  defer(dispose: Disposer): Disposer;
  child<C extends ScopeKind>(kind: C, label?: string): Scope<C>;
  timeout(fn: () => void, ms: number): Disposer;
  interval(fn: () => void, ms: number): Disposer;
  raf(fn: (time: number) => void): Disposer;
  listen<E extends Event = Event>(
    target: EventTarget,
    type: string,
    listener: (event: E) => void,
    options?: boolean | AddEventListenerOptions,
  ): Disposer;
  objectUrl(blob: Blob): ManagedObjectUrl;
  run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined>;
  liveResourceCount(): number;
  dispose(): void;
}

const NOOP: Disposer = () => {};
const scopeMetrics = { resources: 0, scopes: 0 };

const isStrictLeakCheck = () => typeof process === "undefined" || process.env?.NODE_ENV !== "production";
const isAbortError = (err: unknown) =>
  err instanceof Error && (err.name === "AbortError" || (err as { code?: unknown }).code === "ABORT_ERR");

interface InternalScope<K extends ScopeKind = ScopeKind> extends Scope<K> {
  readonly _attachDisposer: (fn: Disposer) => Disposer;
}

function createScopeInternal<K extends ScopeKind>(
  kind: K,
  label: string,
  detachFromParent?: () => void,
): InternalScope<K> {
  const controller = new AbortController();
  const disposers = new Set<Disposer>();
  const children = new Set<InternalScope<ScopeKind>>();
  let alive = true;
  scopeMetrics.scopes += 1;

  const trackDisposer = (fn: Disposer): Disposer => {
    if (!alive) { fn(); return NOOP; }
    let active = true;
    const drop = () => { active = false; disposers.delete(entry); scopeMetrics.resources -= 1; };
    const entry: Disposer = () => { if (!active) return; drop(); fn(); };
    disposers.add(entry);
    scopeMetrics.resources += 1;
    return () => { if (active) drop(); };
  };

  const manage = <H>(start: (done: () => void) => H, stop: (handle: H) => void): Disposer => {
    if (!alive) return NOOP;
    let settled = false;
    let detach: Disposer = NOOP;
    const handle = start(() => { settled = true; detach(); });
    detach = trackDisposer(() => { if (!settled) { settled = true; stop(handle); } });
    return () => { if (settled) return; settled = true; stop(handle); detach(); };
  };

  const scope: InternalScope<K> = {
    kind,
    label,
    get signal() { return controller.signal; },
    get alive() { return alive; },
    _attachDisposer: trackDisposer,
    defer: trackDisposer,

    child<C extends ScopeKind>(childKind: C, childLabel = `${label}/${childKind}`): Scope<C> {
      const ref: { current: InternalScope<C> | null } = { current: null };
      const next = createScopeInternal(childKind, childLabel, () => {
        if (ref.current) children.delete(ref.current);
      });
      ref.current = next;
      if (!alive) { next.dispose(); return next; }
      children.add(next);
      return next;
    },

    timeout: (fn, ms) => manage((done) => setTimeout(() => { done(); if (alive) fn(); }, ms), clearTimeout),

    interval: (fn, ms) => manage(() => setInterval(() => { if (alive) fn(); }, ms), clearInterval),

    raf(fn) {
      if (typeof globalThis.requestAnimationFrame === "function" && typeof globalThis.cancelAnimationFrame === "function") {
        return manage(
          (done) => globalThis.requestAnimationFrame((t) => { done(); if (alive) fn(t); }),
          (id) => globalThis.cancelAnimationFrame(id),
        );
      }
      return scope.timeout(() => fn(Date.now()), 0);
    },

    listen(target, type, listener, options) {
      const wrapped = listener as EventListener;
      return manage(
        () => { target.addEventListener(type, wrapped, options); return wrapped; },
        (fn) => target.removeEventListener(type, fn, options),
      );
    },

    objectUrl(blob) {
      const url = URL.createObjectURL(blob);
      let revoked = false;
      const doRevoke = () => { if (!revoked) { revoked = true; URL.revokeObjectURL(url); } };
      let detachCurrent = trackDisposer(doRevoke);
      const handle: ManagedObjectUrl = {
        url,
        moveTo(target) {
          if (revoked) return handle;
          detachCurrent();
          detachCurrent = (target as InternalScope<ScopeKind>)._attachDisposer(doRevoke);
          return handle;
        },
        revoke() {
          if (revoked) return;
          detachCurrent();
          detachCurrent = NOOP;
          doRevoke();
        },
      };
      return handle;
    },

    async run(task) {
      if (!alive || controller.signal.aborted) return undefined;
      try {
        const result = await task(controller.signal);
        return alive && !controller.signal.aborted ? result : undefined;
      } catch (err) {
        if (!alive || controller.signal.aborted || isAbortError(err)) return undefined;
        throw err;
      }
    },

    liveResourceCount() {
      let count = disposers.size;
      for (const child of children) count += child.liveResourceCount();
      return count;
    },

    dispose() {
      if (!alive) return;
      alive = false;
      scopeMetrics.scopes -= 1;
      detachFromParent?.();
      controller.abort();

      const errors: unknown[] = [];
      for (const child of [...children].reverse()) {
        try { child.dispose(); } catch (err) { errors.push(err); }
      }
      children.clear();
      for (const entry of [...disposers].reverse()) {
        try { entry(); } catch (err) { errors.push(err); }
      }
      if (isStrictLeakCheck() && (disposers.size > 0 || children.size > 0)) {
        errors.push(new Error(`Scope "${label}" (${kind}) leaked ${disposers.size} resource(s), ${children.size} child(ren).`));
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, `Scope "${label}" (${kind}) disposal errors.`);
    },
  };
  return scope;
}

export const createScope = Object.assign(
  function createScope<K extends ScopeKind = "app">(kind: K, label: string = kind): Scope<K> {
    return createScopeInternal(kind, label);
  },
  {
    activeResourceCount: () => scopeMetrics.resources,
    activeScopeCount: () => scopeMetrics.scopes,
  },
);
