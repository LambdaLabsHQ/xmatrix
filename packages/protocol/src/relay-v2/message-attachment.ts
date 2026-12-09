import { requireLowercaseSha256, requireSafeIntegerRange } from "../field-validation.js";
import { utf8ByteLength } from "../hex.js";
import type { ProjectionObjectRef } from "./projection.js";
/** Product UX media read-through companion to Authority channel-history (no Local Replica required). */
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_PATH =
  "/api/relay-v2/message-attachments/product-media" as const;
/** Mints a short-lived signed stream ticket for browser-native Range playback and downloads. */
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH =
  "/api/relay-v2/message-attachments/product-media/stream-ticket" as const;
/** Streams a single attachment by signed ticket with HTTP Range (`206 Partial Content`) support. */
export const RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH =
  "/api/relay-v2/message-attachments/product-media/stream" as const;
export const RELAY_V2_BLOB_UPLOAD_INTENT_PATH =
  "/api/relay-v2/private-r2/upload-intents" as const;
export const RELAY_V2_BLOB_UPLOAD_PREFIX =
  "/api/relay-v2/private-r2/uploads" as const;
export const RELAY_V2_BLOB_REF_PATH =
  "/api/relay-v2/private-r2/blob-refs" as const;
export const RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER =
  "x-xmatrix-content-sha256" as const;
/**
 * Intermediate 32-byte SHA-256 chaining state (lowercase hex) at the start of a
 * multipart part, enabling out-of-order parallel part uploads whose end-to-end
 * SHA-256 induction chain is proved by the Hub before publishing the object.
 */
export const RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER =
  "x-xmatrix-part-sha256-state" as const;
/**
 * Maximum upload part size. Also defines the largest private blob ceiling
 * (`RELAY_V2_BLOB_MAX_PARTS * RELAY_V2_BLOB_PART_BYTES` = 625 GiB) while
 * staying below the 100 MB Cloudflare Worker request body limit.
 */
export const RELAY_V2_BLOB_PART_BYTES = 64 * 1024 * 1024;
/**
 * Default multipart part size for blobs up to 80 GiB (`10,000 * 8 MiB`).
 * Above R2's 5 MiB minimum and aligned to 64-byte SHA-256 blocks, 8 MiB parts
 * saturate mobile and high-RTT links via concurrent uploads while bounding
 * transient retry cost to 8 MiB instead of 64 MiB.
 */
export const RELAY_V2_BLOB_FAST_PART_BYTES = 8 * 1024 * 1024;
/** R2's own ceiling on the parts of one multipart upload. */
export const RELAY_V2_BLOB_MAX_PARTS = 10_000;
/**
 * The largest private blob (Channel attachment, Page media), 625 GiB: as many
 * parts as R2 takes, each as large as a Worker request may be. R2 itself stores
 * objects up to 5 TiB, but every byte reaches it through a Worker request, and
 * 10,000 parts that each fit one cannot carry more. This is the only size
 * ceiling; storage is metered per Space instead (`space_storage_usage`).
 */
export const RELAY_V2_BLOB_MAX_BYTES = RELAY_V2_BLOB_MAX_PARTS * RELAY_V2_BLOB_PART_BYTES;

/**
 * Selects the canonical part size for an upload of `encodedBytes`: 8 MiB for
 * all blobs up to 80 GiB (including single-PUT blobs <= 8 MiB), scaling up in
 * 1 MiB (64-byte-aligned) steps to 64 MiB so blobs up to 625 GiB still fit
 * within R2's 10,000-part limit.
 */
export function relayV2BlobPartBytes(encodedBytes: number): number {
  if (!Number.isSafeInteger(encodedBytes) || encodedBytes <= RELAY_V2_BLOB_MAX_PARTS * RELAY_V2_BLOB_FAST_PART_BYTES) {
    return RELAY_V2_BLOB_FAST_PART_BYTES;
  }
  const mib = 1024 * 1024;
  const needed = Math.ceil(encodedBytes / RELAY_V2_BLOB_MAX_PARTS / mib) * mib;
  return Math.min(RELAY_V2_BLOB_PART_BYTES, Math.max(RELAY_V2_BLOB_FAST_PART_BYTES, needed));
}

/** How many parts a blob of `encodedBytes` is sent in; 1 means one PUT. */
export function relayV2BlobPartCount(encodedBytes: number, partBytes = RELAY_V2_BLOB_PART_BYTES): number {
  return Math.max(1, Math.ceil(encodedBytes / partBytes));
}

/** The Hub routes one upload intent is written through, all bound to its visibility scope. */
export function relayV2BlobUploadPaths(intentId: string, visibilityScopeId: string) {
  const base = `${RELAY_V2_BLOB_UPLOAD_PREFIX}/${encodeURIComponent(intentId)}`;
  const scope = `/scope/${encodeURIComponent(visibilityScopeId)}`;
  return {
    /** One PUT of the whole body. */
    single: `${base}${scope}`,
    /** POST: start, or resume, the multipart upload. */
    multipart: `${base}/multipart${scope}`,
    /** PUT: part `partNumber` (from 1), in order. */
    part: (partNumber: number) => `${base}/multipart/parts/${partNumber}${scope}`,
    /** POST: publish the verified parts as the immutable object. */
    complete: `${base}/multipart/complete${scope}`,
  };
}

