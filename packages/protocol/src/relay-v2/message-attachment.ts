import {
  parseRelayV2MessageAttachmentAuthorityJson,
  relayV2BlobPartBytes as mbtRelayV2BlobPartBytes,
  relayV2BlobPartCount as mbtRelayV2BlobPartCount,
  relayV2BlobUploadPathsCore,
} from "#mbt/cbor_crypto";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "../plain-record.js";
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
/** @testonly */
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
  return mbtRelayV2BlobPartBytes(encodedBytes);
}

/** How many parts a blob of `encodedBytes` is sent in; 1 means one PUT. */
export function relayV2BlobPartCount(encodedBytes: number, partBytes = RELAY_V2_BLOB_PART_BYTES): number {
  return mbtRelayV2BlobPartCount(encodedBytes, partBytes);
}

/** The Hub routes one upload intent is written through, all bound to its visibility scope. */
export function relayV2BlobUploadPaths(intentId: string, visibilityScopeId: string): {
  /** One PUT of the whole body. */
  single: string;
  /** POST: start, or resume, the multipart upload. */
  multipart: string;
  /** PUT: part `partNumber` (from 1), in order. */
  part: (partNumber: number) => string;
  /** POST: publish the verified parts as the immutable object. */
  complete: string;
} {
  const paths = relayV2BlobUploadPathsCore(intentId, visibilityScopeId);
  return {
    single: paths.single,
    multipart: paths.multipart,
    part: (partNumber: number) => `${paths.partPrefix}${partNumber}${paths.scopeSuffix}`,
    complete: paths.complete,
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

/**
 * Parses the exact metadata-only Authority authority shape. Projection importers
 * normalize their verified payload records to this shape before persisting it.
 */
export function parseRelayV2MessageAttachmentAuthority(
  value: unknown,
): RelayV2MessageAttachmentAuthority {
  const res = parseRelayV2MessageAttachmentAuthorityJson(encodeMbtSentinelJson(value));
  if (!res.ok || !res.authority) {
    throw new RelayV2MessageAttachmentProtocolError(
      res.errorCode ?? "invalid_envelope",
      res.errorMessage ?? "attachment authority is invalid",
    );
  }
  const rawAtt = res.authority.attachment;
  const rawObj = res.authority.object;
  const attachment: RelayV2MessageAttachmentDescriptor = {
    id: unshieldLoneSurrogatesInValue(rawAtt.id),
    name: unshieldLoneSurrogatesInValue(rawAtt.name),
    mimeType: unshieldLoneSurrogatesInValue(rawAtt.mimeType),
    size: rawAtt.size,
    version: rawAtt.version,
    ...(rawAtt.hasDurationMs ? { durationMs: rawAtt.durationMs } : {}),
    ...(rawAtt.hasWidth ? { width: rawAtt.width } : {}),
    ...(rawAtt.hasHeight ? { height: rawAtt.height } : {}),
    ...(rawAtt.transcodingStatus !== undefined
      ? { transcodingStatus: unshieldLoneSurrogatesInValue(rawAtt.transcodingStatus) }
      : {}),
  };
  return {
    attachment,
    object: {
      objectKey: rawObj.objectKey,
      contentHash: rawObj.contentHash,
      encodedBytes: rawObj.encodedBytes,
      checksum: rawObj.checksum,
    },
  };
}
