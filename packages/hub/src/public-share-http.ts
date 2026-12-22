import { unifiedSharePath } from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import { shareSiteOrigin } from "./deployment-origins";
import { sendPageShareEmails } from "./page-share-email";
import { waitUntilSafe, type HubContext } from "./route-helpers";

/**
 * Shared HTTP validation helpers (`ETag`, `If-None-Match`, `HEAD` / `304`) for
 * public share endpoints (`/api/public/pages/*` and `/api/public/channels/*`).
 */

function normalizeEtagToken(token: string): string {
  const trimmed = token.trim();
  const withoutWeak = trimmed.startsWith("W/") || trimmed.startsWith("w/") ? trimmed.slice(2).trim() : trimmed;
  return withoutWeak.startsWith("\"") && withoutWeak.endsWith("\"") && withoutWeak.length >= 2
    ? withoutWeak.slice(1, -1)
    : withoutWeak;
}

export function etagMatchesHeader(ifNoneMatch: string | null | undefined, etag: string): boolean {
  if (!ifNoneMatch || !etag) return false;
  const target = normalizeEtagToken(etag);
  return ifNoneMatch.split(",").some((part) => {
    const trimmed = part.trim();
    return trimmed === "*" || normalizeEtagToken(trimmed) === target;
  });
}

export function publicShareHeaders(input: {
  readonly etag?: string;
  readonly canonicalSegment?: string;
  readonly stage: "hub-head" | "hub-read";
  readonly startedAt: number;
}): Record<string, string> {
  const elapsedMs = Math.max(0, Math.round(Date.now() - input.startedAt));
  return {
    "cache-control": "public, max-age=0, must-revalidate",
    ...(input.etag ? { etag: input.etag } : {}),
    ...(input.canonicalSegment ? { "x-xmatrix-canonical-segment": input.canonicalSegment } : {}),
    "server-timing": `${input.stage};dur=${elapsedMs}`,
  };
}

export function publicShareHeadResponse(
  ifNoneMatch: string | null | undefined,
  input: { readonly etag: string; readonly canonicalSegment: string; readonly startedAt: number },
): Response {
  const headers = publicShareHeaders({
    etag: input.etag,
    canonicalSegment: input.canonicalSegment,
    stage: "hub-head",
    startedAt: input.startedAt,
  });
  const status = etagMatchesHeader(ifNoneMatch, input.etag) ? 304 : 200;
  return new Response(null, { status, headers });
}

const DEFAULT_PRODUCTION_SITE_ORIGIN = "https://xmatrix.page";
const DEFAULT_PRODUCTION_INDEXNOW_KEY = "71d38a28828cfa8a824127e9320a4668";
const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const INDEXNOW_TIMEOUT_MS = 3_000;

/**
 * Best-effort bounded IndexNow notification when a public Page or Flow is published on production.
 * Never throws or blocks the caller; skips non-production origins unless an explicit key is configured.
 */
export function notifyPublicShareIndexNow(input: {
  readonly siteOrigin: string;
  readonly canonicalPath: string;
  readonly indexNowKey?: string | null;
  readonly fetchImpl?: typeof fetch;
}): Promise<boolean> {
  let origin: URL;
  try {
    origin = new URL(input.siteOrigin);
  } catch {
    return Promise.resolve(false);
  }
  const explicitKey = typeof input.indexNowKey === "string" ? input.indexNowKey.trim() : "";
  const key = explicitKey || (origin.origin === DEFAULT_PRODUCTION_SITE_ORIGIN ? DEFAULT_PRODUCTION_INDEXNOW_KEY : "");
  if (!key || !/^[A-Za-z0-9-]{8,128}$/u.test(key)) return Promise.resolve(false);
  if (!input.canonicalPath.startsWith("/p/") && !input.canonicalPath.startsWith("/f/")) return Promise.resolve(false);
  const url = new URL(input.canonicalPath, origin).href;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), INDEXNOW_TIMEOUT_MS);
  const fetchFn = input.fetchImpl ?? fetch;
  return fetchFn(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: origin.host,
      key,
      keyLocation: `${origin.origin}/${key}.txt`,
      urlList: [url],
    }),
    signal: controller.signal,
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => clearTimeout(timer));
}

/** Parses optional publication mutation fields; returns null when none are provided. */
export function parsePublicationPatch(body: Record<string, unknown>): {
  readonly published?: boolean;
  readonly publicSlug?: string | null;
  readonly publicHistoryEnabled?: boolean;
} | null {
  const published = typeof body.published === "boolean" ? body.published : undefined;
  const publicSlug = "publicSlug" in body
    ? (typeof body.publicSlug === "string" || body.publicSlug === null ? body.publicSlug : undefined)
    : undefined;
  const publicHistoryEnabled = typeof body.publicHistoryEnabled === "boolean" ? body.publicHistoryEnabled : undefined;
  if (published === undefined && publicSlug === undefined && publicHistoryEnabled === undefined) return null;
  return {
    ...(published !== undefined ? { published } : {}),
    ...(publicSlug !== undefined ? { publicSlug } : {}),
    ...(publicHistoryEnabled !== undefined ? { publicHistoryEnabled } : {}),
  };
}

/** Schedules a best-effort IndexNow ping after publishing a Page or Channel. */
export function schedulePublicShareIndexNow(
  c: HubContext,
  kind: "page" | "channel",
  target: { readonly publicId: string; readonly publicSlug?: string | null; readonly title?: string },
): void {
  const canonicalPath = unifiedSharePath(kind, {
    publicId: target.publicId,
    publicSlug: target.publicSlug ?? null,
    ...(target.title !== undefined ? { title: target.title } : {}),
    published: true,
  });
  waitUntilSafe(c, notifyPublicShareIndexNow({
    siteOrigin: shareSiteOrigin(c.env),
    canonicalPath,
  }));
}

/** Sends guest share invitation emails for a Page or Channel when new addresses were added. */
export async function deliverSharedGuestEmails(
  c: HubContext,
  kind: "page" | "channel",
  authUser: AuthUser,
  shared: {
    readonly added: readonly string[];
    readonly spaceName: string;
    readonly title: string;
    readonly sharing: { readonly publicId?: string | null; readonly publicSlug?: string | null; readonly published: boolean };
  },
  fallbackUrl: string,
): Promise<{ sent: string[]; failed: Array<{ email: string; error: string }> }> {
  if (!shared.added.length) return { sent: [], failed: [] };
  const url = shared.sharing.publicId
    ? `${shareSiteOrigin(c.env)}${unifiedSharePath(kind, {
        publicId: shared.sharing.publicId,
        publicSlug: shared.sharing.publicSlug,
        title: shared.title,
        published: shared.sharing.published,
      })}`
    : fallbackUrl;
  return sendPageShareEmails(c.env, [...shared.added], {
    sharedBy: authUser.name?.trim() || authUser.email,
    spaceName: shared.spaceName,
    title: shared.title,
    url,
  });
}
