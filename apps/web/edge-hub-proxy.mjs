/**
 * Zero-OpenNext Cloudflare Edge fast-paths for `apps/web/worker.mjs`:
 *
 * 1. Same-origin Hub API passthrough (`/_hub/api/*`):
 *    Eliminates 100% of cross-origin CORS `OPTIONS` preflight round trips (especially
 *    punishing on iOS WKWebView / Safari 10-min per-URL preflight caches and high-RTT
 *    VPN links to `remote-SIN`) and avoids a second TLS handshake while keeping the
 *    exact bearer-only, zero-cookie security boundary of `direct-read-cors.ts`.
 *
 * 2. Edge 0-Hub-RTT native session bootstrap (`GET /api/xmatrix/native-session`):
 *    When an installed iOS/Android/Desktop shell already holds an unexpired HttpOnly
 *    access JWT and matching HttpOnly profile cookie, answers directly at the user's
 *    nearest Cloudflare Edge PoP (<1ms) instead of blocking cold start behind a
 *    synchronous cross-ocean `GET Hub/api/auth/me` round trip.
 */

export const EDGE_HUB_PROXY_PREFIX = "/_hub";
export const EDGE_HUB_PROXY_HEADER = "x-xmatrix-edge-hub-proxy";
export const HUB_SERVICE_BINDING_NAME = "XMATRIX_HUB";
export const HUB_TRANSPORT_HEADER = "x-xmatrix-hub-transport";

export const APP_COMPATIBILITY_COOKIE = "xmatrix_app_compatibility";
const CLIENT_COMPATIBILITY_PATHS = new Set(["/api/client-compatibility", "/api/xmatrix/client-compatibility"]);
const CLIENT_COMPATIBILITY_UPSTREAM_PATH = "/api/client-compatibility";
const CLIENT_COMPATIBILITY_TIMEOUT_MS = 15_000;
const MAX_COMPATIBILITY_RESPONSE_BYTES = 16 * 1024;
const APP_COMPATIBILITY_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const CLIENT_COMPATIBILITY_VARY = [
  "x-xmatrix-client-component",
  "x-xmatrix-client-version",
  "x-xmatrix-client-protocol",
  "x-xmatrix-client-platform",
].join(", ");
const COMPAT_SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u;

export const NATIVE_ACCESS_COOKIE = "xmatrix_native_access_token";
export const NATIVE_REFRESH_COOKIE = "xmatrix_native_refresh_token";
export const NATIVE_PROVIDER_COOKIE = "xmatrix_native_auth_provider";
export const NATIVE_PROFILE_COOKIE = "xmatrix_native_session_profile";

const AUTH_SESSION_REFRESH_MARGIN_SECONDS = 5 * 60;

/**
 * Exact allowlist mirrored from `packages/hub/src/direct-read-cors.ts`, excluding
 * `/api/me/diagnostics` (which requires the client's direct connection to the Hub edge)
 * and large binary R2 upload PUTs (which stream straight to Hub).
 */
