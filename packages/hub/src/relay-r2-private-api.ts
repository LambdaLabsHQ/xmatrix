import { SignJWT, jwtVerify } from "jose";
import { ControlError } from "@xmatrix/db";
import { readBoundedStream } from "./read-bounded-stream";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { plainRecord } from "@xmatrix/protocol";
import {
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH as PROTOCOL_PRODUCT_MEDIA_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH as PROTOCOL_PRODUCT_MEDIA_STREAM_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH as PROTOCOL_PRODUCT_MEDIA_STREAM_TICKET_PATH,
  parseRelayV2MessageAttachmentAuthority,
  type RelayV2MessageAttachmentAuthority,
  type RelayV2MessageAttachmentDescriptor,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import type { RelayPrivateR2ObjectMetadata } from "./relay-r2-download-gateway.ts";
import { lowercaseHex, utf8ByteLength } from "@xmatrix/protocol";
const decoder = new TextDecoder("utf-8", { fatal: true });
const encoder = new TextEncoder();
const SHA256 = /^[0-9a-f]{64}$/u;
const RELAY_R2_ATTACHMENT_AUTHORITY_MAX_BYTES = 16 * 1024;
const RELAY_PRODUCT_ATTACHMENT_MEDIA_MAX_REQUEST_BYTES = 4 * 1024;
const PRODUCT_MEDIA_STREAM_ISSUER = "xmatrix-hub";
const PRODUCT_MEDIA_STREAM_AUDIENCE = "xmatrix-product-media-stream";
const PRODUCT_MEDIA_STREAM_TTL_SECONDS = 15 * 60;
const PRODUCT_MEDIA_STREAM_TICKET_MAX_BYTES = 4 * 1024;

/** Product UX media read-through companion to Authority channel-history. */
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH = PROTOCOL_PRODUCT_MEDIA_PATH;
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH =
  PROTOCOL_PRODUCT_MEDIA_STREAM_TICKET_PATH;
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH =
  PROTOCOL_PRODUCT_MEDIA_STREAM_PATH;

export type RelayR2PrivateApiErrorCode =
  | "invalid_request"
  | "not_authenticated"
  | "not_authorized"
  | "migration_disabled"
  | "capability_security_unavailable"
  | "private_storage_unavailable";

export class RelayR2PrivateApiError extends ControlError {
  declare readonly code: RelayR2PrivateApiErrorCode;
  override name = "RelayR2PrivateApiError";
  constructor(code: RelayR2PrivateApiErrorCode, status: number, message: string, retryable = false) {
    super(code, status, message, retryable);
  }
}

/** Answers whether a user may read one message attachment, and where its bytes are. */
export type RelayR2MessageAttachmentAuthority = (input: {
  channelId: string;
  messageId: string;
  attachmentId: string;
  principal: { kind: "user"; id: string };
}) => Promise<Response>;

function apiError(
  code: RelayR2PrivateApiErrorCode,
  status: number,
  message: string,
  retryable = false,
): RelayR2PrivateApiError {
  return new RelayR2PrivateApiError(code, status, message, retryable);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return plainRecord(value) !== undefined;
}

function boundedString(value: unknown, field: string, maxBytes: number): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value !== value.trim() ||
    utf8ByteLength(value) > maxBytes ||
    /\p{Cc}/u.test(value)
  ) {
    throw apiError("invalid_request", 400, `${field} is invalid`);
  }
  return value;
}

async function readBoundedBytes(
  body: ReadableStream<Uint8Array> | null,
  declared: string | null,
  maxBytes: number,
): Promise<Uint8Array> {
  if (declared !== null) {
    const length = Number(declared);
    if (!Number.isSafeInteger(length) || length < 0 || length > maxBytes) {
      throw apiError("invalid_request", 413, "request body exceeds its byte limit");
    }
  }
  return readBoundedStream(body, maxBytes, () => apiError("invalid_request", 413, "request body exceeds its byte limit"));
}

