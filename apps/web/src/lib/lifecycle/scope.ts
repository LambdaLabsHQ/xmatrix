/**
 * Structured RAII lifetime Scope for frontend side effects and resources.
 *
 * Every timer, listener, object URL, child scope, or abortable async task is
 * attached to an explicit lifetime (`app` > `account` > `space` > `visit` > `task`).
 * Disposing a scope tears down all children and registered disposers in strict
 * LIFO order, idempotently, and asserts zero leaked resources in dev/test builds.
 */

export type ScopeKind = "app" | "account" | "space" | "visit" | "task";

export type Disposer = () => void;

export interface ManagedObjectUrl {
  readonly url: string;
  /** Transfers revocation ownership to `target`; revokes immediately if `target` is disposed. */
  moveTo(target: Scope<ScopeKind>): ManagedObjectUrl;
  /** Revokes early and detaches from its owning Scope. Idempotent. */
  revoke(): void;
}

export interface Scope<K extends ScopeKind = ScopeKind> {
  readonly kind: K;
  readonly label: string;
  readonly signal: AbortSignal;
  readonly alive: boolean;
  /** Registers a cleanup callback (LIFO on dispose). Runs immediately if already disposed. */
  defer(dispose: Disposer): Disposer;
  /** Creates a child scope automatically disposed when this scope disposes. */
  child<C extends ScopeKind>(kind: C, label?: string): Scope<C>;
  /** Schedules a timeout bound to this scope; deregisters automatically once it fires. */
  timeout(fn: () => void, ms: number): Disposer;
  /** Schedules an interval bound to this scope. */
  interval(fn: () => void, ms: number): Disposer;
  /** Schedules an animation frame bound to this scope; deregisters automatically once it fires. */
  raf(fn: (time: number) => void): Disposer;
  /** Attaches a DOM/EventTarget listener bound to this scope. */
  listen<E extends Event = Event>(
    target: EventTarget,
    type: string,
    listener: (event: E) => void,
    options?: boolean | AddEventListenerOptions,
  ): Disposer;
  /** Creates a `URL.createObjectURL` owned by this scope, transferable via `.moveTo(...)`. */
  objectUrl(blob: Blob): ManagedObjectUrl;
  /** Runs an abortable async task; returns `undefined` if disposed/aborted before settlement. */
  run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined>;
  /** Live resources owned by this scope and its live descendants (non-zero triggers dev/test assert on dispose). */
  liveResourceCount(): number;
  /** Idempotently disposes children and disposers in LIFO order and aborts `signal`. */
  dispose(): void;
}

const NOOP: Disposer = () => {};

function isStrictLeakCheckingEnabled(): boolean {
  return typeof process === "undefined" || process.env?.NODE_ENV !== "production";
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || (error as { code?: unknown }).code === "ABORT_ERR")
  );
}

