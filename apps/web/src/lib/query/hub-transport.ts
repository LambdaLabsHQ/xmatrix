import { clientCompatibilityHeaders, DEFAULT_HUB_URL, HUB_ROUTES, normalizeHubUrl } from "@xmatrix/protocol";
import { EDGE_HUB_PROXY_HEADER, EDGE_HUB_PROXY_PREFIX, hubTransport, webProxyHubPath } from "@xmatrix/protocol/hub-transport";
import { admittedAppIdentity } from "../app-admission";
import { noteRejectedToken, renewLiveSessionToken, resolveLiveSessionToken } from "../auth-events";
import { accessTokenNeedsRefresh } from "../auth-session-policy";
import { extensionEmbedParent } from "../extension-embed-origins";
import { appUrl } from "../site-url";
import { HUB_READ_HOP_TIMEOUT_MS } from "./read-hop";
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
// Temporarily cool down the edge proxy hop when a read times out / drops on
// edge and immediately succeeds on direct, avoiding repeated 3.5s stalls across
// concurrent requests on a half-open HTTP/2 socket.
const EDGE_HOP_COOLDOWN_MS = 15_000;
const edgeHopCooldownUntil = new WeakMap<object, number>();

function renewalAbortError(signal: AbortSignal | null | undefined): unknown {
  if (signal?.reason !== undefined) return signal.reason;
  return new DOMException("The operation was aborted.", "AbortError");
}

/** Each eligible hop, including the final Web fallback, owns an inactivity
 * deadline through the last response byte: response headers and incoming body
 * chunks renew the stall timer while caller cancellation always wins. */
function readHopDeadline(timeoutMs: number, caller?: AbortSignal | null) {
  const controller = new AbortController();
  const abortTimeout = () => controller.abort(new DOMException("Hub read hop timed out", "TimeoutError"));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    if (timer !== undefined) clearTimeout(timer);
    if (!controller.signal.aborted && !caller?.aborted) {
      timer = setTimeout(abortTimeout, timeoutMs);
    }
  };
  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  reset();
  const signal = caller ? AbortSignal.any([caller, controller.signal]) : controller.signal;
  return {
    signal,
    clear,
    async finish(response: Response) {
      reset();
      try {
        return await bufferResponseWithinSignal(response, signal, reset);
      } catch (error) {
        // A refusal is authoritative even when its explanation never
        // arrives. Losing that body must not trigger a new transport.
        if (caller?.aborted || response.status < 400) throw error;
        return new Response(null, response);
      }
    },
  };
}

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

async function bufferResponseWithinSignal(
  response: Response,
  signal: AbortSignal,
  onProgress?: () => void,
): Promise<Response> {
  if (NULL_BODY_STATUSES.has(response.status) || response.body === null) {
    return response;
  }
  const abortError = () =>
    signal.reason ?? new DOMException("Hub read hop timed out", "TimeoutError");
  if (signal.aborted) {
    void response.body.cancel().catch(() => undefined);
    throw abortError();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let abortedReject: ((reason?: unknown) => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    abortedReject = reject;
  });
  void abortPromise.catch(() => undefined);
  const onAbort = () => {
    abortedReject?.(abortError());
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), abortPromise]);
      if (signal.aborted) throw abortError();
      if (next.done) break;
      if (next.value && next.value.byteLength > 0) {
        onProgress?.();
        chunks.push(next.value);
        totalBytes += next.value.byteLength;
      }
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(merged, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/**
 * One transport for JSON, raw and explicit Hub requests. A fallback calls
 * the network directly so it can never be upgraded again. Request objects
 * and non-JSON bodies belong to their original streaming transports.
 */
export async function fetchWithHubTransport(
  send: typeof fetch,
  input: RequestInfo | URL,
  init: RequestInit,
  explicitHubPath?: string,
  options?: { readonly readHopTimeoutMs?: number },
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
  const hasWindow = typeof window !== "undefined";
  const isStringInput = typeof input === "string";
  const path = isStringInput ? (explicitHubPath ?? webProxyHubPath(input)) : undefined;
  const method = init.method?.toUpperCase() ?? "GET";
  const transport = path?.startsWith("/api/") ? hubTransport(method, path.split("?", 1)[0]) : undefined;
  const direct = hasWindow && token ? directHubRequest(token) : null;
  const isExtension = hasWindow && extensionEmbedParent() !== null;
  // A pending switch can be stuck on this very edge connection. Keepalive
  // checkpoints use the admitted direct hop once, still as commands. Ordinary
  // completed timings keep the cheap same-origin path.
  const switchCheckpoint = init.keepalive && path === HUB_ROUTES.observable_channel_switch_timing;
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
    edgeAvailable: hasWindow
      && !switchCheckpoint
      && !unavailableEdgeHubProxyWindows.has(window)
      && (edgeHopCooldownUntil.get(window) ?? 0) <= Date.now(),
    tokenExpired: Boolean(token && accessTokenNeedsRefresh(token, undefined, 1)),
  });
  const readHopTimeoutMs = plan.mode === "hub" && plan.transport === "read"
    ? options?.readHopTimeoutMs ?? HUB_READ_HOP_TIMEOUT_MS : 0;
  const web = async () => {
    const request = webInit(token);
    if (readHopTimeoutMs <= 0) return send(input, request);
    const deadline = readHopDeadline(readHopTimeoutMs, init.signal);
    try {
      const response = await send(input, { ...request, signal: deadline.signal });
      return await deadline.finish(response);
    } finally {
      deadline.clear();
    }
  };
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
  let edgeFailed = false;
  for (const hop of plan.hops) {
    const origin = hop === "edge" ? EDGE_HUB_PROXY_PREFIX : direct.origin;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const deadline = readHopTimeoutMs > 0 ? readHopDeadline(readHopTimeoutMs, init.signal) : undefined;
      try {
        const hopInit = buildHop(token);
        if (deadline) hopInit.signal = deadline.signal;
        const response = await send(`${origin}${path}`, hopInit);
        const decision = decideHubHopResponse({
          hop,
          status: response.status,
          hasEdgeProxyMarker: response.headers.get(EDGE_HUB_PROXY_HEADER) === "1",
          isExtension,
          renewedAfter401,
        });
        if (decision.outcome === "return_response") {
          const finalResponse = deadline ? await deadline.finish(response) : response;
          if (hop === "direct" && edgeFailed && hasWindow) {
            edgeHopCooldownUntil.set(window, Date.now() + EDGE_HOP_COOLDOWN_MS);
          }
          return finalResponse;
        }
        deadline?.clear();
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
      } catch (cause) {
        const hopTimedOut = Boolean(deadline?.signal.aborted && !init.signal?.aborted);
        const aborted = Boolean(init.signal?.aborted) || (!hopTimedOut && cause instanceof DOMException && cause.name === "AbortError");
        if (decideHubHopError({ transport: plan.transport, aborted }) === "rethrow") throw cause;
        if (hop === "edge") edgeFailed = true;
        break;
      } finally {
        deadline?.clear();
      }
    }
  }
  return web();
}
