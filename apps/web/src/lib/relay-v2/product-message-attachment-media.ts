import { xmatrixRawResponse } from "../query/api-client";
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

function isCoarseMobileCacheClient(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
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
    const base = directOrigin
      ? `${directOrigin}${RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH}`
      : WEB_PRODUCT_MEDIA_STREAM_PATH;
    return {
      kind: "message_attachment_stream",
      attachment,
      url: `${base}?ticket=${encodeURIComponent(ticket)}`,
      expiresAt,
    };
  }

  async loadMessageAttachment(
    accessToken: string,
    messageAttachment: { channelId: string; messageId: string; attachmentId: string },
    onProgress?: ProductMessageAttachmentProgress,
  ): Promise<ProductMessageAttachmentResult> {
    const cacheKey = productMediaCacheKey(messageAttachment);
    const cached = await this.cache?.match(cacheKey);
    if (cached?.ok) {
      const result = await resultFromProductMediaResponse(cached, messageAttachment);
      return { ...result, source: "cache", retained: true };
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
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  onProgress(received, total);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      chunks.push(value);
      received += value.byteLength;
      onProgress(received, total);
    }
  } finally {
    reader.releaseLock();
  }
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
