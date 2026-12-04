/** Structured RAII lifetime Scope (`app` > `account` > `space` > `visit` > `task`), LIFO disposal & leak check. */

export type ScopeKind = "app" | "account" | "space" | "visit" | "task";
export type Disposer = () => void;

export interface ManagedObjectUrl {
  readonly url: string;
  moveTo(target: Scope): ManagedObjectUrl;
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
  listen<E extends Event = Event>(target: EventTarget, type: string, listener: (e: E) => void, options?: boolean | AddEventListenerOptions): Disposer;
  objectUrl(blob: Blob): ManagedObjectUrl;
  run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined>;
  liveResourceCount(): number;
  dispose(): void;
}

const NOOP: Disposer = () => {};
const metrics = { resources: 0, scopes: 0 };

function makeScope<K extends ScopeKind>(kind: K, label: string, onDetach?: () => void): Scope<K> {
  let controller: AbortController | null = null;
  let disposers: Set<Disposer> | null = null;
  let children: Set<Scope> | null = null;
  let alive = true;
  metrics.scopes += 1;

  const ensureController = (): AbortController => {
    if (!controller) {
      controller = new AbortController();
      if (!alive) controller.abort();
    }
    return controller;
  };

  const defer = (fn: Disposer): Disposer => {
    if (!alive) { fn(); return NOOP; }
    let active = true;
    const set = (disposers ??= new Set<Disposer>());
    const drop = () => { active = false; set.delete(entry); metrics.resources -= 1; };
    const entry: Disposer = () => { if (active) { drop(); fn(); } };
    set.add(entry);
    metrics.resources += 1;
    return () => { if (active) drop(); };
  };

  const manage = <H>(start: (done: () => void) => H, stop: (handle: H) => void): Disposer => {
    if (!alive) return NOOP;
    let settled = false;
    let detach: Disposer = NOOP;
    const handle = start(() => { settled = true; detach(); });
    detach = defer(() => { if (!settled) { settled = true; stop(handle); } });
    return () => { if (!settled) { settled = true; stop(handle); detach(); } };
  };

  const scope: Scope<K> = {
    kind, label,
    get signal() { return ensureController().signal; },
    get alive() { return alive; },
    defer,
    child<C extends ScopeKind>(childKind: C, childLabel = `${label}/${childKind}`): Scope<C> {
      const set = (children ??= new Set<Scope>());
      const next: Scope<C> = makeScope(childKind, childLabel, () => { set.delete(next); });
      if (!alive) { next.dispose(); return next; }
      set.add(next);
      return next;
    },
    timeout: (fn, ms) => manage((done) => setTimeout(() => { done(); if (alive) fn(); }, ms), clearTimeout),
    interval: (fn, ms) => manage(() => setInterval(() => { if (alive) fn(); }, ms), clearInterval),
    raf: (fn) => typeof globalThis.requestAnimationFrame === "function" && typeof globalThis.cancelAnimationFrame === "function"
      ? manage((done) => globalThis.requestAnimationFrame((t) => { done(); if (alive) fn(t); }), globalThis.cancelAnimationFrame)
      : scope.timeout(() => fn(Date.now()), 0),
    listen: (target, type, listener, options) => manage(
      () => { target.addEventListener(type, listener as EventListener, options); return listener as EventListener; },
      (fn) => target.removeEventListener(type, fn, options),
    ),
    objectUrl(blob) {
      const url = URL.createObjectURL(blob);
      let revoked = false;
      const doRevoke = () => { if (!revoked) { revoked = true; URL.revokeObjectURL(url); } };
      let detach = defer(doRevoke);
      const handle: ManagedObjectUrl = {
        url,
        moveTo(target) {
          if (!revoked) { detach(); detach = target.defer(doRevoke); }
          return handle;
        },
        revoke() { if (!revoked) { detach(); detach = NOOP; doRevoke(); } },
      };
      return handle;
    },
    async run(task) {
      if (!alive) return undefined;
      const ctrl = ensureController();
      if (ctrl.signal.aborted) return undefined;
      try {
        const result = await task(ctrl.signal);
        return alive && !ctrl.signal.aborted ? result : undefined;
      } catch (err) {
        if (!alive || ctrl.signal.aborted || (err instanceof Error && (err.name === "AbortError" || (err as { code?: unknown }).code === "ABORT_ERR"))) return undefined;
        throw err;
      }
    },
    liveResourceCount() {
      let count = disposers ? disposers.size : 0;
      if (children) {
        for (const child of children) count += child.liveResourceCount();
      }
      return count;
    },
    dispose() {
      if (!alive) return;
      alive = false;
      metrics.scopes -= 1;
      onDetach?.();
      controller?.abort();
      if (!children?.size && !disposers?.size) return;
      const errors: unknown[] = [];
      if (children?.size) {
        for (const child of [...children].reverse()) { try { child.dispose(); } catch (err) { errors.push(err); } }
        children.clear();
      }
      if (disposers?.size) {
        for (const entry of [...disposers].reverse()) { try { entry(); } catch (err) { errors.push(err); } }
      }
      const leakedDisposers = disposers ? disposers.size : 0;
      const leakedChildren = children ? children.size : 0;
      if ((typeof process === "undefined" || process.env?.NODE_ENV !== "production") && (leakedDisposers > 0 || leakedChildren > 0)) {
        errors.push(new Error(`Scope "${label}" (${kind}) leaked ${leakedDisposers} resource(s), ${leakedChildren} child(ren).`));
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, `Scope "${label}" (${kind}) disposal errors.`);
    },
  };
  return scope;
}

export const createScope = Object.assign(
  function createScope<K extends ScopeKind = "app">(kind: K, label: string = kind): Scope<K> { return makeScope(kind, label); },
  { activeResourceCount: () => metrics.resources, activeScopeCount: () => metrics.scopes },
);
