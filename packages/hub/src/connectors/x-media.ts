import { hmacHex, timingSafeEqual, utf8ByteLength } from "@xmatrix/protocol";
import { handleRelayV2MessageAttachmentProductMedia, type RelayR2MessageAttachmentAuthority } from "../relay-r2-private-api";
import { base64UrlDecodeBytes, base64UrlEncodeValue } from "../relay-v2-primitives";
import { bytesToBase64 } from "./actions/common";
import { ProviderRequestError } from "./http";
import type { XAccountView, XActionCapability } from "./x-accounts";

const CHUNK_BYTES = 1024 * 1024;
const MAX_RECEIPT_MS = 60 * 60 * 1000;
const MAX_UPLOAD_MS = 120_000;
export const X_ID_RE = /^[0-9]{1,20}$/u;
export const X_ACCOUNT_RE = /^(?:[0-9]{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ID = /^[0-9]{1,19}$/u;
const REF = /^[A-Za-z0-9_.:-]{1,200}$/u;
const SOURCE_RE = /^([A-Za-z0-9_.:-]{1,200})\/([A-Za-z0-9_.:-]{1,200})$/u;
const HASH = /^[a-f0-9]{64}$/u;
const RECEIPT = /^xm1\.([A-Za-z0-9_-]+)\.([a-f0-9]{64})$/u;
const DOMAIN = "xmatrix:x-media:v1\n";

export const parseXMediaSource = (value: unknown): XMediaSourceReference | null => {
  const match = typeof value === "string" ? value.match(SOURCE_RE) : null;
  return match ? { messageId: match[1]!, attachmentId: match[2]! } : null;
};

export function parseXAccountJson(
  statement: { target: string; text: string },
  maxBytes: number,
  allowedKeys: readonly string[],
  usage: string,
  keysError: string,
  tooLargeError?: string,
): Record<string, unknown> | string {
  if (!X_ACCOUNT_RE.test(statement.target)) return "name an explicit X account ID or @handle; there is no default account";
  if (utf8ByteLength(statement.text) > maxBytes) return tooLargeError ?? `input is too large; keep JSON within ${maxBytes} UTF-8 bytes`;
  let body: unknown;
  try { body = JSON.parse(statement.text); } catch { return usage; }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(k => !allowedKeys.includes(k))) return keysError;
  return body as Record<string, unknown>;
}

export type XMediaKind = "image" | "gif" | "video";
export type XMediaCategory = "tweet_image" | "tweet_gif" | "tweet_video";
export type XMediaAllow = "video" | "image" | "gif" | "any";
export const X_MEDIA_READY_WINDOW_MS = 140_000;

export const isValidXMediaReceipt = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 4096 && RECEIPT.test(value);

export interface XMediaSpec { readonly mimeType: string; readonly kind: XMediaKind; readonly category: XMediaCategory; readonly maxBytes: number }

const MEDIA_SPECS: Readonly<Record<string, XMediaSpec>> = Object.fromEntries(
  ([
    ["image/png", "image", 5], ["image/jpeg", "image", 5], ["image/webp", "image", 5],
    ["image/gif", "gif", 15], ["video/mp4", "video", 64], ["video/quicktime", "video", 64],
  ] as const).map(([mimeType, kind, mb]) => [mimeType, { mimeType, kind, category: `tweet_${kind}` as XMediaCategory, maxBytes: mb * 1024 * 1024 }]),
);
const INVALID_SOURCE_MSG: Readonly<Record<XMediaAllow, string>> = {
  video: "Select a nonempty MP4 or MOV Channel attachment no larger than 64 MiB, with a filename at most 255 bytes",
  image: "Select a nonempty PNG, JPEG, or WebP Channel image no larger than 5 MiB, with a filename at most 255 bytes",
  gif: "Select a nonempty GIF Channel attachment no larger than 15 MiB, with a filename at most 255 bytes",
  any: "Select a nonempty PNG/JPEG/WebP image (at most 5 MiB), GIF (at most 15 MiB), or MP4/MOV video (at most 64 MiB) "
    + "Channel attachment, with a filename at most 255 bytes",
};

export const xMediaSpec = (mimeType: string | undefined): XMediaSpec | undefined => (mimeType ? MEDIA_SPECS[mimeType] : undefined);

export function validateXMediaCombination(categories: readonly XMediaCategory[]): string | undefined {
  if (!categories.length) return "attach at least one media item";
  if (categories.every(c => c === "tweet_image")) return categories.length <= 4 ? undefined : "X allows at most 4 images per post";
  if (categories.length === 1 && (categories[0] === "tweet_gif" || categories[0] === "tweet_video")) return undefined;
  return "X allows either up to 4 static images, or 1 GIF, or 1 video per post (media types cannot be mixed)";
}

export interface XMediaSourceReference { messageId: string; attachmentId: string }
interface Source extends XMediaSourceReference { name: string; size: number; hash: string; version: number; mimeType: string }
export interface XMediaStatus { mediaId: string; state: "pending" | "in_progress" | "succeeded" | "failed"; checkAfterSeconds?: number }
export interface XReadyMedia { mediaId: string; kind: XMediaKind; mediaCategory: XMediaCategory }
export interface XMediaCapability {
  prepareUpload(account: XAccountView, source: XMediaSourceReference, options?: { allow?: XMediaAllow }): Promise<Record<string, string>>;
  upload(account: XAccountView, prepared: Record<string, string>): Promise<XMediaStatus & { receipt: string; kind: XMediaKind; mediaCategory: XMediaCategory }>;
  status(account: XAccountView, receipt: string): Promise<XMediaStatus>;
  ready(account: XAccountView, receipt: string): Promise<string>;
  readyInfo?(account: XAccountView, receipt: string): Promise<XReadyMedia>;
}
interface ReceiptClaims {
  version: 1; spaceId: string; channelId: string; actorUserId: string; accountId: string; accountGeneration: string;
  mediaId: string; mediaCategory?: XMediaCategory; issuedAt: number; expiresAt: number;
  source: Omit<Source, "mimeType"> & { mimeType?: string };
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

function validSource(value: unknown, allow: XMediaAllow = "any"): value is Source {
  if (!isRecord(value)) return false;
  const spec = xMediaSpec(typeof value.mimeType === "string" ? value.mimeType : undefined);
  return Boolean(spec) && (allow === "any" || allow === spec!.kind)
    && typeof value.messageId === "string" && REF.test(value.messageId)
    && typeof value.attachmentId === "string" && REF.test(value.attachmentId)
    && typeof value.name === "string" && value.name.length > 0 && utf8ByteLength(value.name) <= 255 && !/\p{Cc}/u.test(value.name)
    && Number.isSafeInteger(value.size) && Number(value.size) > 0 && Number(value.size) <= spec!.maxBytes
    && typeof value.hash === "string" && HASH.test(value.hash) && Number.isSafeInteger(value.version) && Number(value.version) >= 1;
}

const sourceFields = (s: Source): Record<string, string> => ({
  messageId: s.messageId, attachmentId: s.attachmentId, sourceName: s.name,
  sourceSize: String(s.size), sourceHash: s.hash, sourceVersion: String(s.version),
  ...(s.mimeType !== "video/mp4" ? { sourceMimeType: s.mimeType } : {}),
});

function preparedSource(input: Record<string, string>): Source {
  const value = {
    messageId: input.messageId, attachmentId: input.attachmentId, name: input.sourceName,
    size: Number(input.sourceSize), hash: input.sourceHash, version: Number(input.sourceVersion),
    mimeType: input.sourceMimeType ?? "video/mp4",
  };
  if (!validSource(value, "any")) throw new ProviderRequestError(409, "The approved media source is incomplete; request a new approval");
  return value;
}

const sameSource = (a: Source, b: Source) =>
  (["messageId", "attachmentId", "name", "size", "hash", "version", "mimeType"] as const).every(k => a[k] === b[k]);

const hasErrors = (payload: Record<string, unknown>) =>
  payload.errors !== undefined && (!Array.isArray(payload.errors) || payload.errors.length > 0);

function providerData(payload: Record<string, unknown>): Record<string, unknown> {
  if (hasErrors(payload) || !isRecord(payload.data)) throw new ProviderRequestError(502, "X did not return valid media metadata");
  return payload.data;
}

function mediaId(data: Record<string, unknown>, expected?: string): string {
  if (typeof data.id !== "string" || !ID.test(data.id) || (expected !== undefined && data.id !== expected)) {
    throw new ProviderRequestError(502, "X returned a different or invalid media ID");
  }
  return data.id;
}

function expiration(data: Record<string, unknown>, startedAt: number): number {
  if (!Number.isSafeInteger(data.expires_after_secs) || Number(data.expires_after_secs) < 1 || Number(data.expires_after_secs) > 7 * 86400) {
    throw new ProviderRequestError(502, "X did not return a valid media expiration");
  }
  return startedAt + Number(data.expires_after_secs) * 1000;
}

function processing(data: Record<string, unknown>, id: string): XMediaStatus {
  mediaId(data, id);
  if (data.processing_info === undefined) return { mediaId: id, state: "succeeded" };
  const info = data.processing_info;
  if (!isRecord(info) || !["pending", "in_progress", "succeeded", "failed"].includes(String(info.state))
    || (info.check_after_secs !== undefined && (!Number.isSafeInteger(info.check_after_secs)
      || Number(info.check_after_secs) < 0 || Number(info.check_after_secs) > 86400))) {
    throw new ProviderRequestError(502, "X did not return a valid video processing state");
  }
  return { mediaId: id, state: info.state as XMediaStatus["state"],
    ...(info.check_after_secs !== undefined ? { checkAfterSeconds: Number(info.check_after_secs) } : {}) };
}

export function createXMediaCapability(input: {
  spaceId: string; channelId: string; actorUserId: string; x: XActionCapability;
  attachmentAuthority: RelayR2MessageAttachmentAuthority; bucket: R2Bucket; receiptSecret: string | undefined;
  authorizeWrite: () => Promise<void>;
}): XMediaCapability {
  const secret = (): string => {
    if (!input.receiptSecret || utf8ByteLength(input.receiptSecret) < 32) throw new ProviderRequestError(503, "Video receipt security is unavailable");
    return input.receiptSecret;
  };
  const currentAccount = async (account: XAccountView): Promise<void> => {
    if ((await input.x.accounts()).filter(i => i.id === account.id && i.generation === account.generation).length !== 1) {
      throw new ProviderRequestError(409, "The approved X account changed; request a new approval");
    }
  };
  async function sourceRead(reference: XMediaSourceReference, allow: XMediaAllow): Promise<{ response: Response; source: Source }> {
    if (!REF.test(reference.messageId) || !REF.test(reference.attachmentId)) {
      throw new ProviderRequestError(400, "Name one message ID and attachment ID in this Channel");
    }
    const response = await handleRelayV2MessageAttachmentProductMedia({
      request: new Request("https://hub.internal/api/relay-v2/message-attachments/product-media", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId: input.channelId, messageId: reference.messageId, attachmentId: reference.attachmentId }),
      }),
      userId: input.actorUserId, requiredChannelId: input.channelId, attachmentAuthority: input.attachmentAuthority, bucket: input.bucket,
    });
    let name: string;
    try { name = decodeURIComponent(response.headers.get("x-xmatrix-attachment-name") ?? ""); } catch { name = ""; }
    const mimeType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() ?? "";
    const source = {
      ...reference, name, mimeType, size: Number(response.headers.get("x-xmatrix-attachment-size")),
      hash: response.headers.get("x-xmatrix-content-hash") ?? "", version: Number(response.headers.get("x-xmatrix-attachment-version")),
    };
    if (!validSource(source, allow) || Number(response.headers.get("content-length")) !== source.size) {
      await response.body?.cancel();
      throw new ProviderRequestError(400, INVALID_SOURCE_MSG[allow]);
    }
    return { response, source };
  }
  const inspect = async (reference: XMediaSourceReference, allow: XMediaAllow): Promise<Source> => {
    const read = await sourceRead(reference, allow);
    await read.response.body?.cancel();
    return read.source;
  };
  const validateSource = async (source: Source): Promise<void> => {
    if (!sameSource(source, await inspect(source, "any"))) {
      throw new ProviderRequestError(409, "The approved media attachment changed; request a new approval");
    }
  };
  async function verified(account: XAccountView, receipt: string): Promise<{ claims: ReceiptClaims; source: Source; spec: XMediaSpec }> {
    const match = typeof receipt === "string" && receipt.length <= 4096 ? receipt.match(RECEIPT) : null;
    if (!match || !timingSafeEqual(match[2]!, await hmacHex("SHA-256", secret(), DOMAIN + match[1]!))) {
      throw new ProviderRequestError(400, "Use an unmodified video receipt returned by this Channel's upload_media or upload_video action");
    }
    let claims: unknown;
    try { claims = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(base64UrlDecodeBytes(match[1]!))); } catch { claims = undefined; }
    const rawSource = isRecord(claims) && isRecord(claims.source) ? { ...claims.source, mimeType: claims.source.mimeType ?? "video/mp4" } : undefined;
    const spec = rawSource ? xMediaSpec(typeof rawSource.mimeType === "string" ? rawSource.mimeType : undefined) : undefined;
    if (!isRecord(claims) || claims.version !== 1 || claims.spaceId !== input.spaceId || claims.channelId !== input.channelId
      || claims.actorUserId !== input.actorUserId || claims.accountId !== account.id || claims.accountGeneration !== account.generation
      || typeof claims.mediaId !== "string" || !ID.test(claims.mediaId) || !validSource(rawSource, "any") || !spec
      || (claims.mediaCategory !== undefined && claims.mediaCategory !== spec.category)
      || !Number.isSafeInteger(claims.issuedAt) || !Number.isSafeInteger(claims.expiresAt)
      || Number(claims.issuedAt) > Date.now() + 30_000 || Number(claims.expiresAt) > Number(claims.issuedAt) + MAX_RECEIPT_MS
      || Number(claims.expiresAt) <= Date.now()) {
      throw new ProviderRequestError(409, "The media receipt expired or belongs to a different Channel or X account; upload again");
    }
    await currentAccount(account);
    await validateSource(rawSource);
    return { claims: claims as unknown as ReceiptClaims, source: rawSource, spec };
  }
  async function liveStatus(account: XAccountView, receipt: string): Promise<{ status: XMediaStatus; spec: XMediaSpec }> {
    const { claims, spec } = await verified(account, receipt);
    const result: XMediaStatus = spec.kind === "image"
      ? { mediaId: claims.mediaId, state: "succeeded" }
      : processing(providerData(await input.x.request(account, "GET", `/2/media/upload?command=STATUS&media_id=${claims.mediaId}`)), claims.mediaId);
    if (Date.now() >= claims.expiresAt) throw new ProviderRequestError(409, "The media receipt expired; upload again");
    return { status: result, spec };
  }
  const status = async (account: XAccountView, receipt: string) => (await liveStatus(account, receipt)).status;
  const readyInfo = async (account: XAccountView, receipt: string): Promise<XReadyMedia> => {
    const { status: result, spec } = await liveStatus(account, receipt);
    if (result.state !== "succeeded") {
      throw new ProviderRequestError(409, result.state === "failed"
        ? "X media processing failed; upload another attachment"
        : `X is still processing this media; check media_status${result.checkAfterSeconds ? ` after ${result.checkAfterSeconds} seconds` : ""}`);
    }
    return { mediaId: result.mediaId, kind: spec.kind, mediaCategory: spec.category };
  };
  return {
    async prepareUpload(account, reference, options) {
      secret();
      await currentAccount(account);
      return sourceFields(await inspect(reference, options?.allow ?? "video"));
    },
    async upload(account, prepared) {
      secret();
      const approved = preparedSource(prepared), spec = xMediaSpec(approved.mimeType)!;
      await currentAccount(account);
      const { response, source } = await sourceRead(approved, "any"), reader = response.body?.getReader();
      if (!reader || !sameSource(source, approved)) {
        await reader?.cancel();
        throw new ProviderRequestError(409, "The approved media attachment changed; request a new approval");
      }
      const startedAt = Date.now();
      let settleCredits: (() => Promise<void>) | undefined;
      const withinDeadline = () => {
        if (Date.now() - startedAt >= MAX_UPLOAD_MS) throw new ProviderRequestError(504,
          "The bounded X media upload timed out; its uncertain writes are not retried");
      };
      try {
        await input.authorizeWrite();
        settleCredits = await input.x.reserveMedia?.(Math.ceil(source.size / CHUNK_BYTES) + 2);
        const initialized = providerData(await input.x.request(account, "POST", "/2/media/upload/initialize", {
          media_type: spec.mimeType, media_category: spec.category, total_bytes: source.size,
        }));
        const id = mediaId(initialized);
        let expiresAt = Math.min(startedAt + MAX_RECEIPT_MS, expiration(initialized, startedAt));
        let received = 0, segment = 0, filled = 0;
        const buffer = new Uint8Array(Math.min(CHUNK_BYTES, source.size));
        const append = async () => {
          withinDeadline();
          if (segment >= 64 || Date.now() >= expiresAt) throw new ProviderRequestError(409, "The bounded media upload expired; upload again");
          await validateSource(approved);
          await input.authorizeWrite();
          const appended = await input.x.request(account, "POST", `/2/media/upload/${id}/append`, {
            media: bytesToBase64(buffer.subarray(0, filled)), segment_index: segment,
          });
          if (hasErrors(appended)) throw new ProviderRequestError(502, "X rejected a media segment");
          segment += 1;
          filled = 0;
        };
        const sizeMismatch = () => new ProviderRequestError(502, "The Channel media size failed immutable storage verification");
        for (;;) {
          withinDeadline();
          const timeout = AbortSignal.timeout(10_000);
          const read = await new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
            const aborted = () => reject(new ProviderRequestError(504, "Reading the Channel media timed out"));
            timeout.addEventListener("abort", aborted, { once: true });
            void reader.read().then(resolve, reject).finally(() => timeout.removeEventListener("abort", aborted));
          });
          if (read.done) break;
          received += read.value.byteLength;
          if (received > source.size) throw sizeMismatch();
          for (let offset = 0; offset < read.value.byteLength;) {
            const count = Math.min(buffer.byteLength - filled, read.value.byteLength - offset);
            buffer.set(read.value.subarray(offset, offset + count), filled);
            filled += count;
            offset += count;
            if (filled === buffer.byteLength) await append();
          }
        }
        if (received !== source.size) throw sizeMismatch();
        if (filled) await append();
        await validateSource(approved);
        withinDeadline();
        await input.authorizeWrite();
        const finalizedAt = Date.now(), data = providerData(await input.x.request(account, "POST", `/2/media/upload/${id}/finalize`));
        const result = processing(data, id);
        expiresAt = Math.min(expiresAt, expiration(data, finalizedAt));
        if (result.state === "failed") throw new ProviderRequestError(422, "X could not process this media; select another attachment");
        if (Date.now() >= expiresAt) throw new ProviderRequestError(409, "The media upload expired; upload again");
        const payload = base64UrlEncodeValue(JSON.stringify({
          version: 1, spaceId: input.spaceId, channelId: input.channelId, actorUserId: input.actorUserId,
          accountId: account.id, accountGeneration: account.generation, mediaId: id, mediaCategory: spec.category,
          source: approved, issuedAt: startedAt, expiresAt,
        } satisfies ReceiptClaims));
        const receipt = `xm1.${payload}.${await hmacHex("SHA-256", secret(), DOMAIN + payload)}`;
        return { ...result, kind: spec.kind, mediaCategory: spec.category, receipt };
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
        await settleCredits?.();
      }
    },
    status, readyInfo,
    ready: async (account, receipt) => (await readyInfo(account, receipt)).mediaId,
  };
}