let globalActiveResources = 0;
let globalActiveScopes = 0;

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

  globalActiveScopes += 1;

  const trackDisposer = (fn: Disposer): Disposer => {
    if (!alive) {
      fn();
      return NOOP;
    }
    let active = true;
    const entry: Disposer = () => {
      if (!active) return;
      active = false;
      disposers.delete(entry);
      globalActiveResources -= 1;
      fn();
    };
    disposers.add(entry);
    globalActiveResources += 1;
    // Cancel handle removes the disposer WITHOUT invoking `fn` (used when a one-shot timer fires or ownership moves).
    return () => {
      if (!active) return;
      active = false;
      disposers.delete(entry);
      globalActiveResources -= 1;
    };
  };

  const scheduleOneShot = <THandle>(
    start: (onFire: () => void) => THandle,
    stop: (handle: THandle) => void,
  ): Disposer => {
    if (!alive) return NOOP;
    let settled = false;
    let detach: Disposer = NOOP;
    const handle = start(() => {
      settled = true;
      detach();
    });
    detach = trackDisposer(() => {
      if (!settled) stop(handle);
    });
    return () => {
      if (settled) return;
      settled = true;
      stop(handle);
      detach();
    };
  };

  const scope: InternalScope<K> = {
    kind,
    label,
    get signal() {
      return controller.signal;
    },
    get alive() {
      return alive;
    },
    _attachDisposer: trackDisposer,

    defer(dispose: Disposer): Disposer {
      return trackDisposer(dispose);
    },

    child<C extends ScopeKind>(childKind: C, childLabel = `${label}/${childKind}`): Scope<C> {
      const childRef: { current: InternalScope<C> | null } = { current: null };
      const detach = () => {
        if (childRef.current) children.delete(childRef.current);
      };
      const next = createScopeInternal(childKind, childLabel, detach);
      childRef.current = next;
      if (!alive) {
        next.dispose();
        return next;
      }
      children.add(next);
      return next;
    },

    timeout(fn: () => void, ms: number): Disposer {
      return scheduleOneShot(
        (onFire) =>
          setTimeout(() => {
            onFire();
            if (alive) fn();
          }, ms),
        clearTimeout,
      );
    },

    interval(fn: () => void, ms: number): Disposer {
      if (!alive) return NOOP;
      let cleared = false;
      const id = setInterval(() => {
        if (alive) fn();
      }, ms);
      const detach = trackDisposer(() => {
        if (!cleared) {
          cleared = true;
          clearInterval(id);
        }
      });
      return () => {
        if (cleared) return;
        cleared = true;
        clearInterval(id);
        detach();
      };
    },

    raf(fn: (time: number) => void): Disposer {
      const hasNativeRaf =
        typeof globalThis.requestAnimationFrame === "function" &&
        typeof globalThis.cancelAnimationFrame === "function";
      if (hasNativeRaf) {
        return scheduleOneShot(
          (onFire) =>
            globalThis.requestAnimationFrame((time) => {
              onFire();
              if (alive) fn(time);
            }),
          (id) => globalThis.cancelAnimationFrame(id),
        );
      }
      return scope.timeout(() => fn(Date.now()), 0);
    },

    listen<E extends Event = Event>(
      target: EventTarget,
      type: string,
      listener: (event: E) => void,
      options?: boolean | AddEventListenerOptions,
    ): Disposer {
      if (!alive) return NOOP;
      let removed = false;
      const wrapped = listener as EventListener;
      target.addEventListener(type, wrapped, options);
      const detach = trackDisposer(() => {
        if (!removed) {
          removed = true;
          target.removeEventListener(type, wrapped, options);
        }
      });
      return () => {
        if (removed) return;
        removed = true;
        target.removeEventListener(type, wrapped, options);
        detach();
      };
    },

    objectUrl(blob: Blob): ManagedObjectUrl {
      const url = URL.createObjectURL(blob);
      let revoked = false;
      const doRevoke = () => {
        if (revoked) return;
        revoked = true;
        URL.revokeObjectURL(url);
      };
      let detachCurrent = trackDisposer(doRevoke);
      const handle: ManagedObjectUrl = {
        url,
        moveTo(target: Scope<ScopeKind>): ManagedObjectUrl {
          if (revoked) return handle;
          // Detach from previous owner without revoking, then attach to destination.
          detachCurrent();
          detachCurrent = (target as InternalScope<ScopeKind>)._attachDisposer(doRevoke);
          return handle;
        },
        revoke(): void {
          if (revoked) return;
          detachCurrent();
          detachCurrent = NOOP;
          doRevoke();
        },
      };
      return handle;
    },

    async run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
      if (!alive || controller.signal.aborted) return undefined;
      try {
        const result = await task(controller.signal);
        return alive && !controller.signal.aborted ? result : undefined;
      } catch (error) {
        if (!alive || controller.signal.aborted || isAbortError(error)) {
          return undefined;
        }
        throw error;
      }
    },

    liveResourceCount(): number {
      let count = disposers.size;
      for (const child of children) {
        count += child.liveResourceCount();
      }
      return count;
    },

    dispose(): void {
      if (!alive) return;
      alive = false;
      globalActiveScopes -= 1;
      detachFromParent?.();
      controller.abort();

      const errors: unknown[] = [];

      // Dispose children in strict LIFO order.
      for (const child of [...children].reverse()) {
        try {
          child.dispose();
        } catch (error) {
          errors.push(error);
        }
      }
      children.clear();

      // Run registered disposers in strict LIFO order.
      for (const entry of [...disposers].reverse()) {
        try {
          entry();
        } catch (error) {
          errors.push(error);
        }
      }

      if (isStrictLeakCheckingEnabled() && (disposers.size > 0 || children.size > 0)) {
        errors.push(
          new Error(
            `Scope "${label}" (${kind}) disposed with ${disposers.size} leaked resource(s) and ${children.size} live child scope(s).`,
          ),
        );
      }

      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) {
        throw new AggregateError(errors, `Scope "${label}" (${kind}) encountered ${errors.length} disposal errors.`);
      }
    },
  };

  return scope;
}

/** Creates a root RAII lifetime Scope. Diagnostic counters expose live totals for dev/test assertions. */
export const createScope = Object.assign(
  function createScope<K extends ScopeKind = "app">(kind: K, label: string = kind): Scope<K> {
    return createScopeInternal(kind, label);
  },
  {
    /** Total non-disposed resources currently tracked across all live scopes. */
    activeResourceCount(): number {
      return globalActiveResources;
    },
    /** Total non-disposed scopes currently alive. */
    activeScopeCount(): number {
      return globalActiveScopes;
    },
  },
);
