import * as mbt from "#mbt/connectors_and_product_core";
import { ControlError } from "@xmatrix/db";
import { lowercaseHex, SAFE_ATTACHMENT_ONLY_MEDIA_TYPES, SAFE_INLINE_PRODUCT_MEDIA_TYPES, utf8ByteLength } from "@xmatrix/protocol";
import {
  parseRelayV2MessageAttachmentAuthority,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH as PROTOCOL_PRODUCT_MEDIA_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH as PROTOCOL_PRODUCT_MEDIA_STREAM_PATH,
  RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH as PROTOCOL_PRODUCT_MEDIA_STREAM_TICKET_PATH,
  type RelayV2MessageAttachmentAuthority, type RelayV2MessageAttachmentDescriptor,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import { SignJWT, jwtVerify } from "jose";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { r2ObjectResponse, readR2Object } from "./r2-range-response";
import { readBoundedStream } from "./read-bounded-stream";
import type { RelayPrivateR2ObjectMetadata } from "./relay-r2-download-gateway.ts";

const decoder = new TextDecoder("utf-8", { fatal: true }), encoder = new TextEncoder();
const AUTH_MAX_BYTES = 16 * 1024, REQ_MAX_BYTES = 4 * 1024, TICKET_TTL_SEC = 15 * 60;
const STREAM_ISSUER = "xmatrix-hub", STREAM_AUDIENCE = "xmatrix-product-media-stream";

export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH = PROTOCOL_PRODUCT_MEDIA_PATH;
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH = PROTOCOL_PRODUCT_MEDIA_STREAM_TICKET_PATH;
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH = PROTOCOL_PRODUCT_MEDIA_STREAM_PATH;

export type RelayR2PrivateApiErrorCode =
  | "invalid_request" | "not_authenticated" | "not_authorized"
  | "migration_disabled" | "capability_security_unavailable" | "private_storage_unavailable";

export class RelayR2PrivateApiError extends ControlError {
  declare readonly code: RelayR2PrivateApiErrorCode;
  override name = "RelayR2PrivateApiError";
  constructor(code: RelayR2PrivateApiErrorCode, status: number, message: string, retryable = false) {
    super(code, status, message, retryable);
  }
}

export type RelayR2MessageAttachmentAuthority = (input: {
  channelId: string; messageId: string; attachmentId: string; principal: { kind: "user"; id: string };
}) => Promise<Response>;

const apiError = (code: RelayR2PrivateApiErrorCode, status: number, message: string, retryable = false) =>
  new RelayR2PrivateApiError(code, status, message, retryable);

async function readBoundedBytes(body: ReadableStream<Uint8Array> | null, declared: string | null, maxBytes: number): Promise<Uint8Array> {
  if (!mbt.r2ValidateContentLength(declared !== null, declared ?? "", maxBytes)) throw apiError("invalid_request", 413, "request body exceeds its byte limit");
  return readBoundedStream(body, maxBytes, () => apiError("invalid_request", 413, "request body exceeds its byte limit"));
}

async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!mbt.r2ValidateContentType(request.headers.get("content-type") ?? "")) throw apiError("invalid_request", 415, "Content-Type must be application/json");
  const buffer = await readBoundedBytes(request.body, request.headers.get("content-length"), maxBytes);
  if (buffer.byteLength === 0) throw apiError("invalid_request", 400, "request body is invalid");
  try { return JSON.parse(decoder.decode(buffer)); } catch { throw apiError("invalid_request", 400, "request body must be valid UTF-8 JSON"); }
}

async function readAuthoritativeMessageAttachment(input: {
  attachmentAuthority: RelayR2MessageAttachmentAuthority; userId: string; channelId: string;
  messageId: string; attachmentId: string; expectedVisibilityScopeId?: string;
}): Promise<RelayV2MessageAttachmentAuthority> {
  let response: Response;
  try {
    response = await input.attachmentAuthority({ channelId: input.channelId, messageId: input.messageId, attachmentId: input.attachmentId, principal: { kind: "user", id: input.userId } });
  } catch { throw apiError("capability_security_unavailable", 503, "message attachment authority is temporarily unavailable", true); }
  let payload: unknown;
  try { payload = JSON.parse(decoder.decode(await readBoundedBytes(response.body, response.headers.get("content-length"), AUTH_MAX_BYTES))); } catch {
    throw apiError("capability_security_unavailable", 503, "capability authority returned an invalid response");
  }
  const check = JSON.parse(mbt.r2ValidateAuthorityResponseJson(
    response.ok, response.status, shieldJson(payload).json, input.channelId, input.messageId, input.attachmentId,
    input.expectedVisibilityScopeId !== undefined, input.expectedVisibilityScopeId ?? "",
  )) as { ok: boolean; code?: RelayR2PrivateApiErrorCode; status?: number; error?: string; retryable?: boolean };
  if (!check.ok) throw apiError(check.code ?? "capability_security_unavailable", check.status ?? 503, check.error ?? "message attachment authority returned an invalid response", Boolean(check.retryable));
  const rec = payload as { attachment: Record<string, unknown>; object: Record<string, unknown> };
  try {
    const authority = parseRelayV2MessageAttachmentAuthority({ ...rec.attachment, objectKey: rec.object.objectKey, contentHash: rec.object.contentHash });
    if (authority.object.checksum !== rec.object.checksum || authority.object.encodedBytes !== rec.object.encodedBytes) throw new Error("mismatch");
    return authority;
  } catch { throw apiError("capability_security_unavailable", 503, "message attachment authority returned invalid object metadata"); }
}

