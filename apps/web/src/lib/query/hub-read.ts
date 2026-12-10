"use client";

import { clientCompatibilityHeaders } from "@xmatrix/protocol";
import { requireAcceptedAppCompatibilityIdentity } from "@/lib/app-client-compatibility";
import { extensionEmbedParent } from "@/lib/extension-embed";
import { appUrl } from "@/lib/site-url";
import { requireJson, xmatrixHubOrigin, xmatrixRawResponse } from "./api-client";

/**
 * Whether this page reads from the Hub straight, as it already opens live page sessions and signs in: it runs
 * at the app's own origin, the one the Hub answers (packages/hub/src/direct-read-cors.ts), or in the Chrome
 * extension, which may ask the Hub from its own pages (its host permission) and has no Web in between at all.
 * An app shell at any other origin, or a build that turns it off, reads through the Web as before.
 */
function readsFromHub(): boolean {
  if (process.env.NEXT_PUBLIC_XMATRIX_DIRECT_HUB_READS === "0" || typeof window === "undefined") return false;
  return window.location.origin === appUrl.origin || extensionEmbedParent() !== null;
}

function admittedIdentity() {
  try {
    return requireAcceptedAppCompatibilityIdentity();
  } catch {
    return null;
  }
}

/**
 * Where this page asks the Hub straight, and the headers it asks with; null when it asks through the Web.
 * The caller still sends its own bearer, and goes through the Web when the Hub refuses it from here.
 */
export function directHubRequest(token: string): { origin: string; headers: Record<string, string> } | null {
  const identity = readsFromHub() && token ? admittedIdentity() : null;
  return identity ? { origin: xmatrixHubOrigin(), headers: clientCompatibilityHeaders(identity) } : null;
}

const EDGE_HUB_PROXY_PREFIX = "/_hub";
const EDGE_HUB_PROXY_HEADER = "x-xmatrix-edge-hub-proxy";

/**
 * Remembered per page load when running without the Cloudflare Edge Worker
 * (e.g. local `next dev` or rolling deploys before `worker.mjs` mounts `/_hub`).
 */
let edgeHubProxyUnavailable = false;

/** Test hook to reset the cached edge proxy availability flag between cases. */
export function resetEdgeHubProxyAvailabilityForTests(): void {
  edgeHubProxyUnavailable = false;
}

/**
 * Routes that can travel through the zero-OpenNext same-origin Edge passthrough
 * (`/_hub/api/*` in `worker.mjs`), eliminating 100% of cross-origin CORS `OPTIONS`
 * preflights and second-origin TLS handshakes. `/api/me/diagnostics` stays on the
 * direct Hub origin so the Hub sees the client's own edge connection directly.
 */
function canUseEdgeHubProxy(hubPath: string): boolean {
  if (edgeHubProxyUnavailable || typeof window === "undefined") return false;
  if (extensionEmbedParent() !== null) return false;
  if (window.location.origin !== appUrl.origin) return false;
  return hubPath.startsWith("/api/") && !hubPath.startsWith("/api/me/diagnostics");
}

/**
 * A request the Hub answers straight to this page, skipping the Web's Next.js
 * App Router: on the app's own Cloudflare origin it travels over the zero-OpenNext
 * same-origin `/_hub/api/*` edge passthrough (0 CORS `OPTIONS` preflights, 0 extra
 * TLS handshake, zero Cookies), with automatic fallback to cross-origin direct Hub
 * (and in the Chrome extension, straight to the Hub origin), and finally to the
 * Next.js Web proxy when a token or client identity must be renewed from session cookies.
 */
export async function hubReadResponse(input: { hubPath: string; webUrl: string; token: string;
  signal?: AbortSignal; method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown; headers?: Record<string, string> }): Promise<Response> {
  const json: Record<string, string> = input.body === undefined ? {} : { "content-type": "application/json" };
  const extra = input.headers ?? {};
  const init = { method: input.method ?? "GET", signal: input.signal,
    ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }) };
  const direct = directHubRequest(input.token);
  if (direct) {
    const requestHeaders = { ...extra, Authorization: `Bearer ${input.token}`, ...json, ...direct.headers };
    if (canUseEdgeHubProxy(input.hubPath)) {
      try {
        const response = await xmatrixRawResponse(`${EDGE_HUB_PROXY_PREFIX}${input.hubPath}`, {
          ...init,
          headers: requestHeaders,
          credentials: "omit",
          cache: "default",
        });
        if (response.headers.get(EDGE_HUB_PROXY_HEADER) === "1") {
          if (response.status !== 401 && response.status !== 426) return response;
          // 401/426: fall straight through to Web proxy for session/compatibility renewal.
          return xmatrixRawResponse(input.webUrl, {
            ...init,
            headers: { ...extra, ...json, ...(input.token ? { Authorization: `Bearer ${input.token}` } : {}) },
          });
        }
        if (response.status === 404 || response.status === 405) {
          edgeHubProxyUnavailable = true;
        } else if (response.status !== 401 && response.status !== 426) {
          return response;
        }
      } catch (cause) {
        if (input.signal?.aborted) throw cause;
      }
    }
    try {
      const response = await xmatrixRawResponse(`${direct.origin}${input.hubPath}`, {
        ...init,
        headers: requestHeaders,
        credentials: "omit",
        // A mode that skips the HTTP cache makes Chrome skip its preflight cache too and ask again before every
        // request, a second trip to the Hub. The Hub marks every direct answer no-store, so none is kept.
        cache: "default",
      });
      if (response.status !== 401 && response.status !== 426) return response;
    } catch (cause) {
      if (input.signal?.aborted) throw cause;
    }
  }
  return xmatrixRawResponse(input.webUrl, {
    ...init,
    headers: { ...extra, ...json, ...(input.token ? { Authorization: `Bearer ${input.token}` } : {}) },
  });
}

/** A request's JSON, from the Hub straight when it answers this page (`hubReadResponse`). */
export async function xmatrixHubRead<T>(input: { hubPath: string; webUrl: string; token: string;
  signal?: AbortSignal; method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown }): Promise<T> {
  return requireJson<T>(await hubReadResponse(input), input.signal);
}
