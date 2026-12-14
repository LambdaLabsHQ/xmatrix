import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  CLIENT_COMPATIBILITY_POLICY,
  clientCompatibilityHeaders,
  evaluateClientCompatibility,
  withRoute,
} from "@xmatrix/protocol";
import { getXMatrixHubUrl } from "@/lib/xmatrix";
import {
  HUB_TRANSPORT_HEADER,
  appendServerTiming,
  fetchXMatrixHub,
  formatHubServerTiming,
} from "@/lib/xmatrix-server-hub";
import {
  requestAuthorizationNeedsRefresh,
  resolveProxyAuthorization,
} from "@/lib/xmatrix-proxy-auth";
import { accessTokenNeedsRefresh } from "@/lib/auth-session-policy";
import {
  NATIVE_ACCESS_COOKIE,
  NATIVE_REFRESH_COOKIE,
  TransientNativeSessionRefreshError,
  clearNativeSessionCookies,
  refreshNativeSession,
  setNativeSessionCookies,
} from "@/lib/native-session";
import {
  APP_COMPATIBILITY_COOKIE,
  appCompatibilityRequiredForProxyRoute,
  parseAppCompatibilityCookie,
} from "@/lib/client-compatibility-server";
import {
  ProxySessionRefreshError,
  classifyProxyFailure,
  logProxyFailure,
} from "@/lib/xmatrix-proxy-failure";
import {
  createHubRouteHandlers,
  pickSearchParams,
  withSearchParams,
  type HubProxyRequest,
} from "@/lib/xmatrix-proxy-handlers";

const MAX_PROXY_BODY_BYTES = 10 * 1024 * 1024;

export { pickSearchParams, withSearchParams };