async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (contentType !== "application/json") {
    throw apiError("invalid_request", 415, "Content-Type must be application/json");
  }
  const buffer = await readBoundedBytes(
    request.body,
    request.headers.get("content-length"),
    maxBytes,
  );
  if (buffer.byteLength === 0) {
    throw apiError("invalid_request", 400, "request body is invalid");
  }
  try {
    return JSON.parse(decoder.decode(buffer));
  } catch {
    throw apiError("invalid_request", 400, "request body must be valid UTF-8 JSON");
  }
}

async function readBoundedInternalJson(
  response: Response,
  maxBytes: number,
): Promise<unknown> {
  let bytes: Uint8Array;
  try {
    bytes = await readBoundedBytes(
      response.body,
      response.headers.get("content-length"),
      maxBytes,
    );
  } catch {
    throw apiError(
      "capability_security_unavailable",
      503,
      "capability authority returned an invalid response",
    );
  }
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    throw apiError(
      "capability_security_unavailable",
      503,
      "capability authority returned an invalid response",
    );
  }
}

function hasExactFields(value: Record<string, unknown>, fields: readonly string[]): boolean {
  const keys = Object.keys(value).sort();
  const expected = [...fields].sort();
  return keys.length === expected.length && keys.every((key, index) => key === expected[index]);
}

const MESSAGE_ATTACHMENT_PRESENTATION_FIELDS = [
  "durationMs", "height", "transcodingStatus", "width",
] as const;

function hasRequiredOptionalFields(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
): boolean {
  const keys = Object.keys(value);
  const allowed = new Set([...required, ...optional]);
  return required.every((field) => Object.prototype.hasOwnProperty.call(value, field)) &&
    keys.every((field) => allowed.has(field));
}

async function readAuthoritativeMessageAttachment(input: {
  attachmentAuthority: RelayR2MessageAttachmentAuthority;
  userId: string;
  channelId: string;
  messageId: string;
  attachmentId: string;
  expectedVisibilityScopeId?: string;
}): Promise<RelayV2MessageAttachmentAuthority> {
  let response: Response;
  try {
    response = await input.attachmentAuthority({
      channelId: input.channelId,
      messageId: input.messageId,
      attachmentId: input.attachmentId,
      principal: { kind: "user", id: input.userId },
    });
  } catch {
    throw apiError(
      "capability_security_unavailable",
      503,
      "message attachment authority is temporarily unavailable",
      true,
    );
  }
  const payload = await readBoundedInternalJson(
    response,
    RELAY_R2_ATTACHMENT_AUTHORITY_MAX_BYTES,
  );
  if (!response.ok) {
    throw apiError(
      response.status >= 500 ? "capability_security_unavailable" : "not_authorized",
      response.status >= 500 ? 503 : 403,
      response.status >= 500
        ? "message attachment authority is temporarily unavailable"
        : "message attachment is not available to this principal",
      response.status >= 500 && isRecord(payload) && payload.retryable === true,
    );
  }
  if (
    !isRecord(payload) ||
    !hasExactFields(payload, [
      "attachment",
      "channelId",
      "messageId",
      "object",
      "visibilityScopeId",
    ]) ||
    !isRecord(payload.attachment) ||
    !hasRequiredOptionalFields(
      payload.attachment,
      ["id", "mimeType", "name", "size", "version"],
      MESSAGE_ATTACHMENT_PRESENTATION_FIELDS,
    ) ||
    !isRecord(payload.object) ||
    !hasExactFields(payload.object, ["checksum", "contentHash", "encodedBytes", "objectKey"])
  ) {
    throw apiError(
      "capability_security_unavailable",
      503,
      "message attachment authority returned an invalid response",
    );
  }
  if (
    payload.channelId !== input.channelId || payload.messageId !== input.messageId ||
    payload.attachment.id !== input.attachmentId
  ) {
    throw apiError(
      "capability_security_unavailable",
      503,
      "message attachment authority returned an invalid binding",
    );
  }
  if (
    input.expectedVisibilityScopeId !== undefined &&
    payload.visibilityScopeId !== input.expectedVisibilityScopeId
  ) {
    throw apiError(
      "not_authorized",
      403,
      "message attachment projection scope changed",
    );
  }
  try {
    const authority = parseRelayV2MessageAttachmentAuthority({
      id: payload.attachment.id,
      name: payload.attachment.name,
      mimeType: payload.attachment.mimeType,
      size: payload.attachment.size,
      version: payload.attachment.version,
      ...(Object.prototype.hasOwnProperty.call(payload.attachment, "durationMs")
        ? { durationMs: payload.attachment.durationMs } : {}),
      ...(Object.prototype.hasOwnProperty.call(payload.attachment, "width")
        ? { width: payload.attachment.width } : {}),
      ...(Object.prototype.hasOwnProperty.call(payload.attachment, "height")
        ? { height: payload.attachment.height } : {}),
      ...(Object.prototype.hasOwnProperty.call(payload.attachment, "transcodingStatus")
        ? { transcodingStatus: payload.attachment.transcodingStatus } : {}),
      objectKey: payload.object.objectKey,
      contentHash: payload.object.contentHash,
    });
    if (
      authority.object.checksum !== payload.object.checksum ||
      authority.object.encodedBytes !== payload.object.encodedBytes
    ) {
      throw new Error("Authority attachment authority object fields disagree");
    }
    return authority;
  } catch {
    throw apiError(
      "capability_security_unavailable",
      503,
      "message attachment authority returned invalid object metadata",
    );
  }
}

