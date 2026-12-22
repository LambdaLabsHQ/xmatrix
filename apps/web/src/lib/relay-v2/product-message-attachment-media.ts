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

export interface ProductMessageAttachmentResult {
  kind: "message_attachment_ready";
  attachment: RelayV2MessageAttachmentDescriptor;
  body: Blob;
  source: "network" | "cache";
  retained: boolean;
}

export interface ProductMessageAttachmentStreamResult {
  kind: "message_attachment_stream";
  attachment: RelayV2MessageAttachmentDescriptor;
  url: string;
  expiresAt: number;
}

const WEB_PRODUCT_MEDIA_PATH = "/api/xmatrix/relay-v2/message-attachments/product-media";
const WEB_PRODUCT_MEDIA_STREAM_TICKET_PATH = `${WEB_PRODUCT_MEDIA_PATH}/stream-ticket`;
const WEB_PRODUCT_MEDIA_STREAM_PATH = `${WEB_PRODUCT_MEDIA_PATH}/stream`;
const PRODUCT_MEDIA_CACHE_NAME = "xmatrix-product-media-v1";
export const PRODUCT_MEDIA_CACHE_MAX_BYTES = 64 * 1024 * 1024;
const MOBILE_PRODUCT_MEDIA_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const PRODUCT_MEDIA_CACHE_MAX_ENTRIES = 160;
const MOBILE_PRODUCT_MEDIA_CACHE_MAX_ENTRIES = 60;
const PRODUCT_MEDIA_PARALLEL_RANGE_BYTES = 4 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_CONCURRENCY = 4;
const PRODUCT_MEDIA_PARALLEL_ATTEMPTS = 3;
const PRODUCT_MEDIA_PARALLEL_MAX_DESKTOP_BYTES = 128 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_MAX_MOBILE_BYTES = 48 * 1024 * 1024;

const isCoarseMobileCacheClient = (): boolean =>
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);

const canParallelDownloadSize = (size: number | undefined): size is number =>
  typeof size === "number"
  && Number.isSafeInteger(size)
  && size > PRODUCT_MEDIA_PARALLEL_RANGE_BYTES
  && size <= (isCoarseMobileCacheClient() ? PRODUCT_MEDIA_PARALLEL_MAX_MOBILE_BYTES : PRODUCT_MEDIA_PARALLEL_MAX_DESKTOP_BYTES);

export type ProductMessageAttachmentProgress = (received: number, total: number | null) => void;

export interface ProductMessageAttachmentCache {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete?(request: string | Request): Promise<void | boolean>;
  keys?(): Promise<readonly Request[]>;
}

/**
 * Product UX media read-through companion to Authority channel-history.
 * Loads attachments directly from Hub (falling back to Web proxy), supports
 * parallel 206 ranged downloads and Cache Storage retention.
 */
export class ProductMessageAttachmentMediaClient {
  private readonly cache: ProductMessageAttachmentCache | null;

  constructor(
    private readonly fetchImpl: typeof fetch = xmatrixRawResponse,
    cache?: ProductMessageAttachmentCache | null,
    private readonly directHub: typeof directHubRequest = directHubRequest,
  ) {
    this.cache = cache === undefined ? browserProductMediaCache() : cache;
  }