export async function proxyXMatrixRequest(input: HubProxyRequest): Promise<NextResponse> {
  if (input.body && byteLength(input.body) > MAX_PROXY_BODY_BYTES) {
    return NextResponse.json(
      { error: `Request body exceeds ${MAX_PROXY_BODY_BYTES} bytes` },
      { status: 413 }
    );
  }

  const clientCompatibility = await getProxyClientCompatibility();
  if (appCompatibilityRequiredForProxyRoute(input.route) && !clientCompatibility) {
    return NextResponse.json(evaluateClientCompatibility({
      component: "app",
      version: "missing",
      protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
    }), { status: 426, headers: { "cache-control": "private, no-store" } });
  }

  if (input.signal?.aborted) {
    return new NextResponse(null, { status: 499 });
  }

  const controller = new AbortController();
  // Product media and other large proxy downloads can exceed 15s on cold paths.
  const timeout = setTimeout(() => controller.abort(), 60_000);
  const fetchSignal = input.signal
    ? AbortSignal.any([controller.signal, input.signal])
    : controller.signal;

  const startedAt = Date.now();
  try {
    const authorization = input.skipAuthorization
      ? undefined
      : await getProxyAuthorization(input.authorization, fetchSignal)
          .catch((cause) => { throw new ProxySessionRefreshError(cause); });
    const hop = await fetchXMatrixHub(withRoute(getXMatrixHubUrl(), input.route), {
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
    });
    const response = hop.response;

    if (input.signal?.aborted && !controller.signal.aborted) {
      void response.body?.cancel().catch(() => undefined);
      return new NextResponse(null, { status: 499 });
    }

    // Null-body statuses (204/205/304) must receive `null` rather than an empty
    // ArrayBuffer; workerd warns on zero-length non-null bodies for 204 responses.
    const isNullBodyStatus = response.status === 204 || response.status === 205 || response.status === 304;
    if (isNullBodyStatus) {
      void response.body?.cancel().catch(() => undefined);
    }
    // Streaming is opt-in because some callers may rely on the historical
    // fully-buffered proxy behavior. Channel history opts in so the Hub→Web
    // and Web→browser transfers overlap instead of running serially.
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
    const headers: Record<string, string> = {
      ...(isNullBodyStatus
        ? (upstreamContentType ? { "content-type": upstreamContentType } : {})
        : { "content-type": upstreamContentType || "application/json" }),
      "cache-control": response.headers.get("cache-control") || "no-store",
    };
    const upstreamEncoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    const upstreamEncoded = Boolean(upstreamEncoding && upstreamEncoding !== "identity");
    for (const name of forwardNames) {
      if (name === "content-type" || name === "cache-control") continue;
      if (name === "content-length") {
        if (isNullBodyStatus) continue;
        const value = response.headers.get(name);
        if (!value) continue;
        if (body instanceof ArrayBuffer) {
          headers[name] = String(body.byteLength);
        } else if (!upstreamEncoded) {
          headers[name] = value;
        }
        continue;
      }
      const value = response.headers.get(name);
      if (value) headers[name] = value;
    }
    const outgoing = new NextResponse(body, {
      status: response.status,
      headers,
    });
    outgoing.headers.set(HUB_TRANSPORT_HEADER, hop.transport);
    appendServerTiming(
      outgoing.headers,
      formatHubServerTiming({
        phase: "web-proxy",
        totalMs: Date.now() - startedAt,
        hubDurationMs: hop.hubDurationMs,
        transport: hop.transport,
        placement: hop.placement,
      }),
    );
    return outgoing;
  } catch (cause) {
    if (input.signal?.aborted && !controller.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    const failure = classifyProxyFailure({ cause, timedOut: controller.signal.aborted });
    logProxyFailure({
      route: input.route,
      method: input.method,
      elapsedMs: Date.now() - startedAt,
      failure,
      cause,
    });
    return NextResponse.json(
      { error: failure.error, reason: failure.reason, retryable: failure.retryable },
      { status: failure.status }
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const {
  forwardXMatrixRequest,
  hubRouteHandler,
} = createHubRouteHandlers(proxyXMatrixRequest);

async function getProxyClientCompatibility() {
  const cookieStore = await cookies();
  return parseAppCompatibilityCookie(cookieStore.get(APP_COMPATIBILITY_COOKIE)?.value);
}

function byteLength(value: string | ArrayBuffer) {
  return typeof value === "string" ? new TextEncoder().encode(value).byteLength : value.byteLength;
}

export async function getProxyAuthorization(
  requestAuthorization?: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const explicitAuthorization = requestAuthorization?.trim();
  if (explicitAuthorization && !requestAuthorizationNeedsRefresh(explicitAuthorization)) {
    return explicitAuthorization;
  }

  const cookieAuthorization = await getCookieAuthorization(signal);
  return resolveProxyAuthorization({
    requestAuthorization: explicitAuthorization,
    cookieAuthorization,
  });
}

async function getCookieAuthorization(signal?: AbortSignal): Promise<string | undefined> {
  const nativeAuthorization = await getNativeSessionCookieAuthorization(signal);
  if (nativeAuthorization) return nativeAuthorization;

  const betterAuthAuthorization = await getBetterAuthCookieAuthorization(signal);
  if (betterAuthAuthorization) return betterAuthAuthorization;

  // Mock-auth builds (local stack, browser e2e) have no session cookie; the
  // signed-in mock user is the build's own token. Production never sets it.
  const mockToken = process.env.NEXT_PUBLIC_XMATRIX_MOCK_AUTH_TOKEN?.trim();
  if (mockToken) return `Bearer ${mockToken}`;

  return undefined;
}

async function getNativeSessionCookieAuthorization(signal?: AbortSignal): Promise<string | undefined> {
  const cookieStore = await cookies();
  const token = cookieStore.get(NATIVE_ACCESS_COOKIE)?.value?.trim();
  const refreshToken = cookieStore.get(NATIVE_REFRESH_COOKIE)?.value?.trim();
  if (token && !accessTokenNeedsRefresh(token)) {
    return `Bearer ${token}`;
  }
  if (!refreshToken) {
    if (token) clearNativeSessionCookies(cookieStore);
    return undefined;
  }

  const refreshed = await refreshNativeSession(refreshToken, signal).catch((error) => {
    if (error instanceof TransientNativeSessionRefreshError) {
      return "transient" as const;
    }
    throw error;
  });
  if (refreshed === "transient") {
    return token ? `Bearer ${token}` : undefined;
  }
  if (!refreshed) {
    clearNativeSessionCookies(cookieStore);
    return undefined;
  }

  setNativeSessionCookies(cookieStore, refreshed);
  return `Bearer ${refreshed.token}`;
}

async function getBetterAuthCookieAuthorization(signal?: AbortSignal): Promise<string | undefined> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
  if (!cookieHeader) return undefined;

  const { response } = await fetchXMatrixHub(withRoute(getXMatrixHubUrl(), "/api/auth/token"), {
    headers: {
      cookie: cookieHeader,
    },
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    return undefined;
  }

  const payload = (await response.json().catch(() => ({}))) as { token?: string };
  const token = payload.token?.trim();
  return token ? `Bearer ${token}` : undefined;
}
