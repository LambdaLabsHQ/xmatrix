import * as rlm from "#mbt/relay_and_lib_models";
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

export type ProductMessageAttachmentProgress = (received: number, total: number | null) => void;

export interface ProductMessageAttachmentCache {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete?(request: string | Request): Promise<void | boolean>;
  keys?(): Promise<readonly Request[]>;
}

const WEB_PRODUCT_MEDIA_PATH = "/api/xmatrix/relay-v2/message-attachments/product-media";
const WEB_PRODUCT_MEDIA_STREAM_TICKET_PATH = "/api/xmatrix/relay-v2/message-attachments/product-media/stream-ticket";
const WEB_PRODUCT_MEDIA_STREAM_PATH = "/api/xmatrix/relay-v2/message-attachments/product-media/stream";
const PRODUCT_MEDIA_CACHE_NAME = "xmatrix-product-media-v1";
export const PRODUCT_MEDIA_CACHE_MAX_BYTES = 64 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_RANGE_BYTES = 4 * 1024 * 1024;
const PRODUCT_MEDIA_PARALLEL_CONCURRENCY = 4;
const PRODUCT_MEDIA_PARALLEL_ATTEMPTS = 3;

function isCoarseMobileCacheClient(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
}

export class ProductMessageAttachmentMediaClient {
  private readonly fetchImpl: typeof fetch;
  private readonly cache: ProductMessageAttachmentCache | null;
  private readonly directHub: typeof directHubRequest;

  constructor(
    fetchImpl: typeof fetch = xmatrixRawResponse,
    cache?: ProductMessageAttachmentCache | null,
    directHub: typeof directHubRequest = directHubRequest,
  ) {
    this.fetchImpl = fetchImpl;
    this.cache = cache === undefined ? browserProductMediaCache() : cache;
    this.directHub = directHub;
  }

