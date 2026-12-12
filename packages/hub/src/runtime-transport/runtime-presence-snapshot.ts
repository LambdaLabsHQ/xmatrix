export interface RuntimePresenceSnapshotOptions {
  /** Keeps the Worker IoContext alive until an aborted or timed-out DO fetch settles cleanly. */
  keepAlive?: (task: Promise<unknown>) => void;
  /** Optional caller abort signal (for example when a parallel authority read fails first). */
  signal?: AbortSignal;
}

/** Read one internal Runtime presence snapshot without defining shared domain state. */
export async function loadRuntimePresenceSnapshotEntries(
  runtime: { fetch(request: Request): Promise<Response> },
  url: URL,
): Promise<unknown[]> {
  return await tryLoadRuntimePresenceSnapshotEntries(runtime, url) ?? [];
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
  const request = new Request(url, {
    method: "GET", headers: { "cache-control": "no-store" }, signal: controller.signal,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let readSettled = false;
  const drainInBackground = (readPromise: Promise<unknown>): void => {
    if (readSettled) return;
    try {
      options?.keepAlive?.(readPromise.then(() => undefined, () => undefined));
    } catch {
      // Outside Workers, or when the ExecutionContext is no longer accepting waitUntil work.
    }
  };
  const read = async (): Promise<unknown[] | null> => {
    try {
      const response = await runtime.fetch(request);
      if (controller.signal.aborted || !response.ok) {
        // Legacy callers (no deadline) must not block on stalled body cancellation;
        // timed callers drain cancellation via waitUntil so workerd does not drop
        // an uncancelled DO response stream as `Network connection lost.`.
        const cancelBody = response.body?.cancel().catch(() => undefined);
        if (timeoutMs !== undefined && cancelBody) await cancelBody;
        else void cancelBody;
        return null;
      }
      const reader = response.body?.getReader();
      if (!reader) return null;
      const cancel = () => { void reader.cancel().catch(() => undefined); };
      controller.signal.addEventListener("abort", cancel, { once: true });
      try {
        const decoder = new TextDecoder();
        let text = "";
        while (!controller.signal.aborted) {
          const chunk = await reader.read();
          if (chunk.done) break;
          text += decoder.decode(chunk.value, { stream: true });
        }
        if (controller.signal.aborted) return null;
        const payload = JSON.parse(text + decoder.decode()) as { sessions?: unknown };
        return Array.isArray(payload?.sessions) ? payload.sessions : null;
      } finally {
        controller.signal.removeEventListener("abort", cancel);
        reader.releaseLock();
      }
    } catch {
      return null;
    } finally {
      readSettled = true;
    }
  };
  const readPromise = read();
  let onExternalAbort: (() => void) | undefined;
  try {
    if (timeoutMs === undefined && !options?.signal) return await readPromise;
    return await Promise.race([readPromise, new Promise<null>((resolve) => {
      const giveUp = () => {
        if (!controller.signal.aborted) controller.abort();
        drainInBackground(readPromise);
        resolve(null);
      };
      if (options?.signal) {
        onExternalAbort = giveUp;
        if (options.signal.aborted) {
          giveUp();
          return;
        }
        options.signal.addEventListener("abort", onExternalAbort, { once: true });
      }
      if (timeoutMs !== undefined) {
        timer = setTimeout(giveUp, timeoutMs);
      }
    })]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onExternalAbort) options?.signal?.removeEventListener("abort", onExternalAbort);
  }
}