function assertStoredR2ObjectMatches(object: R2Object | null, expected: { encodedBytes: number; contentHash: string }): RelayPrivateR2ObjectMetadata {
  const nativeSha = object?.checksums?.sha256 ? lowercaseHex(object.checksums.sha256) : undefined;
  const customSha = object?.customMetadata?.sha256 ?? object?.customMetadata?.["xmatrix-content-hash"];
  const etag = typeof object?.etag === "string" ? object.etag : "";
  if (!mbt.r2ValidateStoredObjectMetadata(
    Boolean(object), object?.size ?? 0, nativeSha !== undefined, nativeSha ?? "",
    customSha !== undefined, customSha ?? "", etag, expected.encodedBytes, expected.contentHash,
  )) throw apiError("private_storage_unavailable", 503, "message attachment failed immutable storage verification");
  return { size: object!.size, checksumSha256: nativeSha ?? customSha!, etag };
}

function productMediaResponseHeaders(
  attachment: Pick<RelayV2MessageAttachmentDescriptor, "id" | "name" | "mimeType" | "version" | "size">,
  contentHash: string, download = false,
): Headers {
  const bare = mbt.r2BareMimeType(attachment.mimeType), sName = shieldText(attachment.name);
  const built = unshieldValue(JSON.parse(mbt.r2BuildProductMediaHeadersJson(
    attachment.id, sName.text, bare, SAFE_INLINE_PRODUCT_MEDIA_TYPES.has(bare), SAFE_ATTACHMENT_ONLY_MEDIA_TYPES.has(bare),
    attachment.version, attachment.size, contentHash, download,
  )) as { headers: Record<string, string> }, sName.shielded);
  return new Headers(built.headers);
}

function streamTicketSecret(signingSecret: string | undefined): Uint8Array {
  if (typeof signingSecret !== "string" || !mbt.r2IsValidSigningSecret(signingSecret)) {
    throw apiError("capability_security_unavailable", 503, "message attachment streaming is temporarily unavailable");
  }
  return encoder.encode(`xmatrix-product-media-stream-v1\0${signingSecret}`);
}

async function resolveAuthoritativeProductMedia(input: {
  request: Request; userId: string; requiredChannelId?: string; attachmentAuthority: RelayR2MessageAttachmentAuthority;
}) {
  let body: unknown;
  try { body = await readBoundedJson(input.request, REQ_MAX_BYTES); } catch {
    throw apiError("invalid_request", 400, "message attachment product media request is invalid");
  }
  const sBody = shieldJson(body);
  const req = unshieldValue(JSON.parse(mbt.r2ValidateProductMediaRequestJson(
    sBody.json, input.requiredChannelId !== undefined, input.requiredChannelId ?? "",
  )) as { ok: boolean; authorityChannelId?: string; messageId?: string; attachmentId?: string; error?: string }, sBody.shielded);
  if (!req.ok) throw apiError("invalid_request", 400, req.error ?? "message attachment product media request is invalid");
  const authority = await readAuthoritativeMessageAttachment({
    attachmentAuthority: input.attachmentAuthority, userId: input.userId,
    channelId: req.authorityChannelId!, messageId: req.messageId!, attachmentId: req.attachmentId!,
  });
  return { authorityChannelId: req.authorityChannelId!, messageId: req.messageId!, authority };
}

async function readVerifiedR2Object(bucket: R2Bucket, expected: { objectKey: string; encodedBytes: number; contentHash: string }, requestHeaders: Headers) {
  let object: R2ObjectBody | null, ranged: boolean;
  try { ({ object, ranged } = await readR2Object(bucket, expected.objectKey, requestHeaders)); } catch {
    throw apiError("private_storage_unavailable", 503, "message attachment failed immutable storage verification", true);
  }
  assertStoredR2ObjectMatches(object, expected);
  return { object: object!, ranged };
}

async function headVerifiedR2Object(bucket: R2Bucket, expected: { objectKey: string; encodedBytes: number; contentHash: string }): Promise<RelayPrivateR2ObjectMetadata> {
  let head: R2Object | null;
  try { head = await bucket.head(expected.objectKey); } catch {
    throw apiError("private_storage_unavailable", 503, "message attachment failed immutable storage verification", true);
  }
  return assertStoredR2ObjectMatches(head, expected);
}

export async function handleRelayV2MessageAttachmentProductMedia(input: {
  request: Request; userId: string; requiredChannelId?: string; attachmentAuthority: RelayR2MessageAttachmentAuthority; bucket: R2Bucket;
}): Promise<Response> {
  const { authority } = await resolveAuthoritativeProductMedia(input);
  const { object, ranged } = await readVerifiedR2Object(input.bucket, authority.object, input.request.headers);
  return r2ObjectResponse(object, ranged, productMediaResponseHeaders(authority.attachment, authority.object.contentHash));
}