async function parseProductMediaRequest(
  request: Request,
  requiredChannelId?: string,
): Promise<{ authorityChannelId: string; messageId: string; attachmentId: string }> {
  let body: unknown;
  try {
    body = await readBoundedJson(request, RELAY_PRODUCT_ATTACHMENT_MEDIA_MAX_REQUEST_BYTES);
  } catch {
    throw apiError("invalid_request", 400, "message attachment product media request is invalid");
  }
  if (!isRecord(body)) {
    throw apiError("invalid_request", 400, "message attachment product media request is invalid");
  }
  const channelId = boundedString(body.channelId, "channelId", 200);
  const messageId = boundedString(body.messageId, "messageId", 200);
  const attachmentId = boundedString(body.attachmentId, "attachmentId", 200);
  // A request outside the Run's scope is re-scoped to it, so Authority only
  // serves it when that message is readable through the scope itself — i.e.
  // when the scope is a thread and the message is its parent-channel root.
  // Every other cross-channel read still fails closed at the authority.
  const authorityChannelId =
    requiredChannelId && channelId !== requiredChannelId
      ? requiredChannelId
      : channelId;
  return { authorityChannelId, messageId, attachmentId };
}

function assertStoredR2ObjectMatches(
  object: R2Object | null,
  expected: { encodedBytes: number; contentHash: string },
): void {
  if (!object) {
    throw apiError(
      "private_storage_unavailable",
      503,
      "message attachment failed immutable storage verification",
    );
  }
  const stored = metadataFromR2Object(object);
  if (
    !stored ||
    stored.size !== expected.encodedBytes ||
    stored.checksumSha256 !== expected.contentHash
  ) {
    throw apiError(
      "private_storage_unavailable",
      503,
      "message attachment failed immutable storage verification",
    );
  }
}