export interface RelayV2MessageAttachmentDescriptor {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  version: number;
  durationMs?: number;
  width?: number;
  height?: number;
  /** Open presentation state; consumers must tolerate future values. */
  transcodingStatus?: string;
}

/** Short-lived signed URL ticket returned by `stream-ticket` for native `<video>`/`<audio>` streaming. */
export interface RelayV2MessageAttachmentStreamTicket {
  ticket: string;
  expiresAt: string;
  attachment: RelayV2MessageAttachmentDescriptor;
}

/** Canonical metadata selected by Authority; no client-provided object coordinates are accepted. */
export interface RelayV2MessageAttachmentAuthority {
  attachment: RelayV2MessageAttachmentDescriptor;
  object: ProjectionObjectRef;
}

export class RelayV2MessageAttachmentProtocolError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "RelayV2MessageAttachmentProtocolError";
  }
}

function fail(code: string, message: string): never {
  throw new RelayV2MessageAttachmentProtocolError(code, message);
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("invalid_envelope", `${field} must be an object`);
  }
  return value as Record<string, unknown>;
}

function exactFieldsWithOptional(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  field: string,
): void {
  const keys = Object.keys(value);
  const allowed = new Set([...required, ...optional]);
  if (required.some((key) => !Object.prototype.hasOwnProperty.call(value, key)) ||
      keys.some((key) => !allowed.has(key))) {
    fail("invalid_envelope", `${field} contains missing or unexpected fields`);
  }
}

function boundedString(value: unknown, field: string, maxBytes = 200): string {
  if (
    typeof value !== "string" || value.length === 0 || value !== value.trim() ||
    utf8ByteLength(value) > maxBytes || /\p{Cc}/u.test(value)
  ) {
    fail("invalid_envelope", `${field} is invalid`);
  }
  return value;
}

function integer(value: unknown, field: string, minimum = 0, maximum = Number.MAX_SAFE_INTEGER): number {
  return requireSafeIntegerRange(value, minimum, maximum, () =>
    new RelayV2MessageAttachmentProtocolError("invalid_envelope", `${field} is outside its allowed range`));
}

function sha256(value: unknown, field: string): string {
  return requireLowercaseSha256(value, () =>
    new RelayV2MessageAttachmentProtocolError("invalid_envelope", `${field} must be a lowercase SHA-256 digest`));
}

const ATTACHMENT_PRESENTATION_FIELDS = [
  "durationMs", "height", "transcodingStatus", "width",
] as const;

function parseAttachmentPresentation(
  value: Record<string, unknown>,
  field: string,
): Pick<RelayV2MessageAttachmentDescriptor,
  "durationMs" | "height" | "transcodingStatus" | "width"> {
  return {
    ...(Object.prototype.hasOwnProperty.call(value, "durationMs")
      ? { durationMs: integer(value.durationMs, `${field}.durationMs`) } : {}),
    ...(Object.prototype.hasOwnProperty.call(value, "width")
      ? { width: integer(value.width, `${field}.width`, 1) } : {}),
    ...(Object.prototype.hasOwnProperty.call(value, "height")
      ? { height: integer(value.height, `${field}.height`, 1) } : {}),
    ...(Object.prototype.hasOwnProperty.call(value, "transcodingStatus")
      ? { transcodingStatus: boundedString(
          value.transcodingStatus,
          `${field}.transcodingStatus`,
          128,
        ) }
      : {}),
  };
}

/**
 * Parses the exact metadata-only Authority authority shape. Projection importers
 * normalize their verified payload records to this shape before persisting it.
 */
export function parseRelayV2MessageAttachmentAuthority(
  value: unknown,
): RelayV2MessageAttachmentAuthority {
  const input = record(value, "attachment authority");
  exactFieldsWithOptional(input, [
    "contentHash",
    "id",
    "mimeType",
    "name",
    "objectKey",
    "size",
    "version",
  ], ATTACHMENT_PRESENTATION_FIELDS, "attachment authority");
  const contentHash = sha256(input.contentHash, "attachment authority.contentHash");
  const objectKey = boundedString(input.objectKey, "attachment authority.objectKey", 512);
  const attachment: RelayV2MessageAttachmentDescriptor = {
    id: boundedString(input.id, "attachment authority.id"),
    name: boundedString(input.name, "attachment authority.name", 512),
    mimeType: boundedString(input.mimeType, "attachment authority.mimeType", 200),
    size: integer(
      input.size,
      "attachment authority.size",
      1,
      RELAY_V2_BLOB_MAX_BYTES,
    ),
    version: integer(input.version, "attachment authority.version", 1),
    ...parseAttachmentPresentation(input, "attachment authority"),
  };
  if (objectKey !== `objects/${contentHash}`) {
    fail("integrity_mismatch", "message attachment authority object reference is noncanonical");
  }
  return {
    attachment,
    object: {
      objectKey,
      contentHash,
      encodedBytes: attachment.size,
      checksum: contentHash,
    },
  };
}
