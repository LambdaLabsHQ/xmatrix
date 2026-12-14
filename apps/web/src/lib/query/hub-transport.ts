import { clientCompatibilityHeaders, DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";
import { EDGE_HUB_PROXY_HEADER, EDGE_HUB_PROXY_PREFIX, hubTransport, webProxyHubPath } from "@xmatrix/protocol/hub-transport";
import { admittedAppIdentity } from "../app-admission";
import { noteRejectedToken, renewLiveSessionToken, resolveLiveSessionToken } from "../auth-events";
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
  const rawHeaders = new Headers(init.headers);
  const rawToken = /^Bearer\s+(\S+)$/iu.exec(rawHeaders.get("authorization") ?? "")?.[1];
  let token = rawToken ? resolveLiveSessionToken(rawToken) : undefined;
  const webInit = (currentToken: string | undefined): RequestInit => {
    if (!currentToken || currentToken === rawToken) return init;
    const nextHeaders = new Headers(init.headers);
    nextHeaders.set("authorization", `Bearer ${currentToken}`);
    return { ...init, headers: nextHeaders };
  };
  const web = () => send(input, webInit(token));
  if (typeof window === "undefined" || typeof input !== "string" || (init.body != null && typeof init.body !== "string")) return web();
  const path = explicitHubPath ?? webProxyHubPath(input);
  if (!path?.startsWith("/api/")) return web();
  const method = init.method?.toUpperCase() ?? "GET";
  const transport = hubTransport(method, path.split("?", 1)[0]);
  if (!transport || transport === "stream" || (transport === "direct" && method !== "GET")) return web();
  if (!token) return web();
  const direct = directHubRequest(token);
  if (!direct) return web();

  const extension = extensionEmbedParent() !== null;
  // An already expired JWT cannot make a successful edge hop. Ask AuthProvider
  // for a single-flight renewal so concurrent waking requests stay on /_hub;
  // if unavailable, signal renewal while the original Web route uses its cookies.
  if (!extension && accessTokenNeedsRefresh(token, undefined, 1)) {
    const renewed = await renewLiveSessionToken(token, { forceRefresh: false }, init.signal);
    if (renewed) {
      token = renewed;
    } else {
      noteRejectedToken(401, true);
      return web();
    }
  }
  const buildHop = (currentToken: string): RequestInit => {
    const hopHeaders = new Headers(init.headers);
    hopHeaders.set("authorization", `Bearer ${currentToken}`);
    for (const [name, value] of Object.entries(direct.headers)) hopHeaders.set(name, value);
    // The Hub marks private answers no-store. "default" lets browsers retain
    // the CORS preflight when connecting to the Hub origin.
    return { ...init, headers: hopHeaders, credentials: "omit", cache: "default" };
  };
  const edge = !extension && transport !== "direct" && !unavailableEdgeHubProxyWindows.has(window);
  const origins = edge ? [EDGE_HUB_PROXY_PREFIX, direct.origin] : [direct.origin];
  let renewedAfter401 = false;
  for (const origin of origins) {
    for (;;) {
      let response: Response;
      try {
        response = await send(`${origin}${path}`, buildHop(token));
      } catch (cause) {
        if (init.signal?.aborted || transport === "command" || (cause instanceof DOMException && cause.name === "AbortError")) throw cause;
        break;
      }
      if (response.status === 401 && !extension && !renewedAfter401) {
        const renewed = await renewLiveSessionToken(token, { forceRefresh: true }, init.signal);
        if (renewed) {
          token = renewed;
          renewedAfter401 = true;
          continue;
        }
      }
      if (response.status === 401 || response.status === 426) {
        // Keep the session owner informed even when cookie renewal succeeds.
        noteRejectedToken(response.status, true);
        return web();
      }
      if (origin === EDGE_HUB_PROXY_PREFIX && response.headers.get(EDGE_HUB_PROXY_HEADER) !== "1"
        && (response.status === 404 || response.status === 405)) {
        unavailableEdgeHubProxyWindows.add(window);
        break;
      }
      return response;
    }
  }
  return web();
}
