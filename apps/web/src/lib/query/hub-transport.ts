import { clientCompatibilityHeaders, DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";
import { EDGE_HUB_PROXY_HEADER, EDGE_HUB_PROXY_PREFIX, hubTransport, webProxyHubPath } from "@xmatrix/protocol/hub-transport";
import { admittedAppIdentity } from "../app-admission";
import { noteRejectedToken } from "../auth-events";
import { accessTokenNeedsRefresh } from "../auth-session-policy";
import { extensionEmbedParent } from "../extension-embed-origins";
import { appUrl } from "../site-url";

function parseHubOrigin(configured: string): string {
  try {
    return new URL(normalizeHubUrl(configured)).origin;
  } catch {
    return "xmatrix-hub";
  }
}

// Parse the browser build's fixed origin once. A server rendering a shell
// with a different runtime setting must use that request's configuration.
const buildUrl = process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL;
const buildOrigin = parseHubOrigin(buildUrl);

export function xmatrixHubOrigin(): string {
  const current = process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL;
  return current === buildUrl ? buildOrigin : parseHubOrigin(current);
}

/** Only an admitted app or its packaged extension can use bearer transport. */
export function directHubRequest(token: string): { origin: string; headers: Record<string, string> } | null {
  if (!token || process.env.NEXT_PUBLIC_XMATRIX_DIRECT_HUB_READS === "0" || typeof window === "undefined") return null;
  if (window.location?.origin !== appUrl.origin && extensionEmbedParent() === null) return null;
  const identity = admittedAppIdentity();
  return identity ? { origin: xmatrixHubOrigin(), headers: clientCompatibilityHeaders(identity) } : null;
}

// Remember an unmounted Worker (e.g. local next dev) only for this page load.
const unavailableEdgeHubProxyWindows = new WeakSet<object>();

/**
 * One transport for JSON, raw and explicit Hub requests. A fallback calls
 * the network directly so it can never be upgraded again. Request objects
 * and non-JSON bodies belong to their original streaming transports.
 */
export async function fetchWithHubTransport(
  send: typeof fetch, input: RequestInfo | URL, init: RequestInit, explicitHubPath?: string,
): Promise<Response> {
  const web = () => send(input, init);
  if (typeof window === "undefined" || typeof input !== "string" || (init.body != null && typeof init.body !== "string")) return web();
  const path = explicitHubPath ?? webProxyHubPath(input);
  if (!path?.startsWith("/api/")) return web();
  const method = init.method?.toUpperCase() ?? "GET";
  const transport = hubTransport(method, path.split("?", 1)[0]);
  if (!transport || transport === "stream" || (transport === "direct" && method !== "GET")) return web();
  const headers = new Headers(init.headers);
  const token = /^Bearer\s+(\S+)$/iu.exec(headers.get("authorization") ?? "")?.[1];
  if (!token) return web();
  const direct = directHubRequest(token);
  if (!direct) return web();

  const extension = extensionEmbedParent() !== null;
  // An already expired JWT cannot make a successful edge hop. Ask the
  // session owner to renew while the original Web route uses its cookies.
  if (!extension && accessTokenNeedsRefresh(token, undefined, 1)) {
    noteRejectedToken(401, true);
    return web();
  }
  for (const [name, value] of Object.entries(direct.headers)) headers.set(name, value);
  // The Hub marks private answers no-store. "default" lets browsers retain
  // the CORS preflight when connecting to the Hub origin.
  const hop: RequestInit = { ...init, headers, credentials: "omit", cache: "default" };
  const edge = !extension && transport !== "direct" && !unavailableEdgeHubProxyWindows.has(window);
  const origins = edge ? [EDGE_HUB_PROXY_PREFIX, direct.origin] : [direct.origin];
  for (const origin of origins) {
    let response: Response;
    try {
      response = await send(`${origin}${path}`, hop);
    } catch (cause) {
      if (init.signal?.aborted || transport === "command" || (cause instanceof DOMException && cause.name === "AbortError")) throw cause;
      continue;
    }
    if (response.status === 401 || response.status === 426) {
      // Keep the session owner informed even when cookie renewal succeeds.
      noteRejectedToken(response.status, true);
      return web();
    }
    if (origin === EDGE_HUB_PROXY_PREFIX && response.headers.get(EDGE_HUB_PROXY_HEADER) !== "1"
      && (response.status === 404 || response.status === 405)) {
      unavailableEdgeHubProxyWindows.add(window);
      continue;
    }
    return response;
  }
  return web();
}