function attachmentContentDisposition(name: string): string {
  const cleaned = name.replace(/[\r\n\p{Cc}]/gu, "_").slice(0, 180) || "attachment";
  const ascii = cleaned
    .replace(/[^\x20-\x7e]/gu, "_")
    .replace(/["\\]/gu, "_")
    .trim() || "attachment";
  const rfc5987 = encodeURIComponent(cleaned).replace(
    /[!'()*]/gu,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${rfc5987}`;
}

const PRODUCT_MEDIA_SANDBOX_CSP = "default-src 'none'; sandbox";

// Non-markup raster images and playable audio/video that browsers can safely
// render inline as subresources (aligned with packages/protocol/src/media-types.json;
// deliberately excludes SVG, HTML, XML, and every active document type).
const SAFE_INLINE_PRODUCT_MEDIA_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
  "video/ogg",
  "video/x-matroska",
  "video/x-msvideo",
  "video/mpeg",
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
  "audio/flac",
  "audio/ogg",
  "audio/webm",
]);

// Non-active document/data MIME types preserved only when paired with forced
// `Content-Disposition: attachment`, `nosniff`, and sandboxed CSP.
const SAFE_ATTACHMENT_ONLY_MEDIA_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "text/csv",
  "application/json",
  "application/pdf",
  "application/zip",
  "application/gzip",
  "application/octet-stream",
]);

function bareMimeType(raw: string): string {
  return raw.split(";", 1)[0]?.trim().toLowerCase() ?? "";
}

function safeProductMediaDisposition(
  rawMimeType: string,
  download: boolean,
): { contentType: string; forceAttachment: boolean } {
  const bare = bareMimeType(rawMimeType);
  if (SAFE_INLINE_PRODUCT_MEDIA_TYPES.has(bare)) {
    return { contentType: bare, forceAttachment: download };
  }
  if (SAFE_ATTACHMENT_ONLY_MEDIA_TYPES.has(bare)) {
    return { contentType: bare, forceAttachment: true };
  }
  // Fail closed for HTML, SVG, XML, JS, CSS, or unknown types so a signed
  // attachment URL can never render active content on the Hub or Web origin.
  return { contentType: "application/octet-stream", forceAttachment: true };
}

function productMediaResponseHeaders(
  attachment: Pick<RelayV2MessageAttachmentDescriptor, "id" | "name" | "mimeType" | "version" | "size">,
  contentHash: string,
  options: { download?: boolean } = {},
): Headers {
  const { contentType, forceAttachment } = safeProductMediaDisposition(
    attachment.mimeType,
    options.download === true,
  );
  const headers = new Headers({
    "content-type": contentType,
    "content-security-policy": PRODUCT_MEDIA_SANDBOX_CSP,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-xmatrix-attachment-id": attachment.id,
    "x-xmatrix-attachment-name": encodeURIComponent(attachment.name),
    "x-xmatrix-attachment-version": String(attachment.version),
    "x-xmatrix-attachment-size": String(attachment.size),
    "x-xmatrix-content-hash": contentHash,
  });
  if (forceAttachment) {
    headers.set("content-disposition", attachmentContentDisposition(attachment.name));
  }
  return headers;
}

function streamTicketSecret(signingSecret: string | undefined): Uint8Array {
  if (typeof signingSecret !== "string" || utf8ByteLength(signingSecret) < 32) {
    throw apiError(
      "capability_security_unavailable",
      503,
      "message attachment streaming is temporarily unavailable",
    );
  }
  return encoder.encode(`xmatrix-product-media-stream-v1\0${signingSecret}`);
}

async function resolveAuthoritativeProductMedia(input: {
  request: Request;
  userId: string;
  requiredChannelId?: string;
  attachmentAuthority: RelayR2MessageAttachmentAuthority;
}): Promise<{
  authorityChannelId: string;
  messageId: string;
  authority: RelayV2MessageAttachmentAuthority;
}> {
  const { authorityChannelId, messageId, attachmentId } = await parseProductMediaRequest(
    input.request,
    input.requiredChannelId,
  );
  const authority = await readAuthoritativeMessageAttachment({
    attachmentAuthority: input.attachmentAuthority,
    userId: input.userId,
    channelId: authorityChannelId,
    messageId,
    attachmentId,
  });
  return { authorityChannelId, messageId, authority };
}

