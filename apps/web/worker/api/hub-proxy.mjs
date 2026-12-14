import {
  CLIENT_COMPATIBILITY_POLICY,
  clientCompatibilityHeaders,
  evaluateClientCompatibility,
  parseClientCompatibilityIdentity,
  withRoute,
} from "@xmatrix/protocol";
import { RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH } from "@xmatrix/protocol/relay-v2/message-attachment";
import {
  APP_COMPATIBILITY_COOKIE,
  HUB_TRANSPORT_HEADER,
  appendServerTiming,
  fetchEdgeHub,
  formatHubServerTiming,
} from "../../edge-hub-proxy.mjs";
import {
  createContextCookieWriter,
  getRuntimeEnvVar,
  getWorkerEnv,
  getWorkerRequestCookies,
  getWorkerRequestHeaders,
} from "../request-context.mjs";
import {
  NATIVE_ACCESS_COOKIE,
  NATIVE_REFRESH_COOKIE,
  TransientNativeSessionRefreshError,
  accessTokenNeedsRefresh,
  clearNativeSessionCookies,
  decodeUnverifiedJwtClaims,
  refreshNativeSession,
  resolveWorkerHubOrigin,
  setNativeSessionCookies,
} from "./native-session-core.mjs";

const MAX_PROXY_BODY_BYTES = 10 * 1024 * 1024;

const PUBLIC_HISTORY_PROXY_ROUTE_RE =
  /^\/api\/public\/(?:(?:pages|channels)\/[^/]+|spaces\/[^/]+\/(?:pages|channels)\/[^/]+)\/(?:history|revisions\/[^/]+)$/u;

export function appCompatibilityRequiredForProxyRoute(route) {
  const pathname = new URL(route, "https://xmatrix.invalid").pathname;
  if (pathname.startsWith("/api/auth/")) return false;
  if (pathname.startsWith("/api/space-invites/")) return false;
  if (pathname === RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH) return false;
  if (PUBLIC_HISTORY_PROXY_ROUTE_RE.test(pathname)) return false;
  return true;
}

export function parseAppCompatibilityCookie(value) {
  if (!value || value.length > 256) return undefined;
  const parts = value.split("|");
  if (parts.length !== 4) return undefined;
  try {
    const identity = parseClientCompatibilityIdentity({
      component: decodeURIComponent(parts[0]),
      version: decodeURIComponent(parts[1]),
      protocolVersion: decodeURIComponent(parts[2]),
      platform: decodeURIComponent(parts[3]),
    });
    return identity?.component === "app" && evaluateClientCompatibility(identity).compatible
      ? identity
      : undefined;
  } catch {
    return undefined;
  }
}

export function withSearchParams(route, params) {
  const query = params.toString();
  return query ? `${route}?${query}` : route;
}

export function pickSearchParams(source, names) {
  const params = new URLSearchParams();
  for (const name of names) {
    const value = source.get(name);
    if (value) params.set(name, value);
  }
  return params;
}

export class ProxySessionRefreshError extends Error {
  constructor(cause) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "ProxySessionRefreshError";
  }
}

export function classifyProxyFailure({ cause, timedOut }) {
  if (cause instanceof ProxySessionRefreshError) {
    return {
      status: 503,
      reason: "session_refresh_failed",
      error: "Your xMatrix session could not be refreshed. Sign in again.",
      retryable: false,
    };
  }
  const name = cause instanceof Error ? cause.name : "";
  if (timedOut || name === "AbortError" || name === "TimeoutError") {
    return {
      status: 504,
      reason: "hub_timeout",
      error: "xMatrix hub did not respond in time.",
      retryable: false,
    };
  }
  return {
    status: 503,
    reason: "hub_unreachable",
    error: "xMatrix hub is unavailable right now.",
    retryable: true,
  };
}

function logProxyFailure({ route, method, elapsedMs, failure, cause }) {
  console.error("[xmatrix-proxy] upstream hop failed", {
    route,
    method,
    elapsedMs,
    reason: failure.reason,
    status: failure.status,
    cause: cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause),
  });
}

export function proxyFailureResponse({ route, method, startedAt, cause, timedOut }) {
  const failure = classifyProxyFailure({ cause, timedOut });
  logProxyFailure({
    route,
    method,
    elapsedMs: Date.now() - startedAt,
    failure,
    cause,
  });
  return Response.json(
    { error: failure.error, reason: failure.reason, retryable: failure.retryable },
    { status: failure.status },
  );
}

function authorizationJwtPayload(authorization) {
  const match = authorization?.trim().match(/^Bearer\s+([^\s]+)$/iu);
  return match?.[1] ? decodeUnverifiedJwtClaims(match[1]) : null;
}