  private async postDirectOrProxy(input: {
    accessToken: string;
    hubPath: string;
    webPath: string;
    body: unknown;
  }): Promise<{ response: Response; directOrigin: string | null }> {
    const serialized = JSON.stringify(input.body);
    const baseHeaders = {
      authorization: `Bearer ${input.accessToken}`,
      "content-type": "application/json",
    };
    const direct = this.directHub(input.accessToken);
    if (direct) {
      try {
        const response = await this.fetchImpl(`${direct.origin}${input.hubPath}`, {
          method: "POST",
          headers: { ...baseHeaders, ...direct.headers },
          body: serialized,
          credentials: "omit",
          cache: "default",
        });
        if (response.status !== 401 && response.status !== 426) {
          return { response, directOrigin: direct.origin };
        }
      } catch {}
    }
    const response = await this.fetchImpl(input.webPath, {
      method: "POST",
      headers: baseHeaders,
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
    if (!response.ok) throw await errorFromProductMediaResponse(response);
    const payload = await response.json() as Partial<RelayV2MessageAttachmentStreamTicket>;
    const ticket = typeof payload.ticket === "string" ? payload.ticket.trim() : "";
    const expiresAt = typeof payload.expiresAt === "string" ? Date.parse(payload.expiresAt) : NaN;
    const attachment = payload.attachment;
    if (
      !ticket
      || !Number.isFinite(expiresAt)
      || !attachment
      || typeof attachment.id !== "string"
      || typeof attachment.mimeType !== "string"
      || !Number.isSafeInteger(attachment.size)
      || attachment.size < 1
    ) {
      throw new Error("Message attachment stream ticket response is incomplete");
    }
    // Keep signed media on the app origin on iOS so WKDownload receives <a download>.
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
        if (batchController.signal.aborted) throw new DOMException("Download cancelled", "AbortError");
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
              throw await errorFromProductMediaResponse(response);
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
    const cacheKey = [
      "/xmatrix-product-media",
      encodeURIComponent(messageAttachment.channelId),
      encodeURIComponent(messageAttachment.messageId),
      encodeURIComponent(messageAttachment.attachmentId),
    ].join("/");
    const cached = await this.cache?.match(cacheKey);
    if (cached?.ok) {
      const result = await resultFromProductMediaResponse(cached, messageAttachment);
      return { ...result, source: "cache", retained: true };
    }

    if (canParallelDownloadSize(options?.expectedSize)) {
      try {
        const stream = await this.requestMediaStreamUrl(accessToken, messageAttachment);
        if (canParallelDownloadSize(stream.attachment.size)) {
          const body = await this.downloadStreamUrlInParallel({
            url: stream.url,
            expectedSize: stream.attachment.size,
            mimeType: stream.attachment.mimeType,
            onProgress,
            signal: options?.signal,
          });
          const retained = await retainProductMediaBlob(this.cache, cacheKey, stream.attachment, body, new Headers());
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
      }
    }

    const { response } = await this.postDirectOrProxy({
      accessToken,
      hubPath: RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH,
      webPath: WEB_PRODUCT_MEDIA_PATH,
      body: messageAttachment,
    });
    if (!response.ok) throw await errorFromProductMediaResponse(response);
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
  if (typeof caches !== "undefined") await caches.delete(PRODUCT_MEDIA_CACHE_NAME).catch(() => false);
}

function browserProductMediaCache(): ProductMessageAttachmentCache | null {
  if (typeof caches === "undefined") return null;
  return {
    async match(request) {
      return await (await caches.open(PRODUCT_MEDIA_CACHE_NAME)).match(request) ?? undefined;
    },
    async put(request, response) {
      await (await caches.open(PRODUCT_MEDIA_CACHE_NAME)).put(request, response);
    },
  };
}

function positiveSafeHeaderInt(headers: Headers, ...names: string[]): number | null {
  for (const name of names) {
    const parsed = Number(headers.get(name));
    if (Number.isSafeInteger(parsed) && parsed >= 1) return parsed;
  }
  return null;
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
    chunks.length === 1
    && chunks[0]!.buffer instanceof ArrayBuffer
    && chunks[0]!.byteOffset === 0
    && chunks[0]!.byteLength === chunks[0]!.buffer.byteLength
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

async function retainProductMediaBlob(
  cache: ProductMessageAttachmentCache | null,
  cacheKey: string,
  attachment: RelayV2MessageAttachmentDescriptor,
  body: Blob,
  sourceHeaders: Headers,
): Promise<boolean> {
  const mobile = isCoarseMobileCacheClient();
  if (!cache || attachment.size > (mobile ? MOBILE_PRODUCT_MEDIA_CACHE_MAX_BYTES : PRODUCT_MEDIA_CACHE_MAX_BYTES)) {
    return false;
  }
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
      for (let index = 0; index < keys.length - maxEntries; index += 1) {
        if (keys[index]) await cache.delete(keys[index]!);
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
  let body: Blob;
  if (!onProgress || !response.body) {
    body = await response.blob();
  } else {
    const total = positiveSafeHeaderInt(response.headers, "x-xmatrix-attachment-size", "content-length");
    onProgress(0, total);
    const { chunks } = await readStreamChunks(
      response.body as ReadableStream<Uint8Array<ArrayBuffer>>,
      (received) => onProgress(received, total),
    );
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "";
    body = new Blob(chunks, contentType ? { type: contentType } : undefined);
  }
  if (body.size < 1) throw new Error("Message attachment product media body is empty");

  const { headers } = response;
  const id = headers.get("x-xmatrix-attachment-id")?.trim() || messageAttachment.attachmentId;
  const mimeType = headers.get("content-type")?.split(";")[0]?.trim() || body.type || "application/octet-stream";
  const version = positiveSafeHeaderInt(headers, "x-xmatrix-attachment-version") ?? 1;
  const size = positiveSafeHeaderInt(headers, "x-xmatrix-attachment-size", "content-length") ?? body.size;
  if (!id || size < 1) throw new Error("Message attachment product media response is incomplete");
  if (size !== body.size) throw new Error("Message attachment response length does not match authority");

  const nameEncoded = headers.get("x-xmatrix-attachment-name")?.trim() || "";
  let name = messageAttachment.attachmentId;
  if (nameEncoded) {
    try {
      name = decodeURIComponent(nameEncoded);
    } catch {
      name = nameEncoded;
    }
  }
  const attachment: RelayV2MessageAttachmentDescriptor = { id, name, mimeType, size, version };
  return {
    kind: "message_attachment_ready",
    attachment,
    body: body.type === mimeType ? body : new Blob([body], { type: mimeType }),
    source: "network",
    retained: false,
  };
}
