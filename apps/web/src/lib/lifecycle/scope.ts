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
  const controller = new AbortController();
  const disposers = new Set<Disposer>();
  const children = new Set<Scope>();
  let alive = true;
  metrics.scopes += 1;

  const defer = (fn: Disposer): Disposer => {
    if (!alive) { fn(); return NOOP; }
    let active = true;
    const drop = () => { active = false; disposers.delete(entry); metrics.resources -= 1; };
    const entry: Disposer = () => { if (active) { drop(); fn(); } };
    disposers.add(entry);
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
    get signal() { return controller.signal; },
    get alive() { return alive; },
    defer,
    child<C extends ScopeKind>(childKind: C, childLabel = `${label}/${childKind}`): Scope<C> {
      const next: Scope<C> = makeScope(childKind, childLabel, () => { children.delete(next); });
      if (!alive) { next.dispose(); return next; }
      children.add(next);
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
      if (!alive || controller.signal.aborted) return undefined;
      try {
        const result = await task(controller.signal);
        return alive && !controller.signal.aborted ? result : undefined;
      } catch (err) {
        if (!alive || controller.signal.aborted || (err instanceof Error && (err.name === "AbortError" || (err as { code?: unknown }).code === "ABORT_ERR"))) return undefined;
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
      metrics.scopes -= 1;
      onDetach?.();
      controller.abort();
      const errors: unknown[] = [];
      for (const child of [...children].reverse()) { try { child.dispose(); } catch (err) { errors.push(err); } }
      children.clear();
      for (const entry of [...disposers].reverse()) { try { entry(); } catch (err) { errors.push(err); } }
      if ((typeof process === "undefined" || process.env?.NODE_ENV !== "production") && (disposers.size > 0 || children.size > 0)) {
        errors.push(new Error(`Scope "${label}" (${kind}) leaked ${disposers.size} resource(s), ${children.size} child(ren).`));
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
