/// <reference lib="webworker" />
import { sha256 } from "@noble/hashes/sha2.js";
import { lowercaseHex, ResumableSha256 } from "@xmatrix/protocol";

const WORKER_HASH_CHUNK_BYTES = 4 * 1024 * 1024;

type HashRequest = {
  readonly blob: Blob;
  readonly partBytes?: number;
};

type HashResponse =
  | { readonly type: "progress"; readonly progress: number }
  | { readonly type: "done"; readonly hash: string; readonly partBytes?: number; readonly partStates?: readonly string[] }
  | { readonly type: "error"; readonly message: string };

self.onmessage = async (event: MessageEvent<HashRequest>) => {
  try {
    const blob = event.data?.blob;
    if (!(blob instanceof Blob)) throw new TypeError("Missing blob for SHA-256 hashing");
    const total = blob.size;
    const partBytes = event.data?.partBytes;
    const captureParts =
      typeof partBytes === "number"
      && Number.isSafeInteger(partBytes)
      && partBytes >= 64
      && partBytes % 64 === 0
      && total > partBytes;

    let lastReported = -1;
    const resumable = captureParts ? new ResumableSha256() : null;
    const plain = resumable ? null : sha256.create();
    const partStates: string[] = [];
    let nextBoundary = partBytes ?? total;

    for (let offset = 0; offset < total; ) {
      const end = Math.min(total, offset + WORKER_HASH_CHUNK_BYTES, resumable ? nextBoundary : total);
      const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
      if (resumable) resumable.update(bytes);
      else plain!.update(bytes);
      offset = end;
      if (resumable && offset === nextBoundary && offset < total) {
        partStates.push(resumable.save());
        nextBoundary += partBytes!;
      }
      const progress = total > 0 ? Math.round((offset / total) * 100) : 100;
      if (progress !== lastReported) {
        lastReported = progress;
        self.postMessage({ type: "progress", progress } satisfies HashResponse);
      }
    }

    self.postMessage(
      resumable
        ? ({ type: "done", hash: resumable.digest(), partBytes, partStates } satisfies HashResponse)
        : ({ type: "done", hash: lowercaseHex(plain!.digest()) } satisfies HashResponse),
    );
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Failed to hash attachment",
    } satisfies HashResponse);
  }
};
