export interface RuntimePresenceSnapshotOptions {
  keepAlive?: (task: Promise<unknown>) => void;
  signal?: AbortSignal;
  drainGraceMs?: number;
}

const DEFAULT_BACKGROUND_DRAIN_GRACE_MS = 5_000;

export async function loadRuntimePresenceSnapshotEntries(
  runtime: { fetch(request: Request): Promise<Response> },
  url: URL,
): Promise<unknown[]> {
  return (await tryLoadRuntimePresenceSnapshotEntries(runtime, url)) ?? [];
}

/** Null means unavailable, distinct from an authoritative empty snapshot. */
export async function tryLoadRuntimePresenceSnapshotEntries(
  runtime: { fetch(request: Request): Promise<Response> },
  url: URL,
  timeoutMs?: number,
  options?: RuntimePresenceSnapshotOptions,
): Promise<unknown[] | null> {
  if (options?.signal?.aborted) return null;
  const controller = new AbortController();
  const request = new Request(url, { method: "GET", headers: { "cache-control": "no-store" }, signal: controller.signal });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let drainAbortTimer: ReturnType<typeof setTimeout> | undefined;
  let readSettled = false;
  let gaveUp = false;

  const abortController = () => { if (!controller.signal.aborted) controller.abort(); };

  const drainInBackground = (readPromise: Promise<unknown>): void => {
    if (readSettled) return;
    if (options?.keepAlive) {
      try {
        options.keepAlive(readPromise.then(() => undefined, () => undefined));
        drainAbortTimer ??= setTimeout(() => { if (!readSettled) abortController(); },
          Math.max(0, options.drainGraceMs ?? DEFAULT_BACKGROUND_DRAIN_GRACE_MS));
        return;
      } catch { /* ExecutionContext unavailable outside Workers. */ }
    }
    abortController();
  };

  const read = async (): Promise<unknown[] | null> => {
    try {
      const response = await runtime.fetch(request);
      if (gaveUp || controller.signal.aborted || !response.ok) {
        const cancelBody = response.body?.cancel().catch(() => undefined);
        if (timeoutMs !== undefined && cancelBody) await cancelBody;
        else void cancelBody;
        return null;
      }
      const reader = response.body?.getReader();
      if (!reader) return null;
      let cancelPromise: Promise<void> | undefined;
      const cancel = () => { cancelPromise ??= reader.cancel().catch(() => undefined); };
      controller.signal.addEventListener("abort", cancel, { once: true });
      try {
        const decoder = new TextDecoder();
        let text = "";
        while (!gaveUp && !controller.signal.aborted) {
          const chunk = await reader.read();
          if (chunk.done) break;
          text += decoder.decode(chunk.value, { stream: true });
        }
        if (gaveUp || controller.signal.aborted) { cancel(); return null; }
        const payload = JSON.parse(text + decoder.decode()) as { sessions?: unknown };
        return Array.isArray(payload?.sessions) ? payload.sessions : null;
      } finally {
        controller.signal.removeEventListener("abort", cancel);
        if (cancelPromise) await cancelPromise;
        reader.releaseLock();
      }
    } catch {
      return null;
    } finally {
      readSettled = true;
      clearTimeout(drainAbortTimer);
      drainAbortTimer = undefined;
    }
  };

  const readPromise = read();
  let onExternalAbort: (() => void) | undefined;
  try {
    if (timeoutMs === undefined && !options?.signal) return await readPromise;
    return await Promise.race([
      readPromise,
      new Promise<null>((resolve) => {
        const giveUp = (abortImmediately: boolean) => {
          if (gaveUp) return;
          gaveUp = true;
          if (abortImmediately) abortController();
          drainInBackground(readPromise);
          resolve(null);
        };
        if (options?.signal) {
          onExternalAbort = () => giveUp(true);
          if (options.signal.aborted) { giveUp(true); return; }
          options.signal.addEventListener("abort", onExternalAbort, { once: true });
        }
        if (timeoutMs !== undefined) timer = setTimeout(() => giveUp(false), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    if (onExternalAbort) options?.signal?.removeEventListener("abort", onExternalAbort);
  }
}
