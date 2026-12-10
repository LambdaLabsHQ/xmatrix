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
