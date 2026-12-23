// Also used by the inline <head> bootstrap, before the Hub transport loads.
export const HUB_READ_HOP_TIMEOUT_MS = 3_500;

// Progress can extend one hop, but it cannot keep an entire read alive
// beyond the original edge + direct + Web budget.
export const HUB_READ_TOTAL_MS = 3 * HUB_READ_HOP_TIMEOUT_MS;

/** Consume the body once, before handing a completed response to a claim or JSON reader. */
export function readStallTimer(
  controller: AbortController,
  signal: AbortSignal,
  timeoutMs = HUB_READ_HOP_TIMEOUT_MS,
  caller?: AbortSignal | null,
) {
  let timer: ReturnType<typeof setTimeout>;
  const clear = () => clearTimeout(timer);
  const reset = () => {
    clear();
    timer = setTimeout(() => controller.abort(new DOMException("Hub read stalled", "TimeoutError")), timeoutMs);
  };
  reset();
  return {
    clear,
    async finish(response: Response) {
      if (!response.body) return response;
      reset();
      try {
        const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, sink) {
            if (chunk.byteLength) reset();
            sink.enqueue(chunk);
          },
        }), { signal });
        const bytes = await new Response(body).arrayBuffer();
        signal.throwIfAborted();
        return new Response(bytes, response);
      } catch (error) {
        // A stalled explanation must never turn an authoritative refusal into a retry.
        // Chromium can report a pipe abort as a generic TypeError.
        if (caller?.aborted || response.status < 400) throw caller?.reason ?? signal.reason ?? error;
        return new Response(null, response);
      }
    },
  };
}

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