function requestAuthorizationNeedsRefresh(
  authorization,
  nowSeconds = Math.floor(Date.now() / 1000),
  refreshMarginSeconds = 5 * 60,
) {
  const payload = authorizationJwtPayload(authorization);
  return typeof payload?.exp === "number" && payload.exp - nowSeconds < refreshMarginSeconds;
}

function authorizationSubjectsMatch(left, right) {
  const leftSubject = authorizationJwtPayload(left)?.sub;
  const rightSubject = authorizationJwtPayload(right)?.sub;
  return typeof leftSubject === "string" && leftSubject.length > 0 && leftSubject === rightSubject;
}

function resolveProxyAuthorization({ requestAuthorization, cookieAuthorization }) {
  const explicit = requestAuthorization?.trim();
  const fromCookie = cookieAuthorization?.trim();
  if (explicit) {
    if (
      fromCookie &&
      requestAuthorizationNeedsRefresh(explicit) &&
      authorizationSubjectsMatch(explicit, fromCookie)
    ) {
      return fromCookie;
    }
    return explicit;
  }
  return fromCookie || undefined;
}

function byteLength(value) {
  return typeof value === "string" ? new TextEncoder().encode(value).byteLength : value.byteLength;
}

async function getNativeSessionCookieAuthorization(env, signal, fetchImpl) {
  const cookies = getWorkerRequestCookies();
  const cookieWriter = createContextCookieWriter();
  const token = cookies.get(NATIVE_ACCESS_COOKIE)?.trim();
  const refreshToken = cookies.get(NATIVE_REFRESH_COOKIE)?.trim();
  if (token && !accessTokenNeedsRefresh(token)) {
    return `Bearer ${token}`;
  }
  if (!refreshToken) {
    if (token) clearNativeSessionCookies(cookieWriter);
    return undefined;
  }

  const refreshed = await refreshNativeSession(refreshToken, { env, signal, fetch: fetchImpl }).catch((error) => {
    if (error instanceof TransientNativeSessionRefreshError) {
      return "transient";
    }
    throw error;
  });
  if (refreshed === "transient") {
    return token ? `Bearer ${token}` : undefined;
  }
  if (!refreshed) {
    clearNativeSessionCookies(cookieWriter);
    return undefined;
  }

  setNativeSessionCookies(cookieWriter, refreshed);
  return `Bearer ${refreshed.token}`;
}

async function getBetterAuthCookieAuthorization(env, signal, fetchImpl) {
  const cookieHeader = getWorkerRequestHeaders()?.get("cookie")?.trim();
  if (!cookieHeader) return undefined;

  const { response } = await fetchEdgeHub(
    env,
    withRoute(resolveWorkerHubOrigin(env), "/api/auth/token"),
    {
      headers: { cookie: cookieHeader },
      cache: "no-store",
      ...(signal ? { signal } : {}),
    },
    fetchImpl ? { fetch: fetchImpl } : {},
  );
  if (!response.ok) return undefined;
  const payload = await response.json().catch(() => ({}));
  const token = typeof payload?.token === "string" ? payload.token.trim() : "";
  return token ? `Bearer ${token}` : undefined;
}

export async function getProxyAuthorization(requestAuthorization, signal, options = {}) {
  const explicitAuthorization = requestAuthorization?.trim();
  if (explicitAuthorization && !requestAuthorizationNeedsRefresh(explicitAuthorization)) {
    return explicitAuthorization;
  }
  const env = options.env ?? getWorkerEnv();
  const fetchImpl = options.fetch;

  const nativeAuth = await getNativeSessionCookieAuthorization(env, signal, fetchImpl);
  let cookieAuthorization = nativeAuth;
  if (!cookieAuthorization) {
    cookieAuthorization = await getBetterAuthCookieAuthorization(env, signal, fetchImpl);
  }
  if (!cookieAuthorization) {
    const mockToken = getRuntimeEnvVar("NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN")?.trim();
    if (mockToken) cookieAuthorization = `Bearer ${mockToken}`;
  }
  return resolveProxyAuthorization({
    requestAuthorization: explicitAuthorization,
    cookieAuthorization,
  });
}

