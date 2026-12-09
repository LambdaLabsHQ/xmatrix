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

/**
 * A request the Hub answers straight to this page, skipping the Web's Worker: a read, or the ticket a page's live
 * session opens with. The Web answers it when the Hub will not from here: no admitted client identity yet, no answer
 * across origins, a token the Hub no longer takes (the Web renews it from the session), or a client identity it
 * refuses (the Web carries the admitted one). Either way the Hub authorizes the same bearer on the same route.
 */
export async function hubReadResponse(input: { hubPath: string; webUrl: string; token: string;
  signal?: AbortSignal; method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown; headers?: Record<string, string> }): Promise<Response> {
  const json: Record<string, string> = input.body === undefined ? {} : { "content-type": "application/json" };
  const extra = input.headers ?? {};
  const init = { method: input.method ?? "GET", signal: input.signal,
    ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }) };
  const direct = directHubRequest(input.token);
  if (direct) {
    try {
      const response = await xmatrixRawResponse(`${direct.origin}${input.hubPath}`, {
        ...init,
        headers: { ...extra, Authorization: `Bearer ${input.token}`, ...json, ...direct.headers },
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
