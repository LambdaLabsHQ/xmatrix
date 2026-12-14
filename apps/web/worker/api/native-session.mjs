import { HUB_ROUTES, withRoute } from "@xmatrix/protocol";
import { fetchEdgeHub } from "../../edge-hub-proxy.mjs";
import { createHeadersCookieWriter, parseCookieHeader } from "../request-context.mjs";
import {
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
  TransientNativeSessionRefreshError,
  accessTokenNeedsRefresh,
  clearNativeSessionCookies,
  decodeNativeSessionProfileForToken,
  isCompleteAuthResponse,
  isTransientHubStatus,
  normalizeAuthProvider,
  refreshNativeSession,
  resolveWorkerHubOrigin,
  revokeNativeSession,
  setNativeSessionCookies,
} from "./native-session-core.mjs";

function sessionResponse(payload) {
  return {
    token: payload.token,
    ...(payload.authProvider ? { authProvider: payload.authProvider } : {}),
    user: payload.user,
    hubUrl: payload.hubUrl,
    relayUrl: payload.relayUrl,
  };
}

async function loadUserFromAccessToken(token, env, fetchImpl) {
  let response;
  try {
    ({ response } = await fetchEdgeHub(
      env,
      withRoute(resolveWorkerHubOrigin(env), HUB_ROUTES.me),
      {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      },
      fetchImpl ? { fetch: fetchImpl } : {},
    ));
  } catch {
    throw new TransientNativeSessionRefreshError("Native session verification is temporarily unavailable");
  }

  if (!response.ok) {
    if (isTransientHubStatus(response.status)) {
      throw new TransientNativeSessionRefreshError("Native session verification is temporarily unavailable");
    }
    return null;
  }

  const payload = await response.json().catch(() => null);
  if (!payload?.user || !payload.hubUrl || !payload.relayUrl) {
    return null;
  }
  return {
    user: payload.user,
    hubUrl: payload.hubUrl,
    relayUrl: payload.relayUrl,
  };
}

export async function handleNativeSessionRoute(request, url, env, options = {}) {
  const method = request.method.toUpperCase();
  const fetchImpl = options.fetch;

  if (method === "GET") {
    const forceRefresh = url.searchParams.get("forceRefresh") === "1" || url.searchParams.get("verify") === "1";
    const cookies = parseCookieHeader(request.headers.get("cookie"));
    const accessToken = cookies.get(NATIVE_ACCESS_COOKIE);
    const refreshToken = cookies.get(NATIVE_REFRESH_COOKIE);
    const authProvider = normalizeAuthProvider(cookies.get(NATIVE_PROVIDER_COOKIE));
    const rawProfile = cookies.get(NATIVE_PROFILE_COOKIE);

    if (!refreshToken) {
      return Response.json(
        { session: null },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    try {
      if (!forceRefresh && accessToken && !accessTokenNeedsRefresh(accessToken)) {
        const cachedProfile = decodeNativeSessionProfileForToken(rawProfile, accessToken);
        if (cachedProfile) {
          return Response.json(
            {
              session: sessionResponse({
                token: accessToken,
                refreshToken,
                authProvider,
                user: cachedProfile.user,
                hubUrl: cachedProfile.hubUrl,
                relayUrl: cachedProfile.relayUrl,
              }),
            },
            { headers: { "cache-control": "private, no-store" } },
          );
        }
      }

      const current = !forceRefresh && accessToken && !accessTokenNeedsRefresh(accessToken)
        ? await loadUserFromAccessToken(accessToken, env, fetchImpl)
        : null;
      if (current && accessToken) {
        const hydrated = {
          token: accessToken,
          refreshToken,
          authProvider,
          user: current.user,
          hubUrl: current.hubUrl,
          relayUrl: current.relayUrl,
        };
        const headers = new Headers({
          "content-type": "application/json",
          "cache-control": "private, no-store",
        });
        setNativeSessionCookies(createHeadersCookieWriter(headers), hydrated);
        return new Response(JSON.stringify({ session: sessionResponse(hydrated) }), {
          status: 200,
          headers,
        });
      }

      const refreshed = await refreshNativeSession(refreshToken, { env, fetch: fetchImpl });
      const headers = new Headers({
        "content-type": "application/json",
        "cache-control": "private, no-store",
      });
      const cookieWriter = createHeadersCookieWriter(headers);
      if (refreshed) setNativeSessionCookies(cookieWriter, refreshed);
      else clearNativeSessionCookies(cookieWriter);
      return new Response(
        JSON.stringify({ session: refreshed ? sessionResponse(refreshed) : null }),
        { status: 200, headers },
      );
    } catch (error) {
      if (error instanceof TransientNativeSessionRefreshError) {
        console.warn("[auth] native session temporarily unavailable", error.message);
        return Response.json(
          { error: error.message, code: "hub_unavailable" },
          { status: 503, headers: { "cache-control": "no-store" } },
        );
      }
      throw error;
    }
  }

  if (method === "POST" || method === "DELETE") {
    // Session cookies are mutated only by same-origin pages; cross-site requests cannot plant or revoke them.
    if (request.headers.get("origin") !== url.origin) {
      return Response.json(
        { error: "Cross-site request refused" },
        { status: 403, headers: { "cache-control": "private, no-store" } },
      );
    }
  }

  if (method === "POST") {
    const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (contentType !== "application/json") {
      return Response.json(
        { error: "Content-Type must be application/json" },
        { status: 415, headers: { "cache-control": "private, no-store" } },
      );
    }
    const payload = await request.json().catch(() => ({}));
    if (!isCompleteAuthResponse(payload)) {
      return Response.json(
        { error: "Native session payload is incomplete" },
        { status: 400, headers: { "cache-control": "private, no-store" } },
      );
    }
    const headers = new Headers({
      "content-type": "application/json",
      "cache-control": "private, no-store",
    });
    setNativeSessionCookies(createHeadersCookieWriter(headers), payload);
    return new Response(JSON.stringify({ session: sessionResponse(payload) }), {
      status: 200,
      headers,
    });
  }

  if (method === "DELETE") {
    const refreshToken = parseCookieHeader(request.headers.get("cookie")).get(NATIVE_REFRESH_COOKIE);
    if (refreshToken) await revokeNativeSession(refreshToken, { env, fetch: fetchImpl });
    const headers = new Headers({
      "content-type": "application/json",
      "cache-control": "private, no-store",
    });
    clearNativeSessionCookies(createHeadersCookieWriter(headers));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
}