export async function uploadXMediaUntilReady(input: {
  media: XMediaCapability; account: XAccountView; preparedSource: Record<string, string>; startedAt: number;
  timeoutMessage?: string; failedMessage?: string; pause?: (milliseconds: number) => Promise<void>;
}): Promise<XReadyMedia> {
  const uploaded = await input.media.upload(input.account, input.preparedSource);
  let state = uploaded.state, after = uploaded.checkAfterSeconds;
  while (state !== "succeeded") {
    if (state === "failed") throw new ProviderRequestError(422, input.failedMessage ?? "X could not process this media; nothing was posted");
    const wait = Math.min(Math.max(after ?? 1, 1), 10) * 1_000;
    if (Date.now() + wait - input.startedAt >= X_MEDIA_READY_WINDOW_MS) {
      throw new ProviderRequestError(504, input.timeoutMessage ?? "X did not finish processing the media in time; nothing was posted");
    }
    await (input.pause ?? (ms => new Promise<void>(r => { setTimeout(r, ms); })))(wait);
    const next = await input.media.status(input.account, uploaded.receipt);
    state = next.state;
    after = next.checkAfterSeconds;
  }
  const fallback = xMediaSpec(input.preparedSource.sourceMimeType ?? "video/mp4");
  return {
    mediaId: uploaded.mediaId,
    kind: uploaded.kind ?? fallback?.kind ?? "video",
    mediaCategory: uploaded.mediaCategory ?? fallback?.category ?? "tweet_video",
  };
}
