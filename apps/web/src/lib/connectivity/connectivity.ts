/**
 * The one source of "the page is back" for every connection the web client
 * keeps (docs/architecture/client-resilience.md).
 */

/** Hidden longer than this, the page's sockets are presumed dropped by the OS. */
export const SUSPENSION_GAP_MS = 20_000;
export const NATIVE_RESUME_EVENT = "xmatrix:native-resume";
export const NATIVE_SUSPEND_EVENT = "xmatrix:native-suspend";

export interface ResumeSignal {
  suspended: boolean;
  online: boolean;
}

type Listener = (signal: ResumeSignal) => void;

function bindEvents(bindings: ReadonlyArray<readonly [EventTarget, string, EventListener]>): () => void {
  for (const [target, type, fn] of bindings) target.addEventListener(type, fn);
  return () => {
    for (const [target, type, fn] of bindings) target.removeEventListener(type, fn);
  };
}

export function createResumeTracker(now: () => number = () => Date.now()) {
  let hiddenAt: number | undefined;
  let suspended = false;
  return {
    hidden() {
      hiddenAt ??= now();
    },
    markSuspended() {
      suspended = true;
    },
    resume(input: { hidden: boolean; offline: boolean; online?: boolean }): ResumeSignal | null {
      if (input.hidden) {
        hiddenAt ??= now();
        return null;
      }
      if (hiddenAt !== undefined && now() - hiddenAt > SUSPENSION_GAP_MS) suspended = true;
      hiddenAt = undefined;
      if (input.offline) return null;
      const signal = { suspended, online: input.online === true };
      suspended = false;
      return signal;
    },
  };
}

const listeners = new Set<Listener>();
let detach: (() => void) | undefined;

function attach(): () => void {
  const tracker = createResumeTracker();
  const emit = (online = false) => {
    const signal = tracker.resume({ hidden: document.hidden, offline: navigator.onLine === false, online });
    if (!signal) return;
    for (const listener of listeners) listener(signal);
  };
  const onResume = () => emit();
  return bindEvents([
    [window, "focus", onResume],
    [window, "online", () => emit(true)],
    [window, "pageshow", (event) => {
      if ((event as PageTransitionEvent).persisted) tracker.markSuspended();
      emit();
    }],
    [window, NATIVE_RESUME_EVENT, () => {
      tracker.markSuspended();
      emit();
    }],
    [document, "visibilitychange", onResume],
  ]);
}

export function subscribeResume(listener: Listener): () => void {
  if (typeof window === "undefined") return () => {};
  listeners.add(listener);
  detach ??= attach();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      detach?.();
      detach = undefined;
    }
  };
}

function watchPageActivity(doc: Document, win: Window) {
  const activities = new Set<() => void>();
  let suspended = false;
  const update = (event: Event) => {
    if (event.type === NATIVE_SUSPEND_EVENT) suspended = true;
    else if (event.type === NATIVE_RESUME_EVENT || !doc.hidden) suspended = false;
    for (const refresh of activities) refresh();
  };
  const dispose = bindEvents([
    [doc, "visibilitychange", update],
    [win, NATIVE_SUSPEND_EVENT, update],
    [win, NATIVE_RESUME_EVENT, update],
  ]);
  return { activities, suspended: () => suspended, dispose };
}

const pageActivity = new WeakMap<Document, ReturnType<typeof watchPageActivity>>();

export function pageActive(): boolean {
  return typeof document === "undefined" || (!document.hidden && !pageActivity.get(document)?.suspended());
}

export function whilePageActive(start: () => () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return start();
  const doc = document;
  const watch = pageActivity.get(doc) ?? watchPageActivity(doc, window);
  pageActivity.set(doc, watch);
  let stop: (() => void) | undefined;
  const refresh = () => {
    if (!doc.hidden && !watch.suspended()) stop ??= start();
    else {
      stop?.();
      stop = undefined;
    }
  };
  watch.activities.add(refresh);
  refresh();
  return () => {
    if (!watch.activities.delete(refresh)) return;
    if (!watch.activities.size) {
      watch.dispose();
      pageActivity.delete(doc);
    }
    stop?.();
  };
}
