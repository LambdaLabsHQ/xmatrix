import {
  immutableContentObjectKey,
  lowercaseHex,
  mediaTypeOf,
  PAGE_MEDIA_OWNER_KIND,
  pageFileReference,
  pageMediaRefId,
  pageMediaReference,
  spaceVisibilityScope,
} from "@xmatrix/protocol";
import { ServiceUnavailable } from "./error-contract";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import type { Env } from "./types";

/** Maximum single Notion attachment size persisted to R2 (25 MiB). */
export const MAX_NOTION_MIGRATION_MEDIA_BYTES = 25 * 1024 * 1024;

const ALLOWED_NOTION_FILE_HOST = /(?:^|\.)(?:amazonaws\.com|notion\.so|notion-static\.com|notion\.site)$/iu;

export interface StoredNotionAttachment {
  readonly url: string;
  readonly inlineImage: boolean;
  readonly contentHash: string;
  readonly bytes: number;
  readonly mimeType: string;
}

/** Validates that a Notion-hosted `file` URL is safe to fetch server-side (SSRF guard). */
export function isAllowedNotionMediaUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || /^\d+(?:\.\d+){3}$/u.test(host) || host.includes(":")) return false;
  return ALLOWED_NOTION_FILE_HOST.test(host);
}

/** Downloads a Notion-hosted expiring file URL with strict SSRF and size bounds. */
export async function downloadNotionHostedMedia(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ readonly bytes: Uint8Array; readonly mimeType: string }> {
  if (!isAllowedNotionMediaUrl(url)) {
    throw new Error("Blocked disallowed Notion media host");
  }
  const response = await fetchImpl(url, { method: "GET", redirect: "manual" });
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) throw new Error("Notion media redirect missing location");
    const nextUrl = new URL(location, url).toString();
    if (!isAllowedNotionMediaUrl(nextUrl)) throw new Error("Blocked Notion media redirect to disallowed host");
    const followed = await fetchImpl(nextUrl, { method: "GET", redirect: "error" });
    if (!followed.ok) throw new Error(`Notion media download returned HTTP ${followed.status}`);
    return readBoundedMediaResponse(followed);
  }
  if (!response.ok) {
    throw new Error(`Notion media download returned HTTP ${response.status}`);
  }
  return readBoundedMediaResponse(response);
}

async function readBoundedMediaResponse(response: Response): Promise<{ readonly bytes: Uint8Array; readonly mimeType: string }> {
  const declared = response.headers.get("content-length");
  if (declared && /^\d+$/u.test(declared) && Number(declared) > MAX_NOTION_MIGRATION_MEDIA_BYTES) {
    throw new Error(`Notion attachment exceeds ${Math.round(MAX_NOTION_MIGRATION_MEDIA_BYTES / (1024 * 1024))} MiB limit`);
  }
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_NOTION_MIGRATION_MEDIA_BYTES) {
      throw new Error("Notion attachment is empty or exceeds size limit");
    }
    return { bytes: buf, mimeType: response.headers.get("content-type") ?? "" };
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_NOTION_MIGRATION_MEDIA_BYTES) {
        await reader.cancel();
        throw new Error(`Notion attachment exceeds ${Math.round(MAX_NOTION_MIGRATION_MEDIA_BYTES / (1024 * 1024))} MiB limit`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) throw new Error("Notion attachment is empty");
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, mimeType: response.headers.get("content-type") ?? "" };
}

/**
 * Persists a Notion attachment (inline image/video or downloadable file) into the target
 * Space's private R2 bucket and commits its `page_media` reference in PostgreSQL.
 */
export async function storeNotionMigrationAttachment(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly pageId: string;
    readonly actorUserId: string;
    readonly bytes: Uint8Array;
    readonly mimeType: string;
    readonly filename: string;
  },
): Promise<StoredNotionAttachment> {
  if (input.bytes.byteLength === 0 || input.bytes.byteLength > MAX_NOTION_MIGRATION_MEDIA_BYTES) {
    throw new Error(`Attachment size must be between 1 byte and ${Math.round(MAX_NOTION_MIGRATION_MEDIA_BYTES / (1024 * 1024))} MiB`);
  }
  const bucket = env.RELAY_PAYLOAD_BUCKET;
  if (!bucket) {
    throw new ServiceUnavailable("private_storage_unavailable", "Private attachment storage is unavailable");
  }
  const safeBytes = new Uint8Array(input.bytes);
  const digestBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", safeBytes));
  const contentHash = lowercaseHex(digestBytes);
  const resolvedMime = mediaTypeOf(input.mimeType, input.filename);
  const mediaRef = pageMediaReference(contentHash, resolvedMime);
  const fileRef = mediaRef ? null : pageFileReference(contentHash, resolvedMime, input.filename);
  const url = mediaRef ?? fileRef;
  if (!url) throw new Error("Could not build page attachment reference");

  const scopeId = spaceVisibilityScope(input.spaceId);
  const objectKey = immutableContentObjectKey(scopeId, contentHash);
  const refId = pageMediaRefId(input.pageId, contentHash);

  await bucket.put(objectKey, input.bytes, {
    onlyIf: { etagDoesNotMatch: "*" },
    sha256: contentHash,
    customMetadata: { "xmatrix-content-hash": contentHash },
  });

  const content = relayContentRepository(env);
  const principal = { kind: "user" as const, id: input.actorUserId };
  const now = Date.now();
  const intentId = `notion-media:${input.pageId}:${contentHash.slice(0, 24)}`.slice(0, 150);
  const intent = await content.createIntent({
    requestId: crypto.randomUUID(),
    commandId: `notion-media-intent:${input.spaceId}:${refId}`,
    intentId,
    scopeId,
    contentHash,
    encodedBytes: input.bytes.byteLength,
    expiresAt: new Date(now + 15 * 60_000).toISOString(),
    principal,
  });
  const intentVersion = Number(intent.version ?? 1);
  await content.commitRef({
    requestId: crypto.randomUUID(),
    commandId: `notion-media-ref:${input.spaceId}:${refId}`,
    intentId,
    expectedIntentVersion: intentVersion,
    refId,
    ownerKind: PAGE_MEDIA_OWNER_KIND,
    ownerId: input.pageId,
    scopeId,
    objectKey,
    checksum: contentHash,
    encodedBytes: input.bytes.byteLength,
    verifiedAt: new Date(now).toISOString(),
    principal,
  });

  return {
    url,
    inlineImage: mediaRef !== null,
    contentHash,
    bytes: input.bytes.byteLength,
    mimeType: resolvedMime,
  };
}
