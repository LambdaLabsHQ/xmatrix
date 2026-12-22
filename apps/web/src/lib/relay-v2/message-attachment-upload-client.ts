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
const MULTIPART_UPLOAD_CONCURRENCY = 4;

/** Deadline for each JSON control hop bracketing an upload. */
export const UPLOAD_CONTROL_DEADLINE_MS = 15_000;
/** Stall watchdog rearmed only when `loaded` strictly advances. */
export const UPLOAD_STALL_DEADLINE_MS = 30_000;
const MULTIPART_COMPLETE_DEADLINE_MS = 60_000;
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

export interface MessageAttachmentBinding extends PreparedMessageAttachmentUpload {
  presentationResidual?: Readonly<Record<string, boolean | null | number | string>>;
}

type RetryDelayFn = (failures: number, error: unknown) => number;

function webProxyPath(hubPath: string): string {
  if (!hubPath.startsWith("/api/")) throw new TypeError("Hub API path is invalid");
  return `/api/xmatrix/${hubPath.slice("/api/".length)}`;
}

const randomId = (): string => crypto.randomUUID();
const uploadCancelled = (): DOMException => new DOMException("Upload cancelled", "AbortError");
const transferLost = (message: string, code: string): XMatrixApiError =>
  new XMatrixApiError({ message, status: 0, code, retryable: true });

function errorFromPayload(payload: unknown, fallback: string, status: number): XMatrixApiError {
  const body = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  return new XMatrixApiError({
    message: typeof body.error === "string" ? body.error : fallback,
    status,
    code: typeof body.code === "string" ? body.code : undefined,
    retryable: typeof body.retryable === "boolean" ? body.retryable : status === 502 || status === 503 || status === 504,
  });
}

function deadlineError(error: unknown, what: string): Error {
  if (error instanceof DOMException && error.name === "AbortError") return uploadCancelled();
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new DOMException(`${what} timed out`, "TimeoutError");
  }
  return error instanceof Error ? error : new Error(`${what} failed`);
}

function sleepAbortable(ms: number, signal?: AbortSignal, abortError?: () => unknown): Promise<void> {
  const reason = () => (abortError ? abortError() : signal?.reason);
  if (signal?.aborted) return Promise.reject(reason());
  return new Promise<void>((resolve, reject) => {
    const wake = () => {
      clearTimeout(timer);
      reject(reason());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", wake);
      resolve();
    }, Math.max(0, ms));
    signal?.addEventListener("abort", wake, { once: true });
  });
}

