import { xmatrixRawResponse } from "../query/api-client";
import { getDesktopBridge } from "../desktop/bridge";
import { directHubRequest } from "../query/hub-read";
import {
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH,
  type RelayV2MessageAttachmentDescriptor,
  type RelayV2MessageAttachmentStreamTicket,
} from "@xmatrix/protocol/relay-v2/message-attachment";

/** One attachment's bytes, read through the Hub or from this browser's media cache. */
export interface ProductMessageAttachmentResult {
  kind: "message_attachment_ready";
  attachment: RelayV2MessageAttachmentDescriptor;
  body: Blob;
  source: "network" | "cache";
  retained: boolean;
}

/** One attachment's short-lived signed stream URL for native Range playback/download. */
export interface ProductMessageAttachmentStreamResult {
  kind: "message_attachment_stream";
  attachment: RelayV2MessageAttachmentDescriptor;
  url: string;
  expiresAt: number;
}

/** Browser-facing proxy paths (hub paths are /api/relay-v2/... without the /xmatrix segment). */
const WEB_PRODUCT_MEDIA_PATH =
  "/api/xmatrix/relay-v2/message-attachments/product-media";
const WEB_PRODUCT_MEDIA_STREAM_TICKET_PATH =
  "/api/xmatrix/relay-v2/message-attachments/product-media/stream-ticket";
const WEB_PRODUCT_MEDIA_STREAM_PATH =
  "/api/xmatrix/relay-v2/message-attachments/product-media/stream";
const PRODUCT_MEDIA_CACHE_NAME = "xmatrix-product-media-v1";
/**
 * The largest body kept in Cache Storage. Attachments have no size ceiling;
 * a copy of a larger one would take the origin's storage quota for one file,
 * and writing it doubles the read, so it is read again from the Hub instead.
 */
export const PRODUCT_MEDIA_CACHE_MAX_BYTES = 64 * 1024 * 1024;
const MOBILE_PRODUCT_MEDIA_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const PRODUCT_MEDIA_CACHE_MAX_ENTRIES = 160;
const MOBILE_PRODUCT_MEDIA_CACHE_MAX_ENTRIES = 60;
/** Parallel ranged download settings: 4 MiB chunks across 4 concurrent HTTP Range streams. */
const PRODUCT_MEDIA_PARALLEL_RANGE_BYTES = 4 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_CONCURRENCY = 4;
const PRODUCT_MEDIA_PARALLEL_ATTEMPTS = 3;
const PRODUCT_MEDIA_PARALLEL_MAX_DESKTOP_BYTES = 128 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_MAX_MOBILE_BYTES = 48 * 1024 * 1024;

function isCoarseMobileCacheClient(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
}

function parallelDownloadMaxBytes(): number {
  return isCoarseMobileCacheClient()
    ? PRODUCT_MEDIA_PARALLEL_MAX_MOBILE_BYTES
    : PRODUCT_MEDIA_PARALLEL_MAX_DESKTOP_BYTES;
}

/** Bytes of one attachment received so far; `total` is null when the response does not say. */
export type ProductMessageAttachmentProgress = (received: number, total: number | null) => void;

export interface ProductMessageAttachmentCache {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete?(request: string | Request): Promise<void | boolean>;
  keys?(): Promise<readonly Request[]>;
}

/**
 * Product UX media read-through companion to Authority channel-history.
 * Loads one attachment directly from the Hub (falling back to the Web proxy)
 * after the hub rechecks channel ACL and streams the content-addressed object —
 * no Local Replica lease required.
 *
 * Playable media (video/audio) and direct file downloads use `requestMediaStreamUrl`
 * to mint a short-lived signed stream URL that supports native HTTP `Range`
 * (`206 Partial Content`) seeking and progressive playback straight from the Hub.
 *
 * Successful blob reads up to `PRODUCT_MEDIA_CACHE_MAX_BYTES` are retained in
 * Cache Storage (or an injected cache) so later views of the same attachment
 * do not re-download through the Hub.
 */
export class ProductMessageAttachmentMediaClient {
  private readonly fetchImpl: typeof fetch;
  private readonly cache: ProductMessageAttachmentCache | null;
  private readonly directHub: typeof directHubRequest;

