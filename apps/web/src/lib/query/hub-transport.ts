import { clientCompatibilityHeaders, DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";
import { EDGE_HUB_PROXY_HEADER, EDGE_HUB_PROXY_PREFIX, hubTransport, webProxyHubPath } from "@xmatrix/protocol/hub-transport";
import { admittedAppIdentity } from "../app-admission";
import { noteRejectedToken, renewLiveSessionToken, resolveLiveSessionToken } from "../auth-events";
import { accessTokenNeedsRefresh } from "../auth-session-policy";
import { extensionEmbedParent } from "../extension-embed-origins";
import { appUrl } from "../site-url";
import {
  decideHubHopError,
  decideHubHopResponse,
  decideHubRenewalOutcome,
  planHubTransportAttempt,
} from "./hub-transport-policy";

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

function renewalAbortError(signal: AbortSignal | null | undefined): unknown {
  if (signal?.reason !== undefined) return signal.reason;
  return new DOMException("The operation was aborted.", "AbortError");
}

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
  const hasWindow = typeof window !== "undefined";
  const isStringInput = typeof input === "string";
  const path = isStringInput ? (explicitHubPath ?? webProxyHubPath(input)) : undefined;
  const method = init.method?.toUpperCase() ?? "GET";
  const transport = path?.startsWith("/api/") ? hubTransport(method, path.split("?", 1)[0]) : undefined;
  const direct = hasWindow && token ? directHubRequest(token) : null;
  const isExtension = hasWindow && extensionEmbedParent() !== null;
  const plan = planHubTransportAttempt({
    hasWindow,
    isStringInput,
    hasNonStringBody: init.body != null && typeof init.body !== "string",
    hasApiPath: Boolean(path?.startsWith("/api/")),
    method,
    transport,
    hasToken: Boolean(token),
    admitted: direct !== null,
    isExtension,
    edgeAvailable: hasWindow && !unavailableEdgeHubProxyWindows.has(window),
    tokenExpired: Boolean(token && accessTokenNeedsRefresh(token, undefined, 1)),
  });
  if (plan.mode === "web" || !direct || !token || !path) return web();

  const attemptTokenRenewal = async (forceRefresh: boolean): Promise<boolean> => {
    const renewed = await renewLiveSessionToken(token!, { forceRefresh }, init.signal);
    const outcome = decideHubRenewalOutcome(init.signal?.aborted ? "aborted" : renewed ? "renewed" : "failed");
    if (outcome === "abort") throw renewalAbortError(init.signal);
    if (outcome === "proceed" && renewed) {
      token = renewed;
      return true;
    }
    return false;
  };

  // An already expired JWT cannot make a successful edge hop. Ask AuthProvider
  // for a single-flight renewal so concurrent waking requests stay on /_hub;
  // if unavailable, signal renewal while the original Web route uses its cookies.
  if (plan.preRenew && !(await attemptTokenRenewal(false))) {
    noteRejectedToken(401, true);
    return web();
  }
  const buildHop = (currentToken: string): RequestInit => {
    const hopHeaders = new Headers(init.headers);
    hopHeaders.set("authorization", `Bearer ${currentToken}`);
    for (const [name, value] of Object.entries(direct.headers)) hopHeaders.set(name, value);
    // The Hub marks private answers no-store. "default" lets browsers retain
    // the CORS preflight when connecting to the Hub origin.
    return { ...init, headers: hopHeaders, credentials: "omit", cache: "default" };
  };
  let renewedAfter401 = false;
  for (const hop of plan.hops) {
    const origin = hop === "edge" ? EDGE_HUB_PROXY_PREFIX : direct.origin;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response: Response;
      try {
        response = await send(`${origin}${path}`, buildHop(token));
      } catch (cause) {
        const aborted = Boolean(init.signal?.aborted) || (cause instanceof DOMException && cause.name === "AbortError");
        if (decideHubHopError({ transport: plan.transport, aborted }) === "rethrow") throw cause;
        break;
      }
      const decision = decideHubHopResponse({
        hop,
        status: response.status,
        hasEdgeProxyMarker: response.headers.get(EDGE_HUB_PROXY_HEADER) === "1",
        isExtension,
        renewedAfter401,
      });
      if (decision.outcome === "retry_after_401_renewal") {
        if (await attemptTokenRenewal(true)) {
          renewedAfter401 = true;
          continue;
        }
        if (isExtension) return response;
        noteRejectedToken(401, true);
        return web();
      }
      if (decision.outcome === "fallback_web_and_notify") {
        // Keep the session owner informed even when cookie renewal succeeds.
        noteRejectedToken(decision.status, true);
        return web();
      }
      if (decision.outcome === "disable_edge_and_next_hop") {
        unavailableEdgeHubProxyWindows.add(window);
        break;
      }
      return response;
    }
  }
  return web();
}
