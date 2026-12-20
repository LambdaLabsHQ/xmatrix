import {
  configuredHubConnectSources,
  configuredHubImageSources,
  configuredHubOrigin,
} from "../web-environment.mjs";

const CONNECT_NO_STORE_PATHS = new Set([
  "/connect/sentry",
  "/connect/wecom",
  "/connect/dingtalk",
]);

const PRODUCT_MEDIA_SANDBOX_PATHS = new Set([
  "/api/xmatrix/relay-v2/message-attachments/product-media",
  "/api/xmatrix/relay-v2/message-attachments/product-media/stream",
]);

const NOINDEX_NOFOLLOW_PATH_RE = /^\/(?:login(?:\/|$)|reset-password(?:\/|$)|upgrade-required(?:\/|$)|account\/delete(?:\/|$)|billing(?:\/|$)|console(?:\/|$)|oauth(?:\/|$)|connect(?:\/|$)|app(?:\/|$)|workspace(?:\/|$)|spaces(?:\/|$))/u;
const PRERELEASE_NOTES_PATH_RE = /^\/releases\/[^/]+-[^/]+$/u;

export function pathRobotsTag(pathname) {
  if (typeof pathname !== "string") return null;
  if (NOINDEX_NOFOLLOW_PATH_RE.test(pathname)) return "noindex, nofollow";
  if (PRERELEASE_NOTES_PATH_RE.test(pathname)) return "noindex, follow";
  return null;
}

function readEnvValue(env, keys) {
  for (const key of keys) {
    const fromEnv = env?.[key];
    if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
  }
  if (typeof process !== "undefined" && process.env) {
    for (const key of keys) {
      const fromProc = process.env[key];
      if (typeof fromProc === "string" && fromProc.trim()) return fromProc.trim();
    }
  }
  return "";
}

/**
 * Builds the merged environment view expected by `web-environment.mjs`
 * from Cloudflare Worker `env` + `process.env` (supporting both native `XMATRIX_*`
 * and transitional `NEXT_PUBLIC_*` variable names).
 */
function securityHeaderEnvironment(env) {
  const authBaseUrl = readEnvValue(env, ["XMATRIX_AUTH_ORIGIN", "NEXT_PUBLIC_AUTH_BASE_URL"]);
  const clientHubUrl = readEnvValue(env, [
    "XMATRIX_CLIENT_HUB_ORIGIN",
    "NEXT_PUBLIC_XMATRIX_HUB_URL",
    "XMATRIX_HUB_ORIGIN",
  ]);
  const legacyHubOrigins = readEnvValue(env, ["XMATRIX_LEGACY_HUB_ORIGINS", "NEXT_PUBLIC_LEGACY_HUB_ORIGINS"]);
  return {
    ...(authBaseUrl ? { NEXT_PUBLIC_AUTH_BASE_URL: authBaseUrl } : {}),
    ...(clientHubUrl ? { NEXT_PUBLIC_XMATRIX_HUB_URL: clientHubUrl } : {}),
    ...(legacyHubOrigins ? { NEXT_PUBLIC_LEGACY_HUB_ORIGINS: legacyHubOrigins } : {}),
  };
}

export function isBetaWebEnvironment(env) {
  const channel = readEnvValue(env, ["XMATRIX_WEB_CHANNEL", "NEXT_PUBLIC_XMATRIX_WEB_CHANNEL"]);
  if (channel === "beta") return true;
  if (channel === "stable") return false;
  const release = readEnvValue(env, ["XMATRIX_RELEASE_VERSION", "XMATRIX_SENTRY_RELEASE"]);
  if (release && /-beta(?:\.|$)/u.test(release)) return true;
  return false;
}

/**
 * Computes the canonical site-wide Content-Security-Policy string for Web documents.
 */
export function buildContentSecurityPolicy(env = {}, options = {}) {
  const development = options.development ?? (readEnvValue(env, ["NODE_ENV"]) === "development");
  const mergedEnv = securityHeaderEnvironment(env);
  const hubOrigin = configuredHubOrigin(mergedEnv);
  const sentryDsn = readEnvValue(env, ["XMATRIX_SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"]);
  let sentryOrigin = "";
  if (sentryDsn) {
    try {
      sentryOrigin = new URL(sentryDsn).origin;
    } catch {
      sentryOrigin = "";
    }
  }

  const connectSources = [
    "'self'",
    "https://accounts.google.com/gsi/",
    ...configuredHubConnectSources(hubOrigin, mergedEnv),
    ...(sentryOrigin ? [sentryOrigin] : []),
  ];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""} https://accounts.google.com/gsi/client https://apis.google.com`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "frame-src 'self' https://accounts.google.com/gsi/ https://docs.google.com",
    `img-src 'self' data: blob: https://lh3.googleusercontent.com ${configuredHubImageSources(mergedEnv).join(" ")}`,
    `media-src 'self' blob: https: ${hubOrigin}`,
    "font-src 'self' data:",
    `connect-src ${Array.from(new Set(connectSources)).join(" ")}`,
    ...(development ? ["worker-src 'self' blob:"] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/**
 * Applies all canonical security headers
 * onto a Worker response. Preserves stricter upstream CSP/X-Robots-Tag when already set,
 * and always enforces path-specific overrides on `/connect/*` and product-media routes.
 */
export function applySecurityHeaders(response, pathname, env = {}, options = {}) {
  if (!response || response.status === 101) return response;

  const headers = new Headers(response.headers);
  const isProductMedia = PRODUCT_MEDIA_SANDBOX_PATHS.has(pathname);
  const isConnectNoStore = CONNECT_NO_STORE_PATHS.has(pathname);

  if (!headers.has("content-security-policy")) {
    headers.set("content-security-policy", buildContentSecurityPolicy(env, options));
  }
  if (!headers.has("referrer-policy")) {
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("x-content-type-options")) {
    headers.set("x-content-type-options", "nosniff");
  }
  if (!headers.has("x-frame-options")) {
    headers.set("x-frame-options", "DENY");
  }
  if (!headers.has("permissions-policy")) {
    headers.set("permissions-policy", "camera=(), microphone=(self), geolocation=()");
  }
  if (!headers.has("strict-transport-security")) {
    headers.set("strict-transport-security", "max-age=31536000; includeSubDomains; preload");
  }
  if (!headers.has("x-robots-tag")) {
    if (isBetaWebEnvironment(env)) {
      headers.set("x-robots-tag", "noindex, nofollow");
    } else {
      const robotsTag = pathRobotsTag(pathname);
      if (robotsTag) headers.set("x-robots-tag", robotsTag);
    }
  }

  if (isConnectNoStore) {
    headers.set("referrer-policy", "no-referrer");
    headers.set("cache-control", "private, no-store");
  }
  if (isProductMedia) {
    // Override the app-wide CSP (`script-src 'unsafe-inline'`) so user-uploaded
    // attachment bytes proxied from Hub can never execute active content on Web.
    headers.set("content-security-policy", "default-src 'none'; sandbox");
    headers.set("referrer-policy", "no-referrer");
  }

  const contentEncoding = headers.get("content-encoding")?.trim().toLowerCase();
  const init = {
    status: response.status,
    statusText: response.statusText,
    headers,
    ...(contentEncoding && contentEncoding !== "identity" ? { encodeBody: "manual" } : {}),
  };
  return new Response(response.body, init);
}
