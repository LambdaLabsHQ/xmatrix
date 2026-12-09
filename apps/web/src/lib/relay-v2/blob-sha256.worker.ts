/// <reference lib="webworker" />
import { sha256 } from "@noble/hashes/sha2.js";
import { lowercaseHex } from "@xmatrix/protocol";

const WORKER_HASH_CHUNK_BYTES = 2 * 1024 * 1024;

type HashRequest = {
  readonly blob: Blob;
};

type HashResponse =
  | { readonly type: "progress"; readonly progress: number }
  | { readonly type: "done"; readonly hash: string }
  | { readonly type: "error"; readonly message: string };

self.onmessage = async (event: MessageEvent<HashRequest>) => {
  try {
    const blob = event.data?.blob;
    if (!(blob instanceof Blob)) {
      throw new TypeError("Missing blob for SHA-256 hashing");
    }
    const digest = sha256.create();
    const total = blob.size;
    let lastReported = -1;
    for (let offset = 0; offset < total; offset += WORKER_HASH_CHUNK_BYTES) {
      const end = Math.min(total, offset + WORKER_HASH_CHUNK_BYTES);
      const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
      digest.update(bytes);
      const progress = total > 0 ? Math.round((end / total) * 100) : 100;
      if (progress !== lastReported) {
        lastReported = progress;
        self.postMessage({ type: "progress", progress } satisfies HashResponse);
      }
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
