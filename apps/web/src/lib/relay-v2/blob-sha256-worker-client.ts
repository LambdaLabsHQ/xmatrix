export function hashBlobInWorker(
  blob: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled", "AbortError"));
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL("./blob-sha256.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      reject(error);
      return;
    }
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
    const finishResolve = (hash: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(hash);
    };
    const finishReject = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = () => finishReject(new DOMException("Upload cancelled", "AbortError"));
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = (
      event: MessageEvent<{ type?: string; progress?: number; hash?: string; message?: string }>,
    ) => {
      const data = event.data;
      if (data?.type === "progress" && typeof data.progress === "number") {
        onProgress?.(data.progress);
      } else if (data?.type === "done" && typeof data.hash === "string") {
        finishResolve(data.hash);
      } else if (data?.type === "error") {
        finishReject(new Error(data.message || "Failed to hash attachment"));
      }
    };
    worker.onerror = (event) => {
      finishReject(new Error(event.message || "Attachment hash worker failed"));
    };
    worker.postMessage({ blob });
  });
}