export async function handleRelayV2MessageAttachmentProductMediaStreamTicket(input: {
  request: Request; userId: string; requiredChannelId?: string; attachmentAuthority: RelayR2MessageAttachmentAuthority;
  bucket: R2Bucket; signingSecret: string | undefined; nowMs?: number;
}): Promise<Response> {
  const secret = streamTicketSecret(input.signingSecret);
  const { authorityChannelId, messageId, authority } = await resolveAuthoritativeProductMedia(input);
  await headVerifiedR2Object(input.bucket, authority.object);
  const issuedAtSec = Math.floor((input.nowMs ?? Date.now()) / 1000), expiresAtSec = issuedAtSec + TICKET_TTL_SEC;
  const sA = shieldJson(authority.attachment), sO = shieldJson(authority.object);
  const claims = unshieldValue(JSON.parse(mbt.r2BuildStreamTicketMediaJson(authorityChannelId, messageId, sA.json, sO.json)) as Record<string, unknown>, sA.shielded || sO.shielded);
  const ticket = await new SignJWT(claims).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuer(STREAM_ISSUER)
    .setAudience(STREAM_AUDIENCE).setSubject(input.userId).setIssuedAt(issuedAtSec).setExpirationTime(expiresAtSec).sign(secret);
  return Response.json(
    { ticket, expiresAt: new Date(expiresAtSec * 1000).toISOString(), attachment: authority.attachment },
    { status: 200, headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff" } },
  );
}

interface VerifiedStreamTicketClaims {
  userId: string; objectKey: string; contentHash: string; encodedBytes: number; expiresAtSec: number;
  attachment: Pick<RelayV2MessageAttachmentDescriptor, "id" | "name" | "mimeType" | "version" | "size">;
}

export async function handleRelayV2MessageAttachmentProductMediaStream(input: {
  request: Request; bucket: R2Bucket; signingSecret: string | undefined;
  isAccountRevoked?: (userId: string) => Promise<boolean>; nowMs?: number;
}): Promise<Response> {
  const invalid = () => apiError("not_authenticated", 401, "media stream ticket is invalid or expired");
  const secret = streamTicketSecret(input.signingSecret), url = new URL(input.request.url), ticket = url.searchParams.get("ticket");
  if (!ticket || utf8ByteLength(ticket) > REQ_MAX_BYTES) throw invalid();
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(ticket, secret, {
      algorithms: ["HS256"], issuer: STREAM_ISSUER, audience: STREAM_AUDIENCE,
      ...(input.nowMs !== undefined ? { currentDate: new Date(input.nowMs) } : {}),
    }));
  } catch { throw invalid(); }
  const sP = shieldJson(payload);
  const claims = unshieldValue(JSON.parse(mbt.r2ValidateStreamTicketClaimsJson(sP.json)) as { ok: boolean } & VerifiedStreamTicketClaims, sP.shielded);
  if (!claims.ok) throw invalid();
  const download = url.searchParams.get("download") === "1";
  const headers = productMediaResponseHeaders(claims.attachment, claims.contentHash, download);
  const etag = `"${claims.contentHash}"`;
  headers.set("etag", etag);
  const plan = JSON.parse(mbt.r2PlanStreamCacheAndConditionalJson(
    input.request.method, download || headers.has("content-disposition"), claims.expiresAtSec,
    Math.floor((input.nowMs ?? Date.now()) / 1000), input.request.headers.has("range"),
    input.request.headers.get("if-none-match") ?? "", etag,
  )) as { cacheControl: string; is304: boolean; isHead: boolean };
  if (plan.cacheControl) headers.set("cache-control", plan.cacheControl);
  const checkRevoked = () => input.isAccountRevoked ? input.isAccountRevoked(claims.userId) : Promise.resolve(false);
  if (plan.is304) { if (await checkRevoked()) throw invalid(); return new Response(null, { status: 304, headers }); }
  if (plan.isHead) {
    const [revoked, head] = await Promise.all([checkRevoked(), headVerifiedR2Object(input.bucket, claims)]);
    if (revoked) throw invalid();
    headers.set("accept-ranges", "bytes");
    headers.set("content-length", String(head.size));
    return new Response(null, { status: 200, headers });
  }
  const [revokedResult, r2Result] = await Promise.allSettled([checkRevoked(), readVerifiedR2Object(input.bucket, claims, input.request.headers)]);
  if (revokedResult.status === "rejected" || revokedResult.value) {
    if (r2Result.status === "fulfilled") await r2Result.value.object.body?.cancel?.().catch(() => undefined);
    if (revokedResult.status === "rejected") throw revokedResult.reason;
    throw invalid();
  }
  if (r2Result.status === "rejected") throw r2Result.reason;
  return r2ObjectResponse(r2Result.value.object, r2Result.value.ranged, headers);
}
