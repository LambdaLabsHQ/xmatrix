import { sha256 } from "@noble/hashes/sha2.js";
import {
  RELAY_V2_BLOB_REF_PATH,
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_INTENT_PATH,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
  relayV2BlobPartBytes,
  relayV2BlobPartCount,
  relayV2BlobUploadPaths,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { lowercaseHex, ResumableSha256, SHA256_INITIAL_STATE } from "@xmatrix/protocol";
import {
  XMatrixApiError, isTransientFailure, shouldRetryXMatrixQuery, xmatrixRawResponse, xmatrixRetryDelayMs,
} from "../query/api-client";
import { directHubRequest } from "../query/hub-read";
const HASH_CHUNK_BYTES = 2 * 1024 * 1024;
const SUBTLE_HASH_MAX_BYTES = 8 * 1024 * 1024;
const UPLOAD_INTENT_TTL_MS = 60 * 60 * 1_000;
/** Parallel part PUTs per multipart upload: saturates mobile & high-RTT links without exhausting browser sockets. */
const MULTIPART_UPLOAD_CONCURRENCY = 4;

/**
 * The two JSON hops bracketing an upload each queue on Relay authority. Without a
 * deadline a stalled hop leaves the composer on "uploading" forever rather than
 * reporting a failure the caller can retry, so bound them.
 */
export const UPLOAD_CONTROL_DEADLINE_MS = 15_000;

/**
 * The body transfer is bounded by *stall*, not by total duration: a large file
 * on a slow link is healthy and must not be cancelled for taking its time, but
 * a transfer that stops advancing is the hang we are fixing. The watchdog is
 * rearmed only when `loaded` strictly advances — progress events repeating an
 * unchanged `loaded` are themselves a stall, so honouring them would keep the
 * transfer alive forever.
 */
export const UPLOAD_STALL_DEADLINE_MS = 30_000;

/**
 * Publishing a multipart upload asks R2 to stitch up to 10,000 parts, which
 * takes longer than a JSON hop; still bounded, still replayed when transient.
 */
const MULTIPART_COMPLETE_DEADLINE_MS = 60_000;

/** How often one part is sent again after a transient failure before the upload fails. */
const PART_ATTEMPTS = 5;

export interface PreparedBlobHash {
  readonly contentHash: string;
  readonly partBytes?: number;
  readonly partStates?: readonly string[];
}

export interface PreparedMessageAttachmentUpload {
  attachmentId: string;
  intentId: string;
  visibilityScopeId: string;
  objectKey: string;
  contentHash: string;
  encodedBytes: number;
  mimeType: string;
  name: string;
}

export interface MessageAttachmentBinding
  extends PreparedMessageAttachmentUpload {
  presentationResidual?: Readonly<Record<string, boolean | null | number | string>>;
}

function webProxyPath(hubPath: string): string {
  if (!hubPath.startsWith("/api/")) {
    throw new TypeError("Hub API path is invalid");
  }
  return `/api/xmatrix/${hubPath.slice("/api/".length)}`;
}

function randomId(): string {
  return crypto.randomUUID();
}

/** A refused hop, classified like every other xMatrix failure (docs/architecture/client-resilience.md). */
function errorFromPayload(payload: unknown, fallback: string, status: number): XMatrixApiError {
  const body = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  return new XMatrixApiError({
    message: typeof body.error === "string" ? body.error : fallback,
    status,
    code: typeof body.code === "string" ? body.code : undefined,
    retryable: typeof body.retryable === "boolean" ? body.retryable : status === 502 || status === 503 || status === 504,
  });
}

/** The transfer got no answer, or stopped advancing: the network, and transient. */
function transferLost(message: string, code: string): XMatrixApiError {
  return new XMatrixApiError({ message, status: 0, code, retryable: true });
}

function uploadCancelled(): DOMException {
  return new DOMException("Upload cancelled", "AbortError");
}

/**
 * Reject once `deadlineMs` elapses. Distinguished from a caller cancellation so
 * the UI can say "timed out" rather than "cancelled".
 */
function deadlineSignal(deadlineMs: number, callerSignal?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const onCallerAbort = () => {
    clearTimeout(timer);
    controller.abort(uploadCancelled());
  };
  const timer = setTimeout(
    () => controller.abort(new DOMException("Request exceeded its deadline", "TimeoutError")),
    deadlineMs,
  );
  if (callerSignal?.aborted) {
    onCallerAbort();
  } else {
    callerSignal?.addEventListener("abort", onCallerAbort, { once: true });
  }
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

function deadlineError(error: unknown, what: string): Error {
  if (error instanceof DOMException && error.name === "AbortError") {
    return uploadCancelled();
  }
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new DOMException(`${what} timed out`, "TimeoutError");
  }
  return error instanceof Error ? error : new Error(`${what} failed`);
}

async function jsonResponse(
  response: Response,
  fallback: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  // Tolerating an unparseable body is deliberate: an error response may carry
  // none, and the fallback message is more useful than a parse error. But that
  // tolerance must not swallow a deadline abort — doing so silently defeats the
  // deadline, because the read then "succeeds" with an empty payload.
  let payload: Record<string, unknown>;
  try {
    payload = await response.json() as Record<string, unknown>;
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error;
    payload = {};
  }
  if (!response.ok) throw errorFromPayload(payload, fallback, response.status);
  return payload;
}

type RetryDelayFn = (failures: number, error: unknown) => number;

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return signal?.aborted ? Promise.reject(signal.reason) : Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const wake = () => { clearTimeout(timer); reject(signal?.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", wake); resolve(); }, ms);
    signal?.addEventListener("abort", wake, { once: true });
  });
}