  constructor(
    // The transport classifies a dropped connection like every other read.
    fetchImpl: typeof fetch = xmatrixRawResponse,
    cache: ProductMessageAttachmentCache | null | undefined = undefined,
    directHub: typeof directHubRequest = directHubRequest,
  ) {
    this.fetchImpl = fetchImpl;
    this.cache = cache === undefined ? browserProductMediaCache() : cache;
    this.directHub = directHub;
  }

  private async postDirectOrProxy(input: {
    accessToken: string;
    hubPath: string;
    webPath: string;
    body: unknown;
  }): Promise<{ response: Response; directOrigin: string | null }> {
    const serialized = JSON.stringify(input.body);
    const direct = this.directHub(input.accessToken);
    if (direct) {
      try {
        const response = await this.fetchImpl(`${direct.origin}${input.hubPath}`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${input.accessToken}`,
            "content-type": "application/json",
            ...direct.headers,
          },
          body: serialized,
          credentials: "omit",
          // Default cache mode lets Chrome reuse its CORS preflight cache;
          // the Hub still marks every product-media response `private, no-store`.
          cache: "default",
        });
        if (response.status !== 401 && response.status !== 426) {
          return { response, directOrigin: direct.origin };
        }
      } catch {
        // Fall back through the Web proxy when direct Hub access is blocked.
      }
    }
    const response = await this.fetchImpl(input.webPath, {
      method: "POST",
      headers: {
        authorization: `Bearer ${input.accessToken}`,
        "content-type": "application/json",
      },
      body: serialized,
      cache: "no-store",
    });
    return { response, directOrigin: null };
  }

  async requestMediaStreamUrl(
    accessToken: string,
    messageAttachment: { channelId: string; messageId: string; attachmentId: string },
  ): Promise<ProductMessageAttachmentStreamResult> {
    const { response, directOrigin } = await this.postDirectOrProxy({
      accessToken,
      hubPath: RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH,
      webPath: WEB_PRODUCT_MEDIA_STREAM_TICKET_PATH,
      body: messageAttachment,
    });
    if (!response.ok) {
      throw await errorFromProductMediaResponse(response);
    }
    const payload = await response.json() as Partial<RelayV2MessageAttachmentStreamTicket>;
    const ticket = typeof payload.ticket === "string" ? payload.ticket.trim() : "";
    const expiresAt = typeof payload.expiresAt === "string" ? Date.parse(payload.expiresAt) : NaN;
    const attachment = payload.attachment;
    if (
      !ticket ||
      !Number.isFinite(expiresAt) ||
      !attachment ||
      typeof attachment.id !== "string" ||
      typeof attachment.mimeType !== "string" ||
      !Number.isSafeInteger(attachment.size) ||
      attachment.size < 1
    ) {
      throw new Error("Message attachment stream ticket response is incomplete");
    }
    // WKWebView can treat a cross-origin <a download> as external navigation.
    // Keep signed media on the app origin so WKDownload receives the tap.
    // The Web proxy forwards Range and Content-Disposition without buffering.
    const bridge = getDesktopBridge();
    const ios = bridge?.client === "ios" || bridge?.platform === "ios";
    const base = directOrigin && !ios
      ? `${directOrigin}${RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH}`
      : WEB_PRODUCT_MEDIA_STREAM_PATH;
    return {
      kind: "message_attachment_stream",
      attachment,
      url: `${base}?ticket=${encodeURIComponent(ticket)}`,
      expiresAt,
    };
  }

  /**
   * Downloads a signed stream URL across up to `PRODUCT_MEDIA_PARALLEL_CONCURRENCY`
   * concurrent HTTP Range requests (4 MiB chunks) to saturate high-RTT and mobile
   * downlinks. Returns the assembled Blob matching `expectedSize`, or throws if
   * the endpoint does not support 206 partial content.
   */
  async downloadStreamUrlInParallel(input: {
    url: string;
    expectedSize: number;
    mimeType: string;
    chunkBytes?: number;
    concurrency?: number;
    onProgress?: ProductMessageAttachmentProgress;
    signal?: AbortSignal;
  }): Promise<Blob> {
    const chunkBytes = Math.max(1, Math.floor(input.chunkBytes ?? PRODUCT_MEDIA_PARALLEL_RANGE_BYTES));
    const total = input.expectedSize;
    if (!Number.isSafeInteger(total) || total < 1) {
      throw new Error("Message attachment size is invalid for ranged download");
    }
    const ranges: Array<{ index: number; start: number; end: number; expected: number }> = [];
    for (let start = 0, index = 0; start < total; start += chunkBytes, index += 1) {
      const end = Math.min(total - 1, start + chunkBytes - 1);
      ranges.push({ index, start, end, expected: end - start + 1 });
    }
    const results = Array.from<Uint8Array<ArrayBuffer>>({ length: ranges.length });
    const inFlightLoaded = new Map<number, number>();
    let completedBytes = 0;
    const reportProgress = () => {
      if (!input.onProgress) return;
      let active = 0;
      for (const loaded of inFlightLoaded.values()) active += loaded;
      input.onProgress(Math.min(total, completedBytes + active), total);
    };
    reportProgress();

    const isDirect = /^https?:\/\//iu.test(input.url);
    const batchController = new AbortController();
    const onAbort = () => batchController.abort(input.signal?.reason);
    if (input.signal?.aborted) onAbort();
    else input.signal?.addEventListener("abort", onAbort, { once: true });

    let cursor = 0;
    const worker = async () => {
      while (cursor < ranges.length) {
        if (batchController.signal.aborted) {
          throw new DOMException("Download cancelled", "AbortError");
        }
        const slice = ranges[cursor++]!;
        let lastError: unknown;
        for (let attempt = 1; attempt <= PRODUCT_MEDIA_PARALLEL_ATTEMPTS; attempt += 1) {
          try {
            inFlightLoaded.set(slice.index, 0);
            const response = await this.fetchImpl(input.url, {
              method: "GET",
              headers: { range: `bytes=${slice.start}-${slice.end}` },
              ...(isDirect ? { credentials: "omit" as const, cache: "default" as const } : {}),
              signal: batchController.signal,
            });
            if (response.status !== 206 && !(ranges.length === 1 && response.status === 200)) {
              const err = await errorFromProductMediaResponse(response);
              if (response.status >= 500 && attempt < PRODUCT_MEDIA_PARALLEL_ATTEMPTS) {
                lastError = err;
                await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
                continue;
              }
              throw err;
            }
            const buffer = await readResponseRangeChunk(response, (loaded) => {
              inFlightLoaded.set(slice.index, loaded);
              reportProgress();
            });
            if (buffer.byteLength !== slice.expected) {
              throw new Error(`Range chunk ${slice.index} length mismatch (${buffer.byteLength} !== ${slice.expected})`);
            }
            results[slice.index] = buffer;
            inFlightLoaded.delete(slice.index);
            completedBytes += buffer.byteLength;
            reportProgress();
            lastError = undefined;
            break;
          } catch (error) {
            inFlightLoaded.delete(slice.index);
            if (batchController.signal.aborted) throw error;
            lastError = error;
            const status = (error as { status?: number } | null)?.status;
            if (typeof status === "number" && status >= 400 && status < 500) throw error;
            if (attempt < PRODUCT_MEDIA_PARALLEL_ATTEMPTS) {
              await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
            }
          }
        }
        if (lastError !== undefined) throw lastError;
      }
    };

    try {
      const concurrency = Math.max(1, Math.min(input.concurrency ?? PRODUCT_MEDIA_PARALLEL_CONCURRENCY, ranges.length));
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
    } catch (error) {
      batchController.abort(error);
      throw error;
    } finally {
      input.signal?.removeEventListener("abort", onAbort);
    }

    return new Blob(results, input.mimeType ? { type: input.mimeType } : undefined);
  }

  async loadMessageAttachment(
    accessToken: string,
    messageAttachment: { channelId: string; messageId: string; attachmentId: string },
    onProgress?: ProductMessageAttachmentProgress,
    options?: { expectedSize?: number; signal?: AbortSignal },
  ): Promise<ProductMessageAttachmentResult> {
    const cacheKey = productMediaCacheKey(messageAttachment);
    const cached = await this.cache?.match(cacheKey);
    if (cached?.ok) {
      const result = await resultFromProductMediaResponse(cached, messageAttachment);
      return { ...result, source: "cache", retained: true };
    }

    const expectedSize = options?.expectedSize;
    if (
      typeof expectedSize === "number" &&
      Number.isSafeInteger(expectedSize) &&
      expectedSize > PRODUCT_MEDIA_PARALLEL_RANGE_BYTES &&
      expectedSize <= parallelDownloadMaxBytes()
    ) {
      try {
        const stream = await this.requestMediaStreamUrl(accessToken, messageAttachment);
        if (
          stream.attachment.size > PRODUCT_MEDIA_PARALLEL_RANGE_BYTES &&
          stream.attachment.size <= parallelDownloadMaxBytes()
        ) {
          const body = await this.downloadStreamUrlInParallel({
            url: stream.url,
            expectedSize: stream.attachment.size,
            mimeType: stream.attachment.mimeType,
            onProgress,
            signal: options?.signal,
          });
          const retained = await retainProductMediaBlob(
            this.cache,
            cacheKey,
            stream.attachment,
            body,
            new Headers(),
          );
          return {
            kind: "message_attachment_ready",
            attachment: stream.attachment,
            body,
            source: "network",
            retained,
          };
        }
      } catch (error) {
        if (options?.signal?.aborted) throw error;
        // Fall back to single-stream POST /product-media when stream tickets or 206 ranges are unavailable.
      }
    }

    const { response } = await this.postDirectOrProxy({
      accessToken,
      hubPath: RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
      webPath: WEB_PRODUCT_MEDIA_PATH,
      body: messageAttachment,
    });
    if (!response.ok) {
      throw await errorFromProductMediaResponse(response);
    }
    const result = await resultFromProductMediaResponse(response, messageAttachment, onProgress);
    const retained = await retainProductMediaBlob(this.cache, cacheKey, result.attachment, result.body, response.headers);
    return { ...result, source: "network", retained };
  }
}

async function errorFromProductMediaResponse(
  response: Response,
): Promise<Error & { code?: string; status?: number }> {
  const detail = await response.json().catch(() => ({})) as { error?: string; code?: string };
  const error = new Error(
    typeof detail.error === "string" ? detail.error : "Message attachment media is unavailable",
  ) as Error & { code?: string; status?: number };
  if (typeof detail.code === "string") error.code = detail.code;
  error.status = response.status;
  return error;
}

export async function clearProductMessageAttachmentMediaCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  await caches.delete(PRODUCT_MEDIA_CACHE_NAME).catch(() => false);
}

function productMediaCacheKey(
  messageAttachment: { channelId: string; messageId: string; attachmentId: string },
): string {
  return [
    "/xmatrix-product-media",
    encodeURIComponent(messageAttachment.channelId),
    encodeURIComponent(messageAttachment.messageId),
    encodeURIComponent(messageAttachment.attachmentId),
  ].join("/");
}

function browserProductMediaCache(): ProductMessageAttachmentCache | null {
  if (typeof caches === "undefined") return null;
  return {
    async match(request) {
      const cache = await caches.open(PRODUCT_MEDIA_CACHE_NAME);
      return await cache.match(request) ?? undefined;
    },
    async put(request, response) {
      const cache = await caches.open(PRODUCT_MEDIA_CACHE_NAME);
      await cache.put(request, response);
    },
  };
}

function declaredProductMediaSize(response: Response): number | null {
  const declared = Number(
    response.headers.get("x-xmatrix-attachment-size") || response.headers.get("content-length"),
  );
  return Number.isSafeInteger(declared) && declared >= 1 ? declared : null;
}

async function readStreamChunks(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  onLoaded: (received: number) => void,
): Promise<{ chunks: Uint8Array<ArrayBuffer>[]; total: number }> {
  const reader = body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      chunks.push(value);
      total += value.byteLength;
      onLoaded(total);
    }
  } finally {
    reader.releaseLock();
  }
  return { chunks, total };
}

async function readResponseRangeChunk(
  response: Response,
  onLoaded?: (bytes: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!onLoaded || !response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onLoaded?.(bytes.byteLength);
    return bytes;
  }
  const { chunks, total } = await readStreamChunks(
    response.body as ReadableStream<Uint8Array<ArrayBuffer>>,
    onLoaded,
  );
  if (
    chunks.length === 1 &&
    chunks[0]!.buffer instanceof ArrayBuffer &&
    chunks[0]!.byteOffset === 0 &&
    chunks[0]!.byteLength === chunks[0]!.buffer.byteLength
  ) {
    return chunks[0]!;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Reads a response body once into a `Blob`, reporting bytes as chunks arrive
 * without teeing the stream or blocking network intake on Cache Storage I/O.
 */
async function readProductMediaBlob(
  response: Response,
  onProgress?: ProductMessageAttachmentProgress,
): Promise<Blob> {
  if (!onProgress || !response.body) {
    return response.blob();
  }
  const total = declaredProductMediaSize(response);
  onProgress(0, total);
  const { chunks } = await readStreamChunks(
    response.body as ReadableStream<Uint8Array<ArrayBuffer>>,
    (received) => onProgress(received, total),
  );
  const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim() || "";
  return new Blob(chunks, mimeType ? { type: mimeType } : undefined);
}

async function retainProductMediaBlob(
  cache: ProductMessageAttachmentCache | null,
  cacheKey: string,
  attachment: RelayV2MessageAttachmentDescriptor,
  body: Blob,
  sourceHeaders: Headers,
): Promise<boolean> {
  const mobile = isCoarseMobileCacheClient();
  const maxBytes = mobile ? MOBILE_PRODUCT_MEDIA_CACHE_MAX_BYTES : PRODUCT_MEDIA_CACHE_MAX_BYTES;
  if (!cache || attachment.size > maxBytes) return false;
  const headers = new Headers({
    "content-type": attachment.mimeType,
    "content-length": String(body.size),
    "x-xmatrix-attachment-id": attachment.id,
    "x-xmatrix-attachment-name": encodeURIComponent(attachment.name),
    "x-xmatrix-attachment-version": String(attachment.version),
    "x-xmatrix-attachment-size": String(attachment.size),
  });
  const contentHash = sourceHeaders.get("x-xmatrix-content-hash");
  if (contentHash) headers.set("x-xmatrix-content-hash", contentHash);
  try {
    await cache.put(cacheKey, new Response(body, { status: 200, headers }));
    if (cache.keys && cache.delete) {
      const maxEntries = mobile ? MOBILE_PRODUCT_MEDIA_CACHE_MAX_ENTRIES : PRODUCT_MEDIA_CACHE_MAX_ENTRIES;
      const keys = await cache.keys();
      if (keys.length > maxEntries) {
        const excess = keys.length - maxEntries;
        for (let index = 0; index < excess; index += 1) {
          const oldest = keys[index];
          if (oldest) await cache.delete(oldest);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function resultFromProductMediaResponse(
  response: Response,
  messageAttachment: { channelId: string; messageId: string; attachmentId: string },
  onProgress?: ProductMessageAttachmentProgress,
): Promise<ProductMessageAttachmentResult> {
  const body = await readProductMediaBlob(response, onProgress);
  if (body.size < 1) {
    throw new Error("Message attachment product media body is empty");
  }
  const attachment = attachmentFromProductMediaResponse(
    response.headers,
    messageAttachment,
    body,
  );
  return {
    kind: "message_attachment_ready",
    attachment,
    body: body.type === attachment.mimeType
      ? body
      : new Blob([body], { type: attachment.mimeType }),
    source: "network",
    retained: false,
  };
}

function attachmentFromProductMediaResponse(
  headers: Headers,
  request: { attachmentId: string },
  body: Blob,
): RelayV2MessageAttachmentDescriptor {
  const id = headers.get("x-xmatrix-attachment-id")?.trim() || request.attachmentId;
  const nameEncoded = headers.get("x-xmatrix-attachment-name")?.trim() || "";
  const mimeType =
    headers.get("content-type")?.split(";")[0]?.trim() ||
    body.type ||
    "application/octet-stream";
  const versionHeader = Number(headers.get("x-xmatrix-attachment-version"));
  const version = Number.isSafeInteger(versionHeader) && versionHeader >= 1 ? versionHeader : 1;
  const sizeHeader = Number(
    headers.get("x-xmatrix-attachment-size") || headers.get("content-length"),
  );
  const size = Number.isSafeInteger(sizeHeader) && sizeHeader >= 1 ? sizeHeader : body.size;
  if (!id || size < 1) {
    throw new Error("Message attachment product media response is incomplete");
  }
  if (size !== body.size) {
    throw new Error("Message attachment response length does not match authority");
  }
  let name = request.attachmentId;
  if (nameEncoded) {
    try {
      name = decodeURIComponent(nameEncoded);
    } catch {
      name = nameEncoded;
    }
  }
  return { id, name, mimeType, size, version };
}
