/**
 * Schedules DOM geometry reads strictly post-paint (`rAF -> setTimeout(0)`) with
 * optional minimum interval throttling so scroll-driven observers never force a
 * synchronous layout before the browser's natural frame layout pass.
 */
export interface PostPaintScheduler {
  /** Queue a single post-paint invocation on the next frame (ignoring throttle). */
  readonly enqueue: () => void;
  /** Queue a throttled post-paint invocation during continuous scroll bursts. */
  readonly schedule: () => void;
  /** Cancel all pending animation frames and timers. */
  readonly cancel: () => void;
  /** Mark a direct post-layout run (e.g. from ResizeObserver) as the latest timestamp. */
  readonly markRan: () => void;
}

export function createPostPaintScheduler(
  run: () => void,
  minIntervalMs = 0,
): PostPaintScheduler {
  let rafId: number | null = null;
  let postPaintTimer: ReturnType<typeof setTimeout> | null = null;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;
  let lastRunAt = 0;

  const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  const execute = () => {
    rafId = null;
    postPaintTimer = null;
    lastRunAt = nowMs();
    run();
  };

  const enqueue = () => {
    if (rafId !== null || postPaintTimer !== null) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        postPaintTimer = setTimeout(execute, 0);
      });
    } else {
      postPaintTimer = setTimeout(execute, 16);
    }
  };

  const schedule = () => {
    if (minIntervalMs <= 0) {
      enqueue();
      return;
    }
    const elapsed = nowMs() - lastRunAt;
    if (elapsed >= minIntervalMs) {
      if (throttleTimer !== null) {
        clearTimeout(throttleTimer);
        throttleTimer = null;
      }
      enqueue();
      return;
    }
    if (throttleTimer === null) {
      throttleTimer = setTimeout(() => {
        throttleTimer = null;
        enqueue();
      }, minIntervalMs - elapsed);
    }
  };

  const cancel = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (postPaintTimer !== null) {
      clearTimeout(postPaintTimer);
      postPaintTimer = null;
    }
    if (throttleTimer !== null) {
      clearTimeout(throttleTimer);
      throttleTimer = null;
    }
  };

  const markRan = () => {
    lastRunAt = nowMs();
  };

  return { enqueue, schedule, cancel, markRan };
}
