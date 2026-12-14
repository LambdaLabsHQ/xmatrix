import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";
import { createHeadersCookieWriter, parseCookieHeader } from "../request-context.mjs";
import {
  NATIVE_REFRESH_COOKIE,
  replaceNativeSessionToken,
  resolveWorkerHubOrigin,
} from "./native-session-core.mjs";

const USER = {
  id: true,
  email: true,
  name: true,
  image: true,
  emailVerified: true,
  twoFactorEnabled: true,
  createdAt: true,
  updatedAt: true,
};
const VERIFIED = { user: USER };
const STATUS = { status: true, success: true };
const ERRORS = { code: true, message: true, error: true, error_description: true };

const CALLS = new Map([
  ["get-session", {
    method: "GET",
    fields: {
      user: USER,
      session: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
      },
    },
  }],
  ["two-factor/enable", { method: "POST", fields: { totpURI: true, backupCodes: true } }],
  ["two-factor/verify-totp", { method: "POST", fields: VERIFIED }],
  ["two-factor/verify-backup-code", { method: "POST", fields: VERIFIED }],
  ["two-factor/disable", { method: "POST", fields: STATUS }],
  ["two-factor/generate-backup-codes", { method: "POST", fields: { ...STATUS, backupCodes: true } }],
  ["list-accounts", { method: "GET", fields: { id: true, providerId: true, accountId: true, scopes: true } }],
  ["link-social", { method: "POST", fields: { url: true, redirect: true }, providerState: true }],
  ["unlink-account", { method: "POST", fields: STATUS }],
  ["sign-out", { method: "POST", fields: STATUS }],
  ["oauth2/get-consents", { method: "GET", fields: { id: true, clientId: true, scopes: true } }],
  ["oauth2/delete-consent", { method: "POST", fields: STATUS }],
  ["oauth2/consent", { method: "POST", fields: { url: true, redirect_uri: true, redirect: true } }],
  ["oauth2/public-client", { method: "GET", fields: { client_name: true } }],
]);

function project(value, fields) {
  if (value === null) return null;
  if (Array.isArray(value)) return value.map((item) => project(item, fields));
  if (typeof value !== "object") return null;
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([key]) => Object.hasOwn(value, key))
      .map(([key, shape]) => {
        const item = value[key];
        const scalar = (entry) => entry === null || ["string", "number", "boolean"].includes(typeof entry);
        return [
          key,
          shape === true
            ? (scalar(item) || (Array.isArray(item) && item.every(scalar)) ? item : null)
            : project(item, shape),
        ];
      }),
  );
}

export function nativeAccountCall(segments, method) {
  const path = segments.join("/");
  const call = CALLS.get(path);
  return call?.method === method
    ? {
        path,
        response: (body, ok) => project(body, ok ? call.fields : ERRORS),
        cookie: (value) =>
          call.providerState === true && /^(?:__Secure-)?[a-z0-9-]+\.(?:state|oauth_state)=/u.test(value),
      }
    : null;
}

export async function handleNativeAuthRoute(request, url, segments, env, options = {}) {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  const call = nativeAccountCall(segments, method);
  if (!call) return Response.json({ error: "Not found" }, { status: 404 });

  // The session rides on a cookie, so a write must come from this site's own pages.
  if (method !== "GET" && request.headers.get("origin") !== url.origin) {
    return Response.json({ error: "Cross-site request refused" }, { status: 403 });
  }

  const refreshToken = parseCookieHeader(request.headers.get("cookie")).get(NATIVE_REFRESH_COOKIE)?.trim();
  const target = new URL(`/api/auth/${call.path}`, resolveWorkerHubOrigin(env));
  target.search = url.search;

  const { response } = await fetchEdgeHub(
    env,
    target.toString(),
    {
      method,
      headers: {
        accept: "application/json",
        ...(method === "GET" ? {} : { "content-type": request.headers.get("content-type") ?? "application/json" }),
        ...(refreshToken ? { authorization: `Bearer ${refreshToken}` } : {}),
      },
      ...(method === "GET" ? {} : { body: await request.text() }),
      cache: "no-store",
      redirect: "manual",
    },
    options.fetch ? { fetch: options.fetch } : {},
  );

  const body = await response.json().catch(() => ({ error: "Account service returned an unreadable response" }));
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
  });

  const replacement = response.headers.get("set-auth-token");
  if (response.ok && replacement) {
    replaceNativeSessionToken(createHeadersCookieWriter(headers), replacement);
  }
  const setCookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [];
  for (const cookie of setCookies) {
    if (call.cookie(cookie)) headers.append("set-cookie", cookie);
  }

  return new Response(JSON.stringify(call.response(body, response.ok)), {
    status: response.status,
    headers,
  });
}