const EDGE_HUB_ROUTES = [
  { method: "GET", path: /^\/api\/auth\/me$/u },
  { method: "GET", path: /^\/api\/spaces$/u },
  { method: "GET", path: /^\/api\/channels\/page$/u },
  { method: "POST", path: /^\/api\/secret-requests\/status$/u },
  { method: "POST", path: /^\/api\/channels\/resolve$/u },
  { method: "POST", path: /^\/api\/channels\/open$/u },
  { method: "POST", path: /^\/api\/channels\/tails$/u },
  { method: "POST", path: /^\/api\/channels$/u },
  { method: "GET", path: /^\/api\/shared-memory$/u },
  { method: "GET", path: /^\/api\/machine-daemons$/u },
  { method: "GET", path: /^\/api\/workspaces$/u },
  { method: "GET", path: /^\/api\/observable\/events$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/channel-view-preference$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/locale-preference$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/agent-registrations$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/launch-targets$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/billing$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/app-connections$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/norn-requests(?:\/[^/]+)?$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/norn-programs\/[^/]+$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/channel-transfers$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/cross-space-read-grants\/pending$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/connector-action-requests$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/evaluation-traces$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/memory-cursor-trail$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/agent-launches\/query$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/read$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/recent-changes$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/overview\/dream$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/(?:awareness|blame|automations|suggestions|read|comments|programs|recent-changes)$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/revisions\/[0-9]+\/moment$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/page-links(?:\/agents)?$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/faces$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/history$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/outline$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/revisions$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/settled-ops$/u },
  { method: "GET", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+\/connector-result$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/connector-results\/query$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/messages$/u },
  { method: "POST", path: /^\/api\/relay-v2\/message-attachments\/product-media$/u },
  { method: "POST", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream-ticket$/u },
  { method: "GET", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream$/u },
  { method: "HEAD", path: /^\/api\/relay-v2\/message-attachments\/product-media\/stream$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/page-edits\/query$/u },
  { method: "POST", path: /^\/api\/spaces\/[^/]+\/pages\/[^/]+\/live$/u },
  { method: "POST", path: /^\/api\/channels\/[^/]+\/blocks\/[^/]+\/yjs$/u },
  { method: "PATCH", path: /^\/api\/channels\/[^/]+\/messages\/[^/]+$/u },
  { method: "GET", path: /^\/api\/me\/codex-voice$/u },
  { method: "PUT", path: /^\/api\/me\/codex-voice$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/status$/u },
  { method: "POST", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/actions$/u },
  { method: "GET", path: /^\/api\/spaces\/[^/]+\/voice\/codex\/actions\/[^/]+$/u },
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/upload-intents$/u },
  { method: "POST", path: /^\/api\/relay-v2\/private-r2\/blob-refs$/u },
];

/** Explicit allowlist of request headers forwarded to the Hub (Cookie is NEVER forwarded). */
export const FORWARDED_REQUEST_HEADERS = Object.freeze([
  "authorization",
  "content-type",
  "accept",
  "if-none-match",
  "range",
  "x-request-id",
  "x-xmatrix-idempotency-key",
  "x-xmatrix-client-component",
  "x-xmatrix-client-version",
  "x-xmatrix-client-protocol",
  "x-xmatrix-client-platform",
  "x-xmatrix-content-sha256",
  "x-xmatrix-part-sha256-state",
]);

export function isEdgeHubRouteAllowed(method, hubPathname) {
  return EDGE_HUB_ROUTES.some((route) => route.method === method && route.path.test(hubPathname));
}

function normalizeHubOrigin(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\/+$/u, "");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function sanitizeServerTimingToken(value) {
  return String(value || "").replace(/[^A-Za-z0-9._:-]/gu, "").slice(0, 64);
}

/** Formats non-sensitive segmented timing for Web→Hub diagnostics. */
export function formatHubServerTiming({ phase, totalMs, hubDurationMs, transport, placement }) {
  const parts = [];
  if (phase && typeof totalMs === "number" && Number.isFinite(totalMs)) {
    parts.push(`${sanitizeServerTimingToken(phase)};dur=${Math.max(0, Math.round(totalMs))}`);
  }
  if (typeof hubDurationMs === "number" && Number.isFinite(hubDurationMs)) {
    const mode = sanitizeServerTimingToken(transport || "https");
    const plc = sanitizeServerTimingToken(placement);
    const desc = plc ? `${mode}:${plc}` : mode;
    parts.push(`hub-hop;desc="${desc}";dur=${Math.max(0, Math.round(hubDurationMs))}`);
  }
  return parts.join(", ");
}

export function appendServerTiming(headers, value) {
  if (!value) return;
  const existing = headers.get("server-timing")?.trim();
  headers.set("server-timing", existing ? `${existing}, ${value}` : value);
}

