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
import { ControlError, type PostgresContentRepository } from "@xmatrix/db";
import { ProviderRequestError } from "./connectors/http";
import { ServiceUnavailable } from "./error-contract";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import type { Env } from "./types";

/** Maximum single Notion attachment size persisted to R2 (25 MiB). */
export const MAX_NOTION_MIGRATION_MEDIA_BYTES = 25 * 1024 * 1024;

export class NotionMigrationError extends ControlError {
  override name = "NotionMigrationError";
}

const NOTION_RETRY_MAX_ATTEMPTS = 3;
const NOTION_RETRY_MIN_MS = 50;
const NOTION_RETRY_MAX_MS = 10_000;
const NOTION_RETRY_BACKOFF_MS = [350, 1_000, 2_500] as const;

function isRetryableNotionStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function notionRetryDelayMs(error: unknown, attempt: number): number | null {
  if (!(error instanceof ProviderRequestError) || !isRetryableNotionStatus(error.status) || attempt >= NOTION_RETRY_MAX_ATTEMPTS) {
    return null;
  }
  const fallback = NOTION_RETRY_BACKOFF_MS[Math.min(attempt, NOTION_RETRY_BACKOFF_MS.length - 1)]!;
  const rawDelay = typeof error.retryAfterMs === "number" && Number.isFinite(error.retryAfterMs)
    ? error.retryAfterMs
    : fallback;
  return Math.min(Math.max(rawDelay, NOTION_RETRY_MIN_MS), NOTION_RETRY_MAX_MS);
}

/** Bounded retry wrapper for Notion API calls honoring `Retry-After` on 429 and transient 5xx. */
export async function callWithNotionRetry<T>(
  operation: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await operation();
    } catch (error) {
      const waitMs = notionRetryDelayMs(error, attempt);
      if (waitMs === null) throw error;
      attempt += 1;
      await sleep(waitMs);
    }
  }
}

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

export type NotionMigrationMediaContent = Pick<PostgresContentRepository, "readRef" | "createIntent" | "commitRef">;

/**
 * Persists a Notion attachment (inline image/video or downloadable file) into the target
 * Space's private R2 bucket and commits its `page_media` reference in PostgreSQL.
 * Idempotent across retries and `--on-duplicate update` re-imports: an already committed
 * reference for `(pageId, contentHash)` is reused without failing with 409.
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
    readonly content?: NotionMigrationMediaContent;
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

  await bucket.put(objectKey, safeBytes, {
    onlyIf: { etagDoesNotMatch: "*" },
    sha256: contentHash,
    customMetadata: { "xmatrix-content-hash": contentHash },
  });

  const content = input.content ?? relayContentRepository(env);
  const principal = { kind: "user" as const, id: input.actorUserId };

  // Reuse an already-committed ref for `(pageId, contentHash)` cleanly on re-import.
  let alreadyCommitted = false;
  try {
    const existing = await content.readRef({
      requestId: crypto.randomUUID(),
      refId,
      principal,
    });
    if (
      existing
      && existing.objectKey === objectKey
      && existing.checksum === contentHash
      && Number(existing.encodedBytes) === safeBytes.byteLength
    ) {
      alreadyCommitted = true;
    }
  } catch (error) {
    if (!(error instanceof ControlError && error.status === 404)) {
      throw error;
    }
  }

  if (!alreadyCommitted) {
    const now = Date.now();
    // Fresh per-attempt command & intent IDs avoid 409 command_reused when retrying
    // with new expiry/verifiedAt timestamps; refId still deduplicates the committed row.
    const attempt = lowercaseHex(crypto.getRandomValues(new Uint8Array(6)));
    const intentId = `notion-media:${input.pageId}:${contentHash.slice(0, 16)}:${attempt}`.slice(0, 150);
    const intent = await content.createIntent({
      requestId: crypto.randomUUID(),
      commandId: `notion-media-intent:${input.spaceId}:${refId}:${attempt}`,
      intentId,
      scopeId,
      contentHash,
      encodedBytes: safeBytes.byteLength,
      expiresAt: new Date(now + 15 * 60_000).toISOString(),
      principal,
    });
    const intentVersion = Number(intent.version ?? 1);
    await content.commitRef({
      requestId: crypto.randomUUID(),
      commandId: `notion-media-ref:${input.spaceId}:${refId}:${attempt}`,
      intentId,
      expectedIntentVersion: intentVersion,
      refId,
      ownerKind: PAGE_MEDIA_OWNER_KIND,
      ownerId: input.pageId,
      scopeId,
      objectKey,
      checksum: contentHash,
      encodedBytes: safeBytes.byteLength,
      verifiedAt: new Date(now).toISOString(),
      principal,
    });
  }

  return {
    url,
    inlineImage: mediaRef !== null,
    contentHash,
    bytes: safeBytes.byteLength,
    mimeType: resolvedMime,
  };
}
