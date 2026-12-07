/**
 * Runtime release identity for the deployed Web app.
 *
 * Production builds intentionally omit per-commit / per-tag `NEXT_PUBLIC_*`
 * values so Next.js Webpack's persistent cache stays warm across releases.
 * Cloudflare Worker runtime vars (`XMATRIX_WEB_BUILD_ID`, `XMATRIX_SENTRY_RELEASE`)
 * are injected by `apps/web/worker.mjs` into `<meta>` tags on HTML responses
 * and exposed directly via `process.env` on the server; `NEXT_PUBLIC_*` remains
 * as a fallback for local builds, tests, and the Chrome extension bundle.
 */

function readHeadMeta(name: string): string {
  if (typeof document === "undefined") return "";
  try {
    return document.querySelector(`meta[name="${name}"]`)?.getAttribute("content")?.trim() || "";
  } catch {
    return "";
  }
}

export function currentWebBuildId(): string {
  return (
    readHeadMeta("xmatrix-build-id") ||
    process.env.XMATRIX_WEB_BUILD_ID?.trim() ||
    process.env.NEXT_PUBLIC_XMATRIX_WEB_BUILD_ID?.trim() ||
    ""
  );
}

export function currentWebRelease(): string {
  return (
    readHeadMeta("xmatrix-release") ||
    process.env.XMATRIX_SENTRY_RELEASE?.trim() ||
    process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim() ||
    ""
  );
}

export function currentWebVersion(fallback = ""): string {
  return (
    readHeadMeta("xmatrix-release-version") ||
    process.env.XMATRIX_RELEASE_VERSION?.trim() ||
    fallback
  );
}
