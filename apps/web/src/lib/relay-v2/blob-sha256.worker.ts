/// <reference lib="webworker" />
import { sha256 } from "@noble/hashes/sha2.js";
import { lowercaseHex, ResumableSha256 } from "@xmatrix/protocol";

const WORKER_HASH_CHUNK_BYTES = 4 * 1024 * 1024;

type HashRequest = {
  readonly blob: Blob;
  /** When set and smaller than `blob.size` (multiple of 64), records SHA-256 chaining states at every part boundary. */
  readonly partBytes?: number;
};

type HashResponse =
  | { readonly type: "progress"; readonly progress: number }
  | { readonly type: "done"; readonly hash: string; readonly partBytes?: number; readonly partStates?: readonly string[] }
  | { readonly type: "error"; readonly message: string };

self.onmessage = async (event: MessageEvent<HashRequest>) => {
  try {
    const blob = event.data?.blob;
    if (!(blob instanceof Blob)) {
      throw new TypeError("Missing blob for SHA-256 hashing");
    }
    const total = blob.size;
    const partBytes = event.data?.partBytes;
    const captureParts =
      typeof partBytes === "number" &&
      Number.isSafeInteger(partBytes) &&
      partBytes >= 64 &&
      partBytes % 64 === 0 &&
      total > partBytes;

    let lastReported = -1;
    const reportProgress = (end: number) => {
      const progress = total > 0 ? Math.round((end / total) * 100) : 100;
      if (progress !== lastReported) {
        lastReported = progress;
        self.postMessage({ type: "progress", progress } satisfies HashResponse);
      }
    };

    if (captureParts) {
      const digest = new ResumableSha256();
      const partStates: string[] = [];
      let nextBoundary = partBytes;
      for (let offset = 0; offset < total; ) {
        const end = Math.min(total, offset + WORKER_HASH_CHUNK_BYTES, nextBoundary);
        const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
        digest.update(bytes);
        offset = end;
        if (offset === nextBoundary && offset < total) {
          partStates.push(digest.save());
          nextBoundary += partBytes;
        }
        reportProgress(offset);
      }
      self.postMessage({
        type: "done",
        hash: digest.digest(),
        partBytes,
        partStates,
      } satisfies HashResponse);
      return;
    }

    const digest = sha256.create();
    for (let offset = 0; offset < total; offset += WORKER_HASH_CHUNK_BYTES) {
      const end = Math.min(total, offset + WORKER_HASH_CHUNK_BYTES);
      const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
      digest.update(bytes);
      reportProgress(end);
    }
    self.postMessage({
      type: "done",
      hash: lowercaseHex(digest.digest()),
    } satisfies HashResponse);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Failed to hash attachment",
    } satisfies HashResponse);
  }
};