async function retryTransient<T>(
  attempt: () => Promise<T>,
  shouldRetry: (failures: number, error: unknown) => boolean,
  retryDelayMs: RetryDelayFn = xmatrixRetryDelayMs,
  signal?: AbortSignal,
): Promise<T> {
  for (let failures = 0; ; failures += 1) {
    try {
      return await attempt();
    } catch (error) {
      if (signal?.aborted || !shouldRetry(failures, error)) throw error;
      await sleepAbortable(retryDelayMs(failures, error), signal);
    }
  }
}

async function withControlDeadline<T>(
  deadlineMs: number,
  what: string,
  run: (signal: AbortSignal) => Promise<T>,
  callerSignal?: AbortSignal,
): Promise<T> {
  if (callerSignal?.aborted) throw uploadCancelled();
  const deadline = deadlineSignal(deadlineMs, callerSignal);
  try {
    return await run(deadline.signal);
  } catch (error) {
    throw deadlineError(error, what);
  } finally {
    deadline.done();
  }
}

async function replayControlJson(input: {
  path: string;
  token: string;
  body?: string;
  fallback: string;
  what: string;
  deadlineMs: number;
  retryDelayMs?: RetryDelayFn;
  signal?: AbortSignal;
}): Promise<Record<string, unknown>> {
  let direct = directHubRequest(input.token);
  return withControlDeadline(input.deadlineMs, input.what, (signal) =>
    retryTransient(async () => {
      if (direct) {
        try {
          const response = await xmatrixRawResponse(`${direct.origin}${input.path}`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${input.token}`,
              ...(input.body ? { "content-type": "application/json" } : {}),
              ...direct.headers,
            },
            ...(input.body ? { body: input.body } : {}),
            credentials: "omit",
            cache: "default",
            signal,
          });
          if (response.status !== 401 && response.status !== 426) {
            return await jsonResponse(response, input.fallback, signal);
          }
          direct = null;
        } catch (error) {
          if (signal.aborted) throw error;
          if (error instanceof XMatrixApiError && error.status !== 0 && error.status !== 401 && error.status !== 426) {
            throw error;
          }
          direct = null;
        }
      }
      return await jsonResponse(
        await xmatrixRawResponse(webProxyPath(input.path), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${input.token}`,
            ...(input.body ? { "content-type": "application/json" } : {}),
          },
          ...(input.body ? { body: input.body } : {}),
          cache: "no-store",
          signal,
        }),
        input.fallback,
        signal,
      );
    }, shouldRetryXMatrixQuery, input.retryDelayMs, signal),
    input.signal,
  );
}

function yieldToEventLoop(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(uploadCancelled());
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(uploadCancelled());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, 0);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Computes a blob's lowercase SHA-256 digest and — whenever the blob exceeds
 * one upload part — captures the intermediate 32-byte SHA-256 chaining state
 * at every canonical part boundary in the exact same pass so parallel part
 * uploads need zero extra hashing.
 */