async function readVerifiedR2Object(
  bucket: R2Bucket,
  expected: { objectKey: string; encodedBytes: number; contentHash: string },
  requestHeaders: Headers,
): Promise<{ object: R2ObjectBody; ranged: boolean }> {
  let object: R2ObjectBody | null;
  let ranged: boolean;
  try {
    ({ object, ranged } = await readR2Object(bucket, expected.objectKey, requestHeaders));
  } catch {
    throw apiError(
      "private_storage_unavailable",
      503,
      "message attachment failed immutable storage verification",
      true,
    );
  }
  assertStoredR2ObjectMatches(object, expected);
  return { object: object!, ranged };
}

async function headVerifiedR2Object(
  bucket: R2Bucket,
  expected: { objectKey: string; encodedBytes: number; contentHash: string },
): Promise<R2Object> {
  let head: R2Object | null;
  try {
    head = await bucket.head(expected.objectKey);
  } catch {
    throw apiError(
      "private_storage_unavailable",
      503,
      "message attachment failed immutable storage verification",
      true,
    );
  }
  assertStoredR2ObjectMatches(head, expected);
  return head!;
}

/**
 * Product UX companion to Authority channel-history read-through: stream one
 * message attachment after Authority rechecks channel ACL and selects the
 * content-addressed object. Does not require client projection readiness or
 * a Local Replica lease — those gates remain for the capability path.
 * Clients never supply object keys or hashes.
 */
export async function handleRelayV2MessageAttachmentProductMedia(input: {
  request: Request;
  userId: string;
  /**
   * The Channel an Agent Run's read is scoped to: the requested Channel when
   * the route proved the Run may act there, else its birth Channel (which, for
   * a thread, includes the parent-channel root message it references).
   */
  requiredChannelId?: string;
  attachmentAuthority: RelayR2MessageAttachmentAuthority;
  bucket: R2Bucket;
}): Promise<Response> {
  const { authority } = await resolveAuthoritativeProductMedia(input);
  const { object, ranged } = await readVerifiedR2Object(
    input.bucket,
    authority.object,
    input.request.headers,
  );
  // A `Range` request is answered in part: a large video plays from where it
  // is sought, and an interrupted download resumes.
  return r2ObjectResponse(
    object,
    ranged,
    productMediaResponseHeaders(authority.attachment, authority.object.contentHash),
  );
}

/**
 * Mints a short-lived, single-attachment signed ticket after Authority verifies
 * channel ACL so browser `<video>`, `<audio>`, and native downloads can stream
 * directly from Hub with HTTP Range (`206 Partial Content`) instead of buffering
 * the entire media file into a Blob first.
 */