export async function proxyXMatrixRequest(input, options = {}) {
  if (input.body && byteLength(input.body) > MAX_PROXY_BODY_BYTES) {
    return Response.json(
      { error: `Request body exceeds ${MAX_PROXY_BODY_BYTES} bytes` },
      { status: 413 },
    );
  }

  const clientCompatibility = parseAppCompatibilityCookie(
    getWorkerRequestCookies().get(APP_COMPATIBILITY_COOKIE),
  );
  if (appCompatibilityRequiredForProxyRoute(input.route) && !clientCompatibility) {
    return Response.json(
      evaluateClientCompatibility({
        component: "app",
        version: "missing",
        protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
      }),
      { status: 426, headers: { "cache-control": "private, no-store" } },
    );
  }

  if (input.signal?.aborted) {
    return new Response(null, { status: 499 });
  }

  const env = options.env ?? getWorkerEnv();
  const fetchImpl = options.fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  const fetchSignal = input.signal
    ? AbortSignal.any([controller.signal, input.signal])
    : controller.signal;

  const startedAt = Date.now();
  try {
    const authorization = input.skipAuthorization
      ? undefined
      : await getProxyAuthorization(input.authorization, fetchSignal, { env, fetch: fetchImpl })
          .catch((cause) => { throw new ProxySessionRefreshError(cause); });

    const hop = await fetchEdgeHub(
      env,
      withRoute(resolveWorkerHubOrigin(env), input.route),
      {
        method: input.method,
        headers: {
          ...(authorization ? { authorization } : {}),
          ...(clientCompatibility ? clientCompatibilityHeaders(clientCompatibility) : {}),
          ...(typeof input.body === "string" ? { "content-type": "application/json" } : {}),
          ...input.headers,
        },
        body: input.body,
        cache: "no-store",
        signal: fetchSignal,
      },
      fetchImpl ? { fetch: fetchImpl } : {},
    );
    const response = hop.response;

    if (input.signal?.aborted && !controller.signal.aborted) {
      void response.body?.cancel().catch(() => undefined);
      return new Response(null, { status: 499 });
    }

    const isNullBodyStatus = response.status === 204 || response.status === 205 || response.status === 304;
    if (isNullBodyStatus) {
      void response.body?.cancel().catch(() => undefined);
    }
    const body = isNullBodyStatus
      ? null
      : input.streamResponse ? response.body : await response.arrayBuffer();
    if (!isNullBodyStatus && input.streamResponse && response.body && input.signal) {
      input.signal.addEventListener(
        "abort",
        () => { void response.body?.cancel().catch(() => undefined); },
        { once: true },
      );
    }

    const forwardNames = input.responseHeaders ?? [
      "content-type",
      "content-length",
      "accept-ranges",
      "content-range",
      "content-disposition",
      "cache-control",
    ];
    const upstreamContentType = response.headers.get("content-type");
    const headers = new Headers({
      ...(isNullBodyStatus
        ? (upstreamContentType ? { "content-type": upstreamContentType } : {})
        : { "content-type": upstreamContentType || "application/json" }),
      "cache-control": response.headers.get("cache-control") || "no-store",
    });
    const upstreamEncoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    const upstreamEncoded = Boolean(upstreamEncoding && upstreamEncoding !== "identity");
    for (const name of forwardNames) {
      if (name === "content-type" || name === "cache-control") continue;
      if (name === "content-length") {
        if (isNullBodyStatus) continue;
        const value = response.headers.get(name);
        if (!value) continue;
        if (body instanceof ArrayBuffer) {
          headers.set(name, String(body.byteLength));
        } else if (!upstreamEncoded) {
          headers.set(name, value);
        }
        continue;
      }
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set(HUB_TRANSPORT_HEADER, hop.transport);
    appendServerTiming(
      headers,
      formatHubServerTiming({
        phase: "web-proxy",
        totalMs: Date.now() - startedAt,
        hubDurationMs: hop.hubDurationMs,
        transport: hop.transport,
        placement: hop.placement,
      }),
    );
    return new Response(body, { status: response.status, headers });
  } catch (cause) {
    if (input.signal?.aborted && !controller.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    return proxyFailureResponse({
      route: input.route,
      method: input.method,
      startedAt,
      cause,
      timedOut: controller.signal.aborted,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function forwardXMatrixRequest(request, input, options = {}) {
  const {
    body = input.method === "POST" || input.method === "PUT" || input.method === "PATCH",
    requestHeaders = [],
    ...rest
  } = input;
  const headers = {};
  for (const name of requestHeaders) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  let payload;
  if (body && !request.signal?.aborted) {
    try {
      payload = await request.text();
    } catch (error) {
      if (!request.signal?.aborted) throw error;
    }
  }
  return proxyXMatrixRequest(
    {
      ...rest,
      headers,
      authorization: request.headers.get("authorization") || undefined,
      signal: request.signal,
      ...(payload !== undefined ? { body: payload } : {}),
    },
    options,
  );
}