  private async postDirectOrProxy(input: { accessToken: string; hubPath: string; webPath: string; body: unknown }): Promise<{ response: Response; directOrigin: string | null }> {
    const serialized = JSON.stringify(input.body);
    const direct = this.directHub(input.accessToken);
    if (direct) {
      try {
        const response = await this.fetchImpl(`${direct.origin}${input.hubPath}`, {
          method: "POST",
          headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json", ...direct.headers },
          body: serialized, credentials: "omit", cache: "default",
        });
        if (response.status !== 401 && response.status !== 426) return { response, directOrigin: direct.origin };
      } catch { /* Fall back through the Web proxy. */ }
    }
    const response = await this.fetchImpl(input.webPath, {
      method: "POST",
      headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json" },
      body: serialized, cache: "no-store",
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
    const payload = (await response.json()) as Partial<RelayV2MessageAttachmentStreamTicket>;
    const expiresAt = typeof payload.expiresAt === "string" ? Date.parse(payload.expiresAt) : NaN;
    const att = payload.attachment;
    const valid = rlm.atValidateStreamTicket(
      typeof payload.ticket === "string" ? payload.ticket : "",
      expiresAt,
      typeof att?.id === "string",
      typeof att?.mimeType === "string",
      typeof att?.size === "number" ? att.size : -1,
    );
    if (!valid.valid || !att) throw new Error("Message attachment stream ticket response is incomplete");
    const bridge = getDesktopBridge();
    const url = rlm.atResolveStreamUrl(
      Boolean(directOrigin), directOrigin ?? "",
      bridge?.client === "ios" || bridge?.platform === "ios",
      RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH, WEB_PRODUCT_MEDIA_STREAM_PATH, valid.ticket,
    );
    return { kind: "message_attachment_stream", attachment: att, url, expiresAt };
  }

  async downloadStreamUrlInParallel(input: {
    url: string; expectedSize: number; mimeType: string; chunkBytes?: number; concurrency?: number;
    onProgress?: ProductMessageAttachmentProgress; signal?: AbortSignal;
  }): Promise<Blob> {
    const plan = rlm.atPlanParallelRanges(
      input.url, input.expectedSize,
      input.chunkBytes ?? PRODUCT_MEDIA_PARALLEL_RANGE_BYTES,
      input.concurrency ?? PRODUCT_MEDIA_PARALLEL_CONCURRENCY,
    );
    if (!plan.valid) throw new Error("Message attachment size is invalid for ranged download");
    const results = Array.from<Uint8Array<ArrayBuffer>>({ length: plan.ranges.length });
    const inFlightLoaded = new Map<number, number>();
    let completedBytes = 0;
    const reportProgress = () => {
      if (!input.onProgress) return;
      let active = 0;
      for (const loaded of inFlightLoaded.values()) active += loaded;
      input.onProgress(Math.min(input.expectedSize, completedBytes + active), input.expectedSize);
    };
    reportProgress();
    const batchController = new AbortController();
    const onAbort = () => batchController.abort(input.signal?.reason);
    if (input.signal?.aborted) onAbort();
    else input.signal?.addEventListener("abort", onAbort, { once: true });

    let cursor = 0;
    const worker = async () => {
      while (cursor < plan.ranges.length) {
        if (batchController.signal.aborted) throw new DOMException("Download cancelled", "AbortError");
        const slice = plan.ranges[cursor++]!;
        let lastError: unknown;
        for (let attempt = 1; attempt <= PRODUCT_MEDIA_PARALLEL_ATTEMPTS; attempt += 1) {
          try {
            inFlightLoaded.set(slice.index, 0);
            const response = await this.fetchImpl(input.url, {
              method: "GET",
              headers: { range: `bytes=${slice.start}-${slice.end}` },
              ...(plan.is_direct ? { credentials: "omit" as const, cache: "default" as const } : {}),
              signal: batchController.signal,
            });
            const outcome = rlm.atClassifyRangeStatus(response.status, plan.ranges.length, attempt, PRODUCT_MEDIA_PARALLEL_ATTEMPTS);
            if (outcome !== "ok") {
              const err = await errorFromProductMediaResponse(response);
              if (outcome === "retry") { lastError = err; await new Promise((r) => setTimeout(r, 150 * attempt)); continue; }
              throw err;
            }
            const buffer = await readResponseRangeChunk(response, (loaded) => { inFlightLoaded.set(slice.index, loaded); reportProgress(); });
            if (buffer.byteLength !== slice.expected) throw new Error(`Range chunk ${slice.index} length mismatch (${buffer.byteLength} !== ${slice.expected})`);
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
            if (rlm.atIsClientHttpStatus(typeof status === "number", typeof status === "number" ? status : 0)) throw error;
            if (attempt < PRODUCT_MEDIA_PARALLEL_ATTEMPTS) await new Promise((r) => setTimeout(r, 150 * attempt));
          }
        }
        if (lastError !== undefined) throw lastError;
      }
    };
    try { await Promise.all(Array.from({ length: plan.concurrency }, () => worker())); }
    catch (error) { batchController.abort(error); throw error; }
    finally { input.signal?.removeEventListener("abort", onAbort); }
    return new Blob(results, input.mimeType ? { type: input.mimeType } : undefined);
  }

  async loadMessageAttachment(
    accessToken: string,
    messageAttachment: { channelId: string; messageId: string; attachmentId: string },
    onProgress?: ProductMessageAttachmentProgress,
    options?: { expectedSize?: number; signal?: AbortSignal },
  ): Promise<ProductMessageAttachmentResult> {
    const cacheKey = rlm.atMediaCacheKey(messageAttachment.channelId, messageAttachment.messageId, messageAttachment.attachmentId);
    const cached = await this.cache?.match(cacheKey);
    if (cached?.ok) return { ...(await resultFromProductMediaResponse(cached, messageAttachment)), source: "cache", retained: true };
    const mobile = isCoarseMobileCacheClient();
    if (typeof options?.expectedSize === "number" && rlm.atShouldUseParallelDownload(options.expectedSize, mobile)) {
      try {
        const stream = await this.requestMediaStreamUrl(accessToken, messageAttachment);
        if (rlm.atShouldUseParallelDownload(stream.attachment.size, mobile)) {
          const body = await this.downloadStreamUrlInParallel({ url: stream.url, expectedSize: stream.attachment.size, mimeType: stream.attachment.mimeType, onProgress, signal: options?.signal });
          const retained = await retainProductMediaBlob(this.cache, cacheKey, stream.attachment, body, new Headers());
          return { kind: "message_attachment_ready", attachment: stream.attachment, body, source: "network", retained };
        }
      } catch (error) { if (options?.signal?.aborted) throw error; }
    }
    const { response } = await this.postDirectOrProxy({ accessToken, hubPath: RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH, webPath: WEB_PRODUCT_MEDIA_PATH, body: messageAttachment });
    if (!response.ok) throw await errorFromProductMediaResponse(response);
    const result = await resultFromProductMediaResponse(response, messageAttachment, onProgress);
    const retained = await retainProductMediaBlob(this.cache, cacheKey, result.attachment, result.body, response.headers);
    return { ...result, source: "network", retained };
  }
}

async function errorFromProductMediaResponse(response: Response): Promise<Error & { code?: string; status?: number }> {
  const detail = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
  const error = new Error(typeof detail.error === "string" ? detail.error : "Message attachment media is unavailable") as Error & { code?: string; status?: number };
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
    async match(req) { return (await (await caches.open(PRODUCT_MEDIA_CACHE_NAME)).match(req)) ?? undefined; },
    async put(req, res) { await (await caches.open(PRODUCT_MEDIA_CACHE_NAME)).put(req, res); },
  };
}

async function readStreamChunks(body: ReadableStream<Uint8Array<ArrayBuffer>>, onLoaded: (received: number) => void) {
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
  } finally { reader.releaseLock(); }
  return { chunks, total };
}