export async function handleRelayV2MessageAttachmentProductMediaStreamTicket(input: {
  request: Request;
  userId: string;
  requiredChannelId?: string;
  attachmentAuthority: RelayR2MessageAttachmentAuthority;
  bucket: R2Bucket;
  signingSecret: string | undefined;
  nowMs?: number;
}): Promise<Response> {
  const secret = streamTicketSecret(input.signingSecret);
  const { authorityChannelId, messageId, authority } = await resolveAuthoritativeProductMedia(input);
  await headVerifiedR2Object(input.bucket, authority.object);
  const issuedAtSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const expiresAtSec = issuedAtSec + PRODUCT_MEDIA_STREAM_TTL_SECONDS;
  const ticket = await new SignJWT({
    media: {
      channelId: authorityChannelId,
      messageId,
      attachmentId: authority.attachment.id,
      objectKey: authority.object.objectKey,
      contentHash: authority.object.contentHash,
      encodedBytes: authority.object.encodedBytes,
      mimeType: authority.attachment.mimeType,
      name: authority.attachment.name,
      version: authority.attachment.version,
    },
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(PRODUCT_MEDIA_STREAM_ISSUER)
    .setAudience(PRODUCT_MEDIA_STREAM_AUDIENCE)
    .setSubject(input.userId)
    .setIssuedAt(issuedAtSec)
    .setExpirationTime(expiresAtSec)
    .sign(secret);
  return Response.json(
    {
      ticket,
      expiresAt: new Date(expiresAtSec * 1000).toISOString(),
      attachment: authority.attachment,
    },
    {
      status: 200,
      headers: {
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    },
  );
}

interface VerifiedStreamTicketClaims {
  userId: string;
  objectKey: string;
  contentHash: string;
  encodedBytes: number;
  expiresAtSec: number;
  attachment: Pick<RelayV2MessageAttachmentDescriptor, "id" | "name" | "mimeType" | "version" | "size">;
}

async function verifyStreamTicket(
  ticket: string | null,
  secret: Uint8Array,
  nowMs?: number,
): Promise<VerifiedStreamTicketClaims> {
  const invalid = () => apiError("not_authenticated", 401, "media stream ticket is invalid or expired");
  if (!ticket || utf8ByteLength(ticket) > PRODUCT_MEDIA_STREAM_TICKET_MAX_BYTES) throw invalid();
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(ticket, secret, {
      algorithms: ["HS256"],
      issuer: PRODUCT_MEDIA_STREAM_ISSUER,
      audience: PRODUCT_MEDIA_STREAM_AUDIENCE,
      ...(nowMs !== undefined ? { currentDate: new Date(nowMs) } : {}),
    }));
  } catch {
    throw invalid();
  }
  const userId = typeof payload.sub === "string" && payload.sub.trim() ? payload.sub.trim() : "";
  const media = isRecord(payload.media) ? payload.media : null;
  if (!userId || !media) throw invalid();
  const id = typeof media.attachmentId === "string" && media.attachmentId.trim() ? media.attachmentId.trim() : "";
  const name = typeof media.name === "string" && media.name.trim() ? media.name : "";
  const mimeType = typeof media.mimeType === "string" && media.mimeType.trim() ? media.mimeType.trim() : "";
  const contentHash = typeof media.contentHash === "string" && SHA256.test(media.contentHash) ? media.contentHash : "";
  const objectKey = typeof media.objectKey === "string" ? media.objectKey : "";
  const encodedBytes = typeof media.encodedBytes === "number" ? media.encodedBytes : 0;
  const version = typeof media.version === "number" ? media.version : 0;
  if (
    !id || !name || !mimeType || !contentHash ||
    objectKey !== `objects/${contentHash}` ||
    !Number.isSafeInteger(encodedBytes) || encodedBytes < 1 ||
    !Number.isSafeInteger(version) || version < 1
  ) {
    throw invalid();
  }
  const expiresAtSec = typeof payload.exp === "number" && Number.isSafeInteger(payload.exp) ? payload.exp : 0;
  return {
    userId,
    objectKey,
    contentHash,
    encodedBytes,
    expiresAtSec,
    attachment: { id, name, mimeType, version, size: encodedBytes },
  };
}

const STREAM_PRIVATE_CACHE_MAX_SECONDS = 300;

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  return header.split(",").some((token) => {
    const trimmed = token.trim();
    return trimmed === "*" || trimmed === etag || trimmed === `W/${etag}`;
  });
}

/**
 * Streams one message attachment authorized by a short-lived signed ticket.
 * Answers `GET` (200, 206 `Range`, or 304 `If-None-Match`) and `HEAD` directly
 * from R2 while overlapping account revocation checks with the R2 read
 * (cancelling and failing closed before any byte leaves the Worker if revoked).
 */