/**
 * Fetches a Hub route through Cloudflare Service Binding (`env.XMATRIX_HUB`)
 * when bound, falling back to public HTTPS (`fetchImpl`) when unbound or when
 * an idempotent GET/HEAD hits a binding transport error. Non-idempotent writes
 * never double-send on transport errors.
 */
export async function fetchEdgeHub(env, targetUrl, init = {}, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const binding = env?.[HUB_SERVICE_BINDING_NAME];
  const method = String(init?.method || "GET").toUpperCase();
  const idempotentFallback = options.idempotentFallback ?? (method === "GET" || method === "HEAD");
  const hasBinding = Boolean(binding && typeof binding.fetch === "function");

  if (hasBinding) {
    const startedAt = Date.now();
    try {
      const response = await binding.fetch(targetUrl, init);
      return {
        response,
        transport: "service-binding",
        placement: response.headers.get("cf-placement")?.trim() || "",
        hubDurationMs: Math.max(0, Date.now() - startedAt),
      };
    } catch (error) {
      if (!idempotentFallback || init?.signal?.aborted) throw error;
    }
  }

  const startedAt = Date.now();
  const response = await fetchImpl(targetUrl, init);
  return {
    response,
    transport: hasBinding ? "https-fallback" : "https",
    placement: response.headers.get("cf-placement")?.trim() || "",
    hubDurationMs: Math.max(0, Date.now() - startedAt),
  };
}

function parseFastAppCompatibilityBody(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const component = typeof payload.component === "string" ? payload.component.trim() : "";
  if (component !== "app") return null;
  const version = typeof payload.version === "string" ? payload.version.trim() : "";
  const semverMatch = COMPAT_SEMVER_RE.exec(version);
  if (!semverMatch) return null;
  if (semverMatch[4]?.split(".").some((part) => /^\d+$/u.test(part) && part.length > 1 && part.startsWith("0"))) {
    return null;
  }
  const protocolVersion = Number(payload.protocolVersion);
  if (!Number.isSafeInteger(protocolVersion) || protocolVersion < 1) return null;
  const platform = typeof payload.platform === "string" ? payload.platform.trim().slice(0, 64) : "";
  return { component, version, protocolVersion, ...(platform ? { platform } : {}) };
}

