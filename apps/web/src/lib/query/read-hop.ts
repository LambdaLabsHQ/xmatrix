// Also used by the inline <head> bootstrap, before the Hub transport loads.
export const HUB_READ_HOP_TIMEOUT_MS = 3_500;

export interface StartupRead {
  readonly controller: AbortController;
  readonly promise: Promise<Response>;
}

/** A startup slot has a single consumer. Once claimed it belongs to that
 * caller, including cancellation. A failed speculative connection alone
 * yields to the ordinary admitted read. Keep HTTP decisions with the caller. */
export async function claimStartupRead(read: StartupRead, signal: AbortSignal): Promise<Response | undefined> {
  const cancel = () => read.controller.abort(signal.reason);
  if (signal.aborted) cancel();
  else signal.addEventListener("abort", cancel, { once: true });
  try {
    const response = await read.promise.catch(() => undefined);
    signal.throwIfAborted();
    return response;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