export async function handleRelayV2MessageAttachmentProductMediaStream(input: {
  request: Request;
  bucket: R2Bucket;
  signingSecret: string | undefined;
  isAccountRevoked?: (userId: string) => Promise<boolean>;
  nowMs?: number;
}): Promise<Response> {
  const secret = streamTicketSecret(input.signingSecret);
  const url = new URL(input.request.url);
  const claims = await verifyStreamTicket(url.searchParams.get("ticket"), secret, input.nowMs);
  const download = url.searchParams.get("download") === "1";
  const headers = productMediaResponseHeaders(claims.attachment, claims.contentHash, { download });
  const etag = `"${claims.contentHash}"`;
  headers.set("etag", etag);
  const forceDownload = download || headers.has("content-disposition");
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const cacheMaxAge = !forceDownload && claims.expiresAtSec > nowSec
    ? Math.min(STREAM_PRIVATE_CACHE_MAX_SECONDS, claims.expiresAtSec - nowSec)
    : 0;
  if (cacheMaxAge > 0) {
    headers.set("cache-control", `private, max-age=${cacheMaxAge}, immutable`);
  }

  const checkRevoked = () => input.isAccountRevoked ? input.isAccountRevoked(claims.userId) : Promise.resolve(false);

  if (
    input.request.method === "GET" &&
    !forceDownload &&
    !input.request.headers.has("range") &&
    matchesIfNoneMatch(input.request.headers.get("if-none-match"), etag)
  ) {
    if (await checkRevoked()) {
      throw apiError("not_authenticated", 401, "media stream ticket is invalid or expired");
    }
    return new Response(null, { status: 304, headers });
  }

  if (input.request.method === "HEAD") {
    const [revoked, head] = await Promise.all([
      checkRevoked(),
      headVerifiedR2Object(input.bucket, claims),
    ]);
    if (revoked) {
      throw apiError("not_authenticated", 401, "media stream ticket is invalid or expired");
    }
    headers.set("accept-ranges", "bytes");
    headers.set("content-length", String(head.size));
    return new Response(null, { status: 200, headers });
  }

  // Overlap revocation check and R2 read to cut per-Range TTFB nearly in half,
  // while strictly failing closed and cancelling the R2 stream if revoked.
  const revokedPromise = checkRevoked();
  const r2Promise = readVerifiedR2Object(input.bucket, claims, input.request.headers);
  const [revokedResult, r2Result] = await Promise.allSettled([revokedPromise, r2Promise]);
  if (revokedResult.status === "rejected") {
    if (r2Result.status === "fulfilled") {
      await r2Result.value.object.body?.cancel?.().catch(() => undefined);
    }
    throw revokedResult.reason;
  }
  if (revokedResult.value) {
    if (r2Result.status === "fulfilled") {
      await r2Result.value.object.body?.cancel?.().catch(() => undefined);
    }
    throw apiError("not_authenticated", 401, "media stream ticket is invalid or expired");
  }
  if (r2Result.status === "rejected") {
    throw r2Result.reason;
  }
  const { object, ranged } = r2Result.value;
  return r2ObjectResponse(object, ranged, headers);
}

function metadataFromR2Object(object: R2Object): RelayPrivateR2ObjectMetadata | null {
  // A multipart object has no native SHA-256; the Hub verified its bytes
  // before publishing it under the hash its metadata names.
  const customChecksum = object.customMetadata?.sha256 ?? object.customMetadata?.["xmatrix-content-hash"];
  const nativeChecksum = object.checksums?.sha256
    ? lowercaseHex(object.checksums.sha256)
    : undefined;
  const checksumSha256 = nativeChecksum || customChecksum;
  if (
    !Number.isSafeInteger(object.size) ||
    object.size < 1 ||
    typeof checksumSha256 !== "string" ||
    !SHA256.test(checksumSha256) ||
    (nativeChecksum !== undefined &&
      customChecksum !== undefined &&
      nativeChecksum !== customChecksum) ||
    typeof object.etag !== "string" ||
    object.etag.length === 0
  ) {
    return null;
  }
  return { size: object.size, checksumSha256, etag: object.etag };
}
