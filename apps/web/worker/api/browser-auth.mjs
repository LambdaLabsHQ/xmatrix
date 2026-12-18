import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";
import { proxyFailureResponse } from "./hub-proxy.mjs";
import { resolveWorkerHubOrigin } from "./native-session-core.mjs";

const MAX_BODY_BYTES = 64 * 1024;
const FORWARDED_RESPONSE_HEADERS = [
  "set-auth-jwt",
  "set-auth-token",
  "location",
  "retry-after",
];

// Explicit allowlist of Better Auth JSON/XHR endpoints invoked by `apps/web/src/lib/auth-client.ts`.
// Full-page redirects (OAuth callbacks, `/api/auth/oauth2/authorize`, `/api/auth/app/start`) stay on `AUTH_URL`.
const ALLOWED_CALLS = new Map([
  ["get-session", "GET"],
  ["list-accounts", "GET"],
  ["oauth2/get-consents", "GET"],
  ["oauth2/public-client", "GET"],
  ["passkey/generate-authenticate-options", "GET"],
  ["passkey/generate-register-options", "GET"],
  ["passkey/list-user-passkeys", "GET"],
  ["sign-in/email-otp", "POST"],
  ["sign-in/email", "POST"],
  ["sign-in/social", "POST"],
  ["sign-out", "POST"],
  ["request-password-reset", "POST"],
  ["reset-password", "POST"],
  ["link-social", "POST"],
  ["unlink-account", "POST"],
  ["two-factor/enable", "POST"],
  ["two-factor/verify-totp", "POST"],
  ["two-factor/verify-backup-code", "POST"],
  ["two-factor/disable", "POST"],
  ["two-factor/generate-backup-codes", "POST"],
  ["passkey/verify-authentication", "POST"],
  ["passkey/verify-registration", "POST"],
  ["passkey/delete-passkey", "POST"],
  ["passkey/update-passkey", "POST"],
  ["oauth2/consent", "POST"],
  ["oauth2/delete-consent", "POST"],
]);

/**
 * Same-origin proxy for browser Better Auth requests.
 *
 * Mobile WKWebView shells (such as iOS QQ Browser) can drop cross-origin `Set-Cookie`
 * responses returned by a sibling/subdomain `AUTH_URL` (e.g. `auth.xmatrix.page`) even
 * when `Domain=.xmatrix.page` is same-site. Proxying through the page's own origin keeps
 * the session cookie first-party and preserves the Hub's `.xmatrix.page` cookie scope.
 */
export async function handleBrowserAuthRoute(request, url, segments, env, options = {}) {
  const path = segments.join("/");
  const expectedMethod = ALLOWED_CALLS.get(path);
  const method = request.method.toUpperCase();
  if (!expectedMethod) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  if (method !== expectedMethod) {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const origin = request.headers.get("origin");
  if (method !== "GET" && origin !== url.origin) {
    return Response.json({ error: "Cross-site request refused" }, { status: 403 });
  }

  let body;
  if (method !== "GET") {
    body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
      return Response.json({ error: `Request body exceeds ${MAX_BODY_BYTES} bytes` }, { status: 413 });
    }
  }

  const cookie = request.headers.get("cookie")?.trim();
  const userAgent = request.headers.get("user-agent")?.trim();
  const acceptLanguage = request.headers.get("accept-language")?.trim();
  const forwardedFor = request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.trim();

  const upstreamHeaders = {
    accept: request.headers.get("accept") || "application/json",
    ...(method === "GET" ? {} : { "content-type": request.headers.get("content-type") || "application/json" }),
    ...(cookie ? { cookie } : {}),
    ...(method !== "GET" || origin === url.origin ? { origin: url.origin } : {}),
    ...(userAgent ? { "user-agent": userAgent } : {}),
    ...(acceptLanguage ? { "accept-language": acceptLanguage } : {}),
    ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
  };

  const route = `/api/auth/${path}`;
  const target = new URL(route, resolveWorkerHubOrigin(env));
  target.search = url.search;

  const startedAt = Date.now();
  let response;
  try {
    ({ response } = await fetchEdgeHub(
      env,
      target.toString(),
      {
        method,
        headers: upstreamHeaders,
        ...(body !== undefined ? { body } : {}),
        cache: "no-store",
        redirect: "manual",
        signal: request.signal,
      },
      options.fetch ? { fetch: options.fetch } : {},
    ));
  } catch (cause) {
    return proxyFailureResponse({
      route,
      method,
      startedAt,
      cause,
      timedOut: Boolean(request.signal?.aborted),
    });
  }

  const headers = new Headers({
    "content-type": response.headers.get("content-type") || "application/json",
    "cache-control": "no-store",
  });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  const setCookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  for (const entry of setCookies) {
    headers.append("set-cookie", entry);
  }

  const isNullBody = response.status === 204 || response.status === 205 || response.status === 304;
  return new Response(isNullBody ? null : response.body, {
    status: response.status,
    headers,
  });
}