export async function sha256BlobWithPartStates(
  blob: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<PreparedBlobHash> {
  if (signal?.aborted) throw uploadCancelled();
  const partBytes = relayV2BlobPartBytes(blob.size);
  const needsPartStates = blob.size > partBytes;

  if (
    !needsPartStates &&
    blob.size <= SUBTLE_HASH_MAX_BYTES &&
    typeof crypto !== "undefined" &&
    typeof crypto.subtle?.digest === "function"
  ) {
    const buffer = await blob.arrayBuffer();
    if (signal?.aborted) throw uploadCancelled();
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    if (signal?.aborted) throw uploadCancelled();
    onProgress?.(100);
    return { contentHash: lowercaseHex(new Uint8Array(hashBuffer)) };
  }

  if (
    (needsPartStates || blob.size > SUBTLE_HASH_MAX_BYTES) &&
    typeof window !== "undefined" &&
    typeof Worker === "function"
  ) {
    try {
      const { hashBlobInWorkerWithParts } = await import("./blob-sha256-worker-client");
      const result = await hashBlobInWorkerWithParts(
        blob,
        needsPartStates ? partBytes : undefined,
        onProgress,
        signal,
      );
      return {
        contentHash: result.hash,
        ...(result.partBytes !== undefined && result.partStates
          ? { partBytes: result.partBytes, partStates: result.partStates }
          : {}),
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      // Fall back to cooperative chunked hashing if Worker startup is blocked.
    }
  }

  if (needsPartStates) {
    const digest = new ResumableSha256();
    const partStates: string[] = [];
    let nextBoundary = partBytes;
    for (let offset = 0; offset < blob.size; ) {
      if (signal?.aborted) throw uploadCancelled();
      const end = Math.min(blob.size, offset + HASH_CHUNK_BYTES, nextBoundary);
      const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
      if (signal?.aborted) throw uploadCancelled();
      digest.update(bytes);
      offset = end;
      if (offset === nextBoundary && offset < blob.size) {
        partStates.push(digest.save());
        nextBoundary += partBytes;
      }
      onProgress?.(Math.round((offset / blob.size) * 100));
      if (offset < blob.size) {
        await yieldToEventLoop(signal);
      }
    }
    return { contentHash: digest.digest(), partBytes, partStates };
  }

  const digest = sha256.create();
  for (let offset = 0; offset < blob.size; offset += HASH_CHUNK_BYTES) {
    if (signal?.aborted) throw uploadCancelled();
    const bytes = new Uint8Array(
      await blob.slice(offset, Math.min(blob.size, offset + HASH_CHUNK_BYTES)).arrayBuffer(),
    );
    if (signal?.aborted) throw uploadCancelled();
    digest.update(bytes);
    const nextEnd = Math.min(blob.size, offset + bytes.byteLength);
    onProgress?.(Math.round((nextEnd / blob.size) * 100));
    if (nextEnd < blob.size) {
      await yieldToEventLoop(signal);
    }
  }
  return { contentHash: lowercaseHex(digest.digest()) };
}

/** @testonly */
export async function sha256Blob(
  blob: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return (await sha256BlobWithPartStates(blob, onProgress, signal)).contentHash;
}

export async function prepareMessageAttachmentUpload(input: {
  file: File;
  token: string;
  visibilityScopeId: string;
  mimeType: string;
  /** Optional precomputed hash + part checkpoints (avoids hashing Page media twice). */
  precomputedHash?: PreparedBlobHash;
  onProgress?: (progress: number) => void;
  /**
   * Handed the request once it can actually be aborted. Return false to say the
   * upload was already cancelled and must not be sent — `abort()` on a request
   * that has not been sent yet is a no-op, so a late cancel could not stop it.
   */
  onRequest?: (request: XMLHttpRequest) => boolean | void;
  /** Cancels hashing, control hops, active transfers, and retry backoffs immediately. */
  signal?: AbortSignal;
  /** Overridden by tests; defaults to `UPLOAD_CONTROL_DEADLINE_MS`. */
  controlDeadlineMs?: number;
  /** Overridden by tests; defaults to `UPLOAD_STALL_DEADLINE_MS`. */
  stallDeadlineMs?: number;
  /** Overridden by tests; defaults to `xmatrixRetryDelayMs`. */
  retryDelayMs?: RetryDelayFn;
}): Promise<PreparedMessageAttachmentUpload> {
  if (input.signal?.aborted) throw uploadCancelled();
  const hashResult = input.precomputedHash ?? await sha256BlobWithPartStates(
    input.file,
    (progress) => {
      input.onProgress?.(Math.max(1, Math.min(8, Math.round(progress * 0.08))));
    },
    input.signal,
  );
  const contentHash = hashResult.contentHash;
  if (input.signal?.aborted) throw uploadCancelled();
  const intentId = randomId();
  const paths = relayV2BlobUploadPaths(intentId, input.visibilityScopeId);
  let partBytes: number | undefined;
  const intentBody = JSON.stringify({
    requestId: randomId(),
    intentId,
    visibilityScopeId: input.visibilityScopeId,
    contentHash,
    encodedSize: input.file.size,
    expiresAt: new Date(Date.now() + UPLOAD_INTENT_TTL_MS).toISOString(),
  });
  const admitted = await replayControlJson({
    path: RELAY_V2_BLOB_UPLOAD_INTENT_PATH,
    token: input.token,
    body: intentBody,
    fallback: "Failed to create attachment upload",
    what: "Creating the attachment upload",
    deadlineMs: input.controlDeadlineMs ?? UPLOAD_CONTROL_DEADLINE_MS,
    retryDelayMs: input.retryDelayMs,
    signal: input.signal,
  });
  const upload = (admitted.upload && typeof admitted.upload === "object" ? admitted.upload : {}) as {
    finalPath?: unknown; partBytes?: unknown; alreadyUploaded?: unknown;
  };
  if (upload.finalPath !== paths.single) {
    throw new Error("Attachment upload authority returned an invalid path");
  }
  if (Number.isSafeInteger(upload.partBytes) && (upload.partBytes as number) > 0) {
    partBytes = upload.partBytes as number;
  }

  if (upload.alreadyUploaded === true) {
    input.onProgress?.(100);
    return {
      attachmentId: randomId(),
      intentId,
      visibilityScopeId: input.visibilityScopeId,
      objectKey: `objects/${contentHash}`,
      contentHash,
      encodedBytes: input.file.size,
      mimeType: input.mimeType,
      name: input.file.name || "attachment",
    };
  }

  /** One PUT of `body`, reporting bytes transferred via `onChunkProgress`. */
  const put = (
    url: string,
    headers: Record<string, string>,
    body: Blob,
    onChunkProgress: (loadedBytes: number) => void,
    requestSignal?: AbortSignal,
  ) =>
    new Promise<void>((resolve, reject) => {
    const activeSignal = requestSignal ?? input.signal;
    if (activeSignal?.aborted) {
      reject(uploadCancelled());
      return;
    }
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Authorization", `Bearer ${input.token}`);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.setRequestHeader("content-type", input.mimeType);
    request.setRequestHeader(RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER, contentHash);
    // Rearmed only by real byte advancement, so a transfer that stops moving is
    // treated as hung even while it keeps emitting progress events. `stalled`
    // separates that from a caller `abort()`, which also fires `onabort`.
    const stallMs = input.stallDeadlineMs ?? UPLOAD_STALL_DEADLINE_MS;
    let stalled = false;
    // Only real byte advancement counts. A stream that keeps emitting progress
    // events with an unchanged `loaded` is stalled, and rearming on those would
    // let it stay "uploading" forever — the very hang being bounded.
    let lastLoaded = -1;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const onCallerAbort = () => {
      stalled = false;
      clearStall();
      request.abort();
    };
    const clearStall = () => {
      if (stallTimer !== undefined) clearTimeout(stallTimer);
      stallTimer = undefined;
    };
    const cleanup = () => {
      clearStall();
      activeSignal?.removeEventListener("abort", onCallerAbort);
    };
    const armStall = () => {
      clearStall();
      stallTimer = setTimeout(() => {
        stalled = true;
        request.abort();
      }, stallMs);
    };
    request.upload.onprogress = (event) => {
      // `loaded` is judged on its own; a missing `total` only costs the percentage.
      if (typeof event.loaded === "number" && event.loaded > lastLoaded) {
        lastLoaded = event.loaded;
        armStall();
      }
      if (!event.lengthComputable || event.total <= 0) return;
      onChunkProgress((event.loaded / event.total) * body.size);
    };
    request.onload = () => {
      cleanup();
      let payload: unknown = {};
      try {
        payload = request.responseText ? JSON.parse(request.responseText) : {};
      } catch {
        reject(new Error("Attachment upload response was invalid"));
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(errorFromPayload(payload, "Failed to upload attachment", request.status));
        return;
      }
      resolve();
    };
    request.onerror = () => {
      cleanup();
      reject(activeSignal?.aborted ? uploadCancelled() : transferLost("Failed to upload attachment", "network_error"));
    };
    request.onabort = () => {
      cleanup();
      reject(stalled && !activeSignal?.aborted ? transferLost("Attachment upload stalled", "upload_stalled") : uploadCancelled());
    };
    // Registered only now: before `open` and the abort handler there is nothing
    // an abort could act on, and the send below would have gone out anyway.
    if (activeSignal?.aborted || input.onRequest?.(request) === false) {
      cleanup();
      reject(uploadCancelled());
      return;
    }
    activeSignal?.addEventListener("abort", onCallerAbort, { once: true });
    // Armed before `send` as well: a connection that never emits a single
    // progress event is exactly the hang this bounds. A synchronous throw from
    // `send` must still disarm it, or the watchdog outlives the request.
    armStall();
    try {
      request.send(body);
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("Failed to upload attachment"));
    }
  });
  // The body goes to the Hub straight when this page may ask it directly: the Web's Worker reads a whole request
  // into memory before answering it, so through the Web the browser sees no progress while the Worker re-sends
  // the file, and a large one stalls out. The Hub streams it into storage as it arrives. A token or client the
  // Hub does not take from here, or no answer across origins before direct is confirmed, sends it through the Web.
  let direct = directHubRequest(input.token);
  let directConfirmed = false;
  const send = async (
    path: string,
    body: Blob,
    onChunkProgress: (loadedBytes: number) => void,
    extraHeaders?: Record<string, string>,
    requestSignal?: AbortSignal,
  ) => {
    if (direct) {
      try {
        await put(
          `${direct.origin}${path}`,
          extraHeaders ? { ...direct.headers, ...extraHeaders } : direct.headers,
          body,
          onChunkProgress,
          requestSignal,
        );
        directConfirmed = true;
        return;
      } catch (error) {
        const isAuthOrUpgrade = error instanceof XMatrixApiError && (error.status === 401 || error.status === 426);
        const isUnconfirmedCors = !directConfirmed && error instanceof XMatrixApiError && error.code === "network_error";
        if (!isAuthOrUpgrade && !isUnconfirmedCors) throw error;
        direct = null;
      }
    }
    await put(webProxyPath(path), extraHeaders ?? {}, body, onChunkProgress, requestSignal);
  };

  if (partBytes === undefined || input.file.size <= partBytes) {
    await send(paths.single, input.file, (loadedBytes) => {
      input.onProgress?.(
        Math.max(8, Math.min(99, 8 + Math.round((loadedBytes / input.file.size) * 91))),
      );
    });
  } else {
    await uploadInParts({ ...input, paths, partBytes, hashResult, send });
  }

  input.onProgress?.(100);
  return {
    attachmentId: randomId(),
    intentId,
    visibilityScopeId: input.visibilityScopeId,
    objectKey: `objects/${contentHash}`,
    contentHash,
    encodedBytes: input.file.size,
    mimeType: input.mimeType,
    name: input.file.name || "attachment",
  };
}

/**
 * Sends a file larger than one request in parts, from wherever the Hub says
 * the upload stands: a part it already holds is not sent again, and a part
 * that fails transiently is sent again on its own. When both the Hub and the
 * client's single-pass SHA-256 checkpoints agree on `partBytes`, parts upload
 * concurrently (`MULTIPART_UPLOAD_CONCURRENCY` in flight) and the Hub proves
 * the full SHA-256 induction chain before publishing.
 */
async function uploadInParts(input: {
  file: File;
  token: string;
  paths: ReturnType<typeof relayV2BlobUploadPaths>;
  partBytes: number;
  hashResult: PreparedBlobHash;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
  controlDeadlineMs?: number;
  retryDelayMs?: RetryDelayFn;
  send: (
    path: string,
    body: Blob,
    onChunkProgress: (loadedBytes: number) => void,
    extraHeaders?: Record<string, string>,
    requestSignal?: AbortSignal,
  ) => Promise<void>;
}): Promise<void> {
  if (input.signal?.aborted) throw uploadCancelled();
  const controlMs = input.controlDeadlineMs ?? UPLOAD_CONTROL_DEADLINE_MS;
  const status = await replayControlJson({
    path: input.paths.multipart,
    token: input.token,
    fallback: "Failed to start the attachment upload",
    what: "Start the attachment upload",
    deadlineMs: controlMs,
    retryDelayMs: input.retryDelayMs,
    signal: input.signal,
  });
  if (status.complete === true) return;
  const partBytes = status.partBytes;
  const partCount = relayV2BlobPartCount(input.file.size, input.partBytes);
  if (partBytes !== input.partBytes || status.partCount !== partCount ||
      !Number.isSafeInteger(status.uploadedParts) || (status.uploadedParts as number) < 0) {
    throw new Error("Attachment upload authority returned an invalid multipart upload");
  }

  const uploadedSet = new Set<number>();
  if (Array.isArray(status.uploadedPartNumbers)) {
    for (const num of status.uploadedPartNumbers) {
      if (Number.isSafeInteger(num) && num >= 1 && num <= partCount) uploadedSet.add(num);
    }
  } else {
    for (let part = 1; part <= (status.uploadedParts as number); part += 1) uploadedSet.add(part);
  }

  const partSizeOf = (part: number) => {
    const offset = (part - 1) * partBytes;
    return Math.min(input.file.size, offset + partBytes) - offset;
  };

  let completedBytes = 0;
  for (const part of uploadedSet) completedBytes += partSizeOf(part);
  const inFlightBytes = new Map<number, number>();
  let maxReportedPercent = 8;
  const reportAggregateProgress = () => {
    let activeBytes = 0;
    for (const loaded of inFlightBytes.values()) activeBytes += loaded;
    const totalSent = Math.min(input.file.size, completedBytes + activeBytes);
    const percent = Math.max(8, Math.min(99, 8 + Math.round((totalSent / input.file.size) * 91)));
    if (percent > maxReportedPercent) {
      maxReportedPercent = percent;
      input.onProgress?.(percent);
    }
  };

  const canParallel =
    status.parallelParts === true &&
    input.hashResult.partBytes === partBytes &&
    Array.isArray(input.hashResult.partStates) &&
    input.hashResult.partStates.length === partCount - 1;

  if (canParallel) {
    const partStates = input.hashResult.partStates!;
    const pendingParts: number[] = [];
    for (let part = 1; part <= partCount; part += 1) {
      if (!uploadedSet.has(part)) pendingParts.push(part);
    }
    const batchController = new AbortController();
    const onParentAbort = () => batchController.abort(uploadCancelled());
    if (input.signal?.aborted) {
      onParentAbort();
    } else {
      input.signal?.addEventListener("abort", onParentAbort, { once: true });
    }
    let cursor = 0;
    const worker = async () => {
      while (cursor < pendingParts.length) {
        if (batchController.signal.aborted) throw uploadCancelled();
        const part = pendingParts[cursor++]!;
        const offset = (part - 1) * partBytes;
        const body = input.file.slice(offset, Math.min(input.file.size, offset + partBytes));
        const inState = part === 1 ? SHA256_INITIAL_STATE : partStates[part - 2]!;
        const headers = { [RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER]: inState };
        await retryTransient(
          () => {
            inFlightBytes.set(part, 0);
            return input.send(
              input.paths.part(part),
              body,
              (loadedBytes) => {
                inFlightBytes.set(part, loadedBytes);
                reportAggregateProgress();
              },
              headers,
              batchController.signal,
            );
          },
          (failures, error) => failures + 1 < PART_ATTEMPTS && isTransientFailure(error),
          input.retryDelayMs,
          batchController.signal,
        );
        inFlightBytes.delete(part);
        completedBytes += body.size;
        reportAggregateProgress();
      }
    };
    try {
      const workerCount = Math.min(MULTIPART_UPLOAD_CONCURRENCY, pendingParts.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    } catch (error) {
      batchController.abort(error);
      throw input.signal?.aborted ? uploadCancelled() : error;
    } finally {
      input.signal?.removeEventListener("abort", onParentAbort);
    }
  } else {
    for (let part = (status.uploadedParts as number) + 1; part <= partCount; part += 1) {
      if (input.signal?.aborted) throw uploadCancelled();
      const offset = (part - 1) * partBytes;
      const body = input.file.slice(offset, Math.min(input.file.size, offset + partBytes));
      await retryTransient(
        () => {
          inFlightBytes.set(part, 0);
          return input.send(input.paths.part(part), body, (loadedBytes) => {
            inFlightBytes.set(part, loadedBytes);
            reportAggregateProgress();
          });
        },
        (failures, error) => failures + 1 < PART_ATTEMPTS && isTransientFailure(error),
        input.retryDelayMs,
        input.signal,
      );
      inFlightBytes.delete(part);
      completedBytes += body.size;
      reportAggregateProgress();
    }
  }

  await replayControlJson({
    path: input.paths.complete,
    token: input.token,
    fallback: "Failed to finish the attachment upload",
    what: "Finish the attachment upload",
    deadlineMs: Math.max(controlMs, MULTIPART_COMPLETE_DEADLINE_MS),
    retryDelayMs: input.retryDelayMs,
    signal: input.signal,
  });
}

export async function commitMessageAttachmentRefs(input: {
  token: string;
  messageId: string;
  /**
   * Who can see the files: the message's Channel scope. It is set here, not at
   * upload — an upload only makes the object exist in its Space.
   */
  visibilityScopeId: string;
  attachments: readonly PreparedMessageAttachmentUpload[];
  /** Overridden by tests; defaults to `UPLOAD_CONTROL_DEADLINE_MS`. */
  controlDeadlineMs?: number;
  /** Overridden by tests; defaults to `xmatrixRetryDelayMs`. */
  retryDelayMs?: RetryDelayFn;
}): Promise<MessageAttachmentBinding[]> {
  const committed = await Promise.all(input.attachments.map(async (attachment) => {
    const { refId } = await commitBlobRef({
      token: input.token, intentId: attachment.intentId, refId: attachment.attachmentId,
      ownerKind: "message_attachment", ownerId: input.messageId, visibilityScopeId: input.visibilityScopeId,
      controlDeadlineMs: input.controlDeadlineMs, retryDelayMs: input.retryDelayMs,
    });
    // The owner already holds these bytes under one ref. Keep that id; a second
    // slot with the same bytes is the same attachment.
    return { ...attachment, attachmentId: refId };
  }));
  const seen = new Set<string>();
  return committed.filter((attachment) => {
    if (seen.has(attachment.attachmentId)) return false;
    seen.add(attachment.attachmentId);
    return true;
  });
}

/** Makes an uploaded object part of what its owner holds, visible in `visibilityScopeId`. */
export async function commitBlobRef(input: {
  token: string;
  intentId: string;
  refId: string;
  ownerKind: string;
  ownerId: string;
  visibilityScopeId: string;
  controlDeadlineMs?: number;
  retryDelayMs?: RetryDelayFn;
}): Promise<{ refId: string }> {
  const body = JSON.stringify({
    requestId: randomId(),
    intentId: input.intentId,
    refId: input.refId,
    ownerKind: input.ownerKind,
    ownerId: input.ownerId,
    visibilityScopeId: input.visibilityScopeId,
  });
  const committed = await replayControlJson({
    path: RELAY_V2_BLOB_REF_PATH,
    token: input.token,
    body,
    fallback: "Failed to commit attachment",
    what: "Committing the attachment",
    deadlineMs: input.controlDeadlineMs ?? UPLOAD_CONTROL_DEADLINE_MS,
    retryDelayMs: input.retryDelayMs,
  });
  const refId = typeof committed.refId === "string" && committed.refId.length > 0
    ? committed.refId : input.refId;
  return { refId };
}