function serializeEdgeCompatibilityCookie(identity, clear) {
  if (clear) {
    return `${APP_COMPATIBILITY_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  }
  const value = [
    identity.component,
    identity.version,
    String(identity.protocolVersion),
    identity.platform ?? "",
  ].map(encodeURIComponent).join("|");
  return `${APP_COMPATIBILITY_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${APP_COMPATIBILITY_COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * Zero-OpenNext edge fast path for `POST /api/client-compatibility` and
 * `POST /api/xmatrix/client-compatibility`. Always calls Hub's authoritative
 * compatibility endpoint (never bypasses checks); malformed/non-app payloads
 * fall through untouched to OpenNext for canonical `@xmatrix/protocol` 426 output.
 */
export async function tryServeEdgeClientCompatibility(request, url, env, fetchImpl = fetch) {
  if (request.method.toUpperCase() !== "POST" || !CLIENT_COMPATIBILITY_PATHS.has(url.pathname)) {
    return null;
  }
  if (env?.NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE === "1") return null;
  const hubOrigin = normalizeHubOrigin(env?.XMATRIX_HUB_ORIGIN);
  if (!hubOrigin) return null;

  const parsedBody = await request.clone().json().catch(() => null);
  const identity = parseFastAppCompatibilityBody(parsedBody);
  if (!identity) return null;

  const startedAt = Date.now();
  const headers = {
    "x-xmatrix-client-component": identity.component,
    "x-xmatrix-client-version": identity.version,
    "x-xmatrix-client-protocol": String(identity.protocolVersion),
    ...(identity.platform ? { "x-xmatrix-client-platform": identity.platform } : {}),
  };

  try {
    const hop = await fetchEdgeHub(
      env,
      `${hubOrigin}${CLIENT_COMPATIBILITY_UPSTREAM_PATH}`,
      {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(CLIENT_COMPATIBILITY_TIMEOUT_MS),
      },
      { fetch: fetchImpl, idempotentFallback: true },
    );
    const body = await hop.response.arrayBuffer();
    if (body.byteLength > MAX_COMPATIBILITY_RESPONSE_BYTES) {
      throw new Error("Compatibility response is oversized");
    }
    const responseHeaders = new Headers({
      "content-type": hop.response.headers.get("content-type") || "application/json",
      "cache-control": "private, no-store",
      vary: CLIENT_COMPATIBILITY_VARY,
      "x-content-type-options": "nosniff",
      "set-cookie": serializeEdgeCompatibilityCookie(identity, !hop.response.ok),
      [HUB_TRANSPORT_HEADER]: hop.transport,
    });
    appendServerTiming(
      responseHeaders,
      formatHubServerTiming({
        phase: "edge-compat",
        totalMs: Date.now() - startedAt,
        hubDurationMs: hop.hubDurationMs,
        transport: hop.transport,
        placement: hop.placement,
      }),
    );
    return new Response(body, {
      status: hop.response.status,
      headers: responseHeaders,
    });
  } catch {
    const responseHeaders = new Headers({
      "content-type": "application/json",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    appendServerTiming(
      responseHeaders,
      formatHubServerTiming({
        phase: "edge-compat",
        totalMs: Date.now() - startedAt,
      }),
    );
    return new Response(
      JSON.stringify({
        compatible: false,
        code: "compatibility_check_unavailable",
        error: "The xMatrix compatibility service is unavailable.",
        retryable: true,
      }),
      { status: 503, headers: responseHeaders },
    );
  }
}

/**
 * Streams an allowlisted Bearer-authenticated `/_hub/api/*` request straight to the
 * Hub without entering OpenNext or sending Cookies.
 */
export async function tryProxyEdgeHubRequest(request, url, env, fetchImpl = fetch) {
  if (!url.pathname.startsWith(`${EDGE_HUB_PROXY_PREFIX}/api/`)) return null;
  const hubOrigin = normalizeHubOrigin(env?.XMATRIX_HUB_ORIGIN);
  if (!hubOrigin) return null;

  const hubPathname = url.pathname.slice(EDGE_HUB_PROXY_PREFIX.length);
  const method = request.method.toUpperCase();
  if (!isEdgeHubRouteAllowed(method, hubPathname)) {
    return new Response(JSON.stringify({ error: "Not found", code: "edge_hub_route_not_allowed" }), {
      status: 404,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        [EDGE_HUB_PROXY_HEADER]: "1",
      },
    });
  }

  const authorization = request.headers.get("authorization")?.trim();
  if (!authorization || !/^Bearer\s+\S+/iu.test(authorization)) {
    return new Response(JSON.stringify({ error: "Authorization required", code: "unauthorized" }), {
      status: 401,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        [EDGE_HUB_PROXY_HEADER]: "1",
      },
    });
  }

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const startedAt = Date.now();
  const hasBody = method !== "GET" && method !== "HEAD";
  const hop = await fetchEdgeHub(
    env,
    `${hubOrigin}${hubPathname}${url.search}`,
    {
      method,
      headers,
      ...(hasBody ? { body: request.body } : {}),
      redirect: "manual",
    },
    { fetch: fetchImpl },
  );

  const responseHeaders = new Headers(hop.response.headers);
  responseHeaders.delete("set-cookie");
  responseHeaders.set(EDGE_HUB_PROXY_HEADER, "1");
  responseHeaders.set(HUB_TRANSPORT_HEADER, hop.transport);
  if (!responseHeaders.has("cache-control")) {
    responseHeaders.set("cache-control", "no-store");
  }
  appendServerTiming(
    responseHeaders,
    formatHubServerTiming({
      phase: "edge-hub",
      totalMs: Date.now() - startedAt,
      hubDurationMs: hop.hubDurationMs,
      transport: hop.transport,
      placement: hop.placement,
    }),
  );
  return new Response(hop.response.body, {
    status: hop.response.status,
    statusText: hop.response.statusText,
    headers: responseHeaders,
  });
}

export function parseCookieHeader(header) {
  const cookies = new Map();
  for (const part of (header || "").split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name) continue;
    const rawValue = part.slice(eq + 1).trim();
    try {
      cookies.set(name, decodeURIComponent(rawValue));
    } catch {
      cookies.set(name, rawValue);
    }
  }
  return cookies;
}

export function decodeBase64UrlJson(segment) {
  if (typeof segment !== "string" || !segment) return null;
  const normalized = segment.replace(/-/gu, "+").replace(/_/gu, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  try {
    const binary = atob(`${normalized}${"=".repeat(padding)}`);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function decodeJwtClaims(token) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3) return null;
  return decodeBase64UrlJson(parts[1]);
}

export function decodeNativeSessionProfileForSubject(rawProfile, expectedSub) {
  if (!rawProfile || !expectedSub) return null;
  const profile = decodeBase64UrlJson(rawProfile);
  const user = profile?.user;
  const hubUrl = typeof profile?.hubUrl === "string" ? profile.hubUrl.trim() : "";
  const relayUrl = typeof profile?.relayUrl === "string" ? profile.relayUrl.trim() : "";
  if (
    !user || typeof user !== "object" || Array.isArray(user)
    || typeof user.id !== "string" || user.id.trim() !== expectedSub
    || !hubUrl || !relayUrl
  ) {
    return null;
  }
  return { user, hubUrl, relayUrl };
}

function normalizeAuthProvider(value) {
  return value === "better-auth" || value === "supabase" || value === "mock" ? value : undefined;
}

/**
 * Answers `GET /api/xmatrix/native-session` directly at the Cloudflare Edge PoP
 * when the client holds an unexpired access JWT and matching HttpOnly profile cookie.
 * Returns `null` to fall through to OpenNext when refresh or verification is needed.
 */
export function tryServeFastNativeSession(request, url, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (request.method !== "GET" || url.pathname !== "/api/xmatrix/native-session") return null;
  if (url.searchParams.get("forceRefresh") === "1" || url.searchParams.get("verify") === "1") {
    return null;
  }
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const refreshToken = cookies.get(NATIVE_REFRESH_COOKIE)?.trim();
  if (!refreshToken) {
    return new Response(JSON.stringify({ session: null }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "private, no-store",
      },
    });
  }
  const accessToken = cookies.get(NATIVE_ACCESS_COOKIE)?.trim();
  const rawProfile = cookies.get(NATIVE_PROFILE_COOKIE)?.trim();
  if (!accessToken || !rawProfile) return null;

  const claims = decodeJwtClaims(accessToken);
  const exp = typeof claims?.exp === "number" && Number.isFinite(claims.exp) ? claims.exp : undefined;
  const sub = typeof claims?.sub === "string" ? claims.sub.trim() : "";
  if (!exp || !sub || exp - nowSeconds < AUTH_SESSION_REFRESH_MARGIN_SECONDS) {
    return null;
  }

  const verifiedProfile = decodeNativeSessionProfileForSubject(rawProfile, sub);
  if (!verifiedProfile) {
    return null;
  }
  const { user, hubUrl, relayUrl } = verifiedProfile;

  const authProvider = normalizeAuthProvider(cookies.get(NATIVE_PROVIDER_COOKIE));
  return new Response(JSON.stringify({
    session: {
      token: accessToken,
      ...(authProvider ? { authProvider } : {}),
      user,
      hubUrl,
      relayUrl,
    },
  }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "private, no-store",
    },
  });
}