async function jsonResponse(
  response: Response,
  fallback: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = await response.json() as Record<string, unknown>;
  } catch (error) {
    // Do not swallow a deadline abort when an aborted body fails to parse.
    if (signal?.aborted) throw signal.reason ?? error;
    payload = {};
  }
  if (!response.ok) throw errorFromPayload(payload, fallback, response.status);
  return payload;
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
      const delay = retryDelayMs(failures, error);
      if (delay > 0) await sleepAbortable(delay, signal);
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
  const controller = new AbortController();
  const onCallerAbort = () => {
    clearTimeout(timer);
    controller.abort(uploadCancelled());
  };
  const timer = setTimeout(
    () => controller.abort(new DOMException("Request exceeded its deadline", "TimeoutError")),
    deadlineMs,
  );
  callerSignal?.addEventListener("abort", onCallerAbort, { once: true });
  try {
    return await run(controller.signal);
  } catch (error) {
    throw deadlineError(error, what);
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener("abort", onCallerAbort);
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
  const baseHeaders = {
    Authorization: `Bearer ${input.token}`,
    ...(input.body ? { "content-type": "application/json" } : {}),
  };
  const bodyOpt = input.body ? { body: input.body } : {};

  return withControlDeadline(
    input.deadlineMs,
    input.what,
    (signal) =>
      retryTransient(
        async () => {
          if (direct) {
            try {
              const response = await xmatrixRawResponse(`${direct.origin}${input.path}`, {
                method: "POST",
                headers: { ...baseHeaders, ...direct.headers },
                ...bodyOpt,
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
              headers: baseHeaders,
              ...bodyOpt,
              cache: "no-store",
              signal,
            }),
            input.fallback,
            signal,
          );
        },
        shouldRetryXMatrixQuery,
        input.retryDelayMs,
        signal,
      ),
    input.signal,
  );
}

/**
 * Computes a blob's lowercase SHA-256 digest and — whenever the blob exceeds
 * one upload part — captures the intermediate 32-byte SHA-256 chaining state
 * at every canonical part boundary in the exact same pass.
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
    }
  }

  const resumable = needsPartStates ? new ResumableSha256() : null;
  const plain = resumable ? null : sha256.create();
  const partStates: string[] = [];
  let nextBoundary = partBytes;
  for (let offset = 0; offset < blob.size; ) {
    if (signal?.aborted) throw uploadCancelled();
    const end = Math.min(blob.size, offset + HASH_CHUNK_BYTES, resumable ? nextBoundary : blob.size);
    const bytes = new Uint8Array(await blob.slice(offset, end).arrayBuffer());
    if (signal?.aborted) throw uploadCancelled();
    if (resumable) resumable.update(bytes);
    else plain!.update(bytes);
    offset = end;
    if (resumable && offset === nextBoundary && offset < blob.size) {
      partStates.push(resumable.save());
      nextBoundary += partBytes;
    }
    onProgress?.(Math.round((offset / blob.size) * 100));
    if (offset < blob.size) await sleepAbortable(0, signal, uploadCancelled);
  }
  return resumable
    ? { contentHash: resumable.digest(), partBytes, partStates }
    : { contentHash: lowercaseHex(plain!.digest()) };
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
  precomputedHash?: PreparedBlobHash;
  onProgress?: (progress: number) => void;
  onRequest?: (request: XMLHttpRequest) => boolean | void;
  signal?: AbortSignal;
  controlDeadlineMs?: number;
  stallDeadlineMs?: number;
  retryDelayMs?: RetryDelayFn;
}): Promise<PreparedMessageAttachmentUpload> {
  if (input.signal?.aborted) throw uploadCancelled();
  const hashResult = input.precomputedHash ?? await sha256BlobWithPartStates(
    input.file,
    (progress) => input.onProgress?.(Math.max(1, Math.min(8, Math.round(progress * 0.08)))),
    input.signal,
  );
  const { contentHash } = hashResult;
  if (input.signal?.aborted) throw uploadCancelled();

  const intentId = randomId();
  const paths = relayV2BlobUploadPaths(intentId, input.visibilityScopeId);
  const admitted = await replayControlJson({
    path: RELAY_V2_BLOB_UPLOAD_INTENT_PATH,
    token: input.token,
    body: JSON.stringify({
      requestId: randomId(),
      intentId,
      visibilityScopeId: input.visibilityScopeId,
      contentHash,
      encodedSize: input.file.size,
      expiresAt: new Date(Date.now() + UPLOAD_INTENT_TTL_MS).toISOString(),
    }),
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
  const partBytes = Number.isSafeInteger(upload.partBytes) && (upload.partBytes as number) > 0
    ? (upload.partBytes as number)
    : undefined;

  const finalizeResult = (): PreparedMessageAttachmentUpload => {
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
  };

  if (upload.alreadyUploaded === true) return finalizeResult();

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
      const stallMs = input.stallDeadlineMs ?? UPLOAD_STALL_DEADLINE_MS;
      let stalled = false;
      let lastLoaded = -1;
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const clearStall = () => {
        if (stallTimer !== undefined) clearTimeout(stallTimer);
        stallTimer = undefined;
      };
      const onCallerAbort = () => {
        stalled = false;
        clearStall();
        request.abort();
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
        if (typeof event.loaded === "number" && event.loaded > lastLoaded) {
          lastLoaded = event.loaded;
          armStall();
        }
        if (event.lengthComputable && event.total > 0) {
          onChunkProgress((event.loaded / event.total) * body.size);
        }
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
      if (activeSignal?.aborted || input.onRequest?.(request) === false) {
        cleanup();
        reject(uploadCancelled());
        return;
      }
      activeSignal?.addEventListener("abort", onCallerAbort, { once: true });
      armStall();
      try {
        request.send(body);
      } catch (error) {
        cleanup();
        reject(error instanceof Error ? error : new Error("Failed to upload attachment"));
      }
    });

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
      input.onProgress?.(Math.max(8, Math.min(99, 8 + Math.round((loadedBytes / input.file.size) * 91))));
    });
  } else {
    await uploadInParts({ ...input, paths, partBytes, hashResult, send });
  }

  return finalizeResult();
}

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
  if (
    partBytes !== input.partBytes
    || status.partCount !== partCount
    || !Number.isSafeInteger(status.uploadedParts)
    || (status.uploadedParts as number) < 0
  ) {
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

  let completedBytes = 0;
  for (const part of uploadedSet) {
    const offset = (part - 1) * partBytes;
    completedBytes += Math.min(input.file.size, offset + partBytes) - offset;
  }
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

  const pendingParts: number[] = [];
  const startPart = canParallel ? 1 : (status.uploadedParts as number) + 1;
  for (let part = startPart; part <= partCount; part += 1) {
    if (!canParallel || !uploadedSet.has(part)) pendingParts.push(part);
  }

  const batchController = new AbortController();
  const onParentAbort = () => batchController.abort(uploadCancelled());
  if (input.signal?.aborted) onParentAbort();
  else input.signal?.addEventListener("abort", onParentAbort, { once: true });

  const partStates = canParallel ? input.hashResult.partStates! : null;
  const activeSignal = canParallel ? batchController.signal : input.signal;
  let cursor = 0;
  const worker = async () => {
    while (cursor < pendingParts.length) {
      if (activeSignal?.aborted) throw uploadCancelled();
      const part = pendingParts[cursor++]!;
      const offset = (part - 1) * partBytes;
      const body = input.file.slice(offset, Math.min(input.file.size, offset + partBytes));
      const headers = partStates
        ? { [RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER]: part === 1 ? SHA256_INITIAL_STATE : partStates[part - 2]! }
        : undefined;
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
            canParallel ? batchController.signal : undefined,
          );
        },
        (failures, error) => failures + 1 < PART_ATTEMPTS && isTransientFailure(error),
        input.retryDelayMs,
        activeSignal,
      );
      inFlightBytes.delete(part);
      completedBytes += body.size;
      reportAggregateProgress();
    }
  };

  try {
    const workerCount = canParallel ? Math.min(MULTIPART_UPLOAD_CONCURRENCY, pendingParts.length) : 1;
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } catch (error) {
    batchController.abort(error);
    throw input.signal?.aborted ? uploadCancelled() : error;
  } finally {
    input.signal?.removeEventListener("abort", onParentAbort);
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
  visibilityScopeId: string;
  attachments: readonly PreparedMessageAttachmentUpload[];
  controlDeadlineMs?: number;
  retryDelayMs?: RetryDelayFn;
}): Promise<MessageAttachmentBinding[]> {
  const committed = await Promise.all(input.attachments.map(async (attachment) => {
    const { refId } = await commitBlobRef({
      token: input.token,
      intentId: attachment.intentId,
      refId: attachment.attachmentId,
      ownerKind: "message_attachment",
      ownerId: input.messageId,
      visibilityScopeId: input.visibilityScopeId,
      controlDeadlineMs: input.controlDeadlineMs,
      retryDelayMs: input.retryDelayMs,
    });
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
  const committed = await replayControlJson({
    path: RELAY_V2_BLOB_REF_PATH,
    token: input.token,
    body: JSON.stringify({
      requestId: randomId(),
      intentId: input.intentId,
      refId: input.refId,
      ownerKind: input.ownerKind,
      ownerId: input.ownerId,
      visibilityScopeId: input.visibilityScopeId,
    }),
    fallback: "Failed to commit attachment",
    what: "Committing the attachment",
    deadlineMs: input.controlDeadlineMs ?? UPLOAD_CONTROL_DEADLINE_MS,
    retryDelayMs: input.retryDelayMs,
  });
  const refId = typeof committed.refId === "string" && committed.refId.length > 0
    ? committed.refId
    : input.refId;
  return { refId };
}