async function readResponseRangeChunk(response: Response, onLoaded?: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  if (!onLoaded || !response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onLoaded?.(bytes.byteLength);
    return bytes;
  }
  const { chunks, total } = await readStreamChunks(response.body as ReadableStream<Uint8Array<ArrayBuffer>>, onLoaded);
  if (chunks.length === 1 && chunks[0]!.buffer instanceof ArrayBuffer && chunks[0]!.byteOffset === 0 && chunks[0]!.byteLength === chunks[0]!.buffer.byteLength) return chunks[0]!;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
  return merged;
}

async function readProductMediaBlob(response: Response, onProgress?: ProductMessageAttachmentProgress): Promise<Blob> {
  if (!onProgress || !response.body) return response.blob();
  const declared = Number(response.headers.get("x-xmatrix-attachment-size") || response.headers.get("content-length"));
  const total = Number.isSafeInteger(declared) && declared >= 1 ? declared : null;
  onProgress(0, total);
  const { chunks } = await readStreamChunks(response.body as ReadableStream<Uint8Array<ArrayBuffer>>, (r) => onProgress(r, total));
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
  const maxBytes = mobile ? rlm.atMediaCacheLimits(true).cache_max_bytes : PRODUCT_MEDIA_CACHE_MAX_BYTES;
  if (!cache || attachment.size > maxBytes) return false;
  const headers = new Headers({
    "content-type": attachment.mimeType, "content-length": String(body.size),
    "x-xmatrix-attachment-id": attachment.id, "x-xmatrix-attachment-name": encodeURIComponent(attachment.name),
    "x-xmatrix-attachment-version": String(attachment.version), "x-xmatrix-attachment-size": String(attachment.size),
  });
  const contentHash = sourceHeaders.get("x-xmatrix-content-hash");
  if (contentHash) headers.set("x-xmatrix-content-hash", contentHash);
  try {
    await cache.put(cacheKey, new Response(body, { status: 200, headers }));
    if (cache.keys && cache.delete) {
      const keys = await cache.keys();
      const excess = rlm.atCacheEvictionExcessCount(keys.length, mobile);
      for (let i = 0; i < excess; i += 1) if (keys[i]) await cache.delete(keys[i]!);
    }
    return true;
  } catch { return false; }
}

async function resultFromProductMediaResponse(
  response: Response,
  messageAttachment: { channelId: string; messageId: string; attachmentId: string },
  onProgress?: ProductMessageAttachmentProgress,
): Promise<ProductMessageAttachmentResult> {
  const body = await readProductMediaBlob(response, onProgress);
  if (body.size < 1) throw new Error("Message attachment product media body is empty");
  const parsed = rlm.atParseProductMediaHeaders(
    response.headers.get("x-xmatrix-attachment-id") ?? "", response.headers.get("x-xmatrix-attachment-name") ?? "",
    response.headers.get("content-type") ?? "", Number(response.headers.get("x-xmatrix-attachment-version")),
    Number(response.headers.get("x-xmatrix-attachment-size")), Number(response.headers.get("content-length")),
    messageAttachment.attachmentId, body.type, body.size,
  );
  if (!parsed.ok) throw new Error(parsed.error_message);
  let name = messageAttachment.attachmentId;
  if (parsed.name_encoded) { try { name = decodeURIComponent(parsed.name_encoded); } catch { name = parsed.name_encoded; } }
  const attachment: RelayV2MessageAttachmentDescriptor = { id: parsed.id, name, mimeType: parsed.mime_type, size: parsed.size, version: parsed.version };
  return { kind: "message_attachment_ready", attachment, body: body.type === attachment.mimeType ? body : new Blob([body], { type: attachment.mimeType }), source: "network", retained: false };
}
