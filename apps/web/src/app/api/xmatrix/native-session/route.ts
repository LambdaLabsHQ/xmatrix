import { NextResponse } from "next/server";
import { HUB_ROUTES, type AuthResponse, withRoute } from "@xmatrix/protocol";
import { accessTokenNeedsRefresh } from "@/lib/auth-session-policy";
import { getXMatrixHubUrl } from "@/lib/xmatrix";
import { fetchXMatrixHub } from "@/lib/xmatrix-server-hub";
import {
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
  TransientNativeSessionRefreshError,
  clearNativeSessionCookies,
  decodeNativeSessionProfileForToken,
  isCompleteAuthResponse,
  isTransientHubStatus,
  refreshNativeSession,
  revokeNativeSession,
  setNativeSessionCookies,
} from "@/lib/native-session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const forceRefresh = url.searchParams.get("forceRefresh") === "1" || url.searchParams.get("verify") === "1";
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const accessToken = cookies.get(NATIVE_ACCESS_COOKIE);
  const refreshToken = cookies.get(NATIVE_REFRESH_COOKIE);
  const authProvider = normalizeAuthProvider(cookies.get(NATIVE_PROVIDER_COOKIE));
  const rawProfile = cookies.get(NATIVE_PROFILE_COOKIE);

  if (!refreshToken) {
    return NextResponse.json({ session: null });
  }

  try {
    if (!forceRefresh && accessToken && !accessTokenNeedsRefresh(accessToken)) {
      const cachedProfile = decodeNativeSessionProfileForToken(rawProfile, accessToken);
      if (cachedProfile) {
        return NextResponse.json({
          session: sessionResponse({
            token: accessToken,
            refreshToken,
            authProvider,
            user: cachedProfile.user,
            hubUrl: cachedProfile.hubUrl,
            relayUrl: cachedProfile.relayUrl,
          }),
        }, { headers: { "cache-control": "private, no-store" } });
      }
    }

    // Skip the doomed GET /api/auth/me round trip when forcing a refresh after a 401
    // or when the cached access JWT is already expired / within its refresh window.
    const current = !forceRefresh && accessToken && !accessTokenNeedsRefresh(accessToken)
      ? await loadUserFromAccessToken(accessToken)
      : null;
    if (current && accessToken) {
      const hydrated: AuthResponse = {
        token: accessToken,
        refreshToken,
        authProvider,
        user: current.user,
        hubUrl: current.hubUrl,
        relayUrl: current.relayUrl,
      };
      const response = NextResponse.json({
        session: sessionResponse(hydrated),
      }, { headers: { "cache-control": "private, no-store" } });
      setNativeSessionCookies(response.cookies, hydrated);
      return response;
    }

    const refreshed = await refreshNativeSession(refreshToken);
    const response = NextResponse.json({ session: refreshed ? sessionResponse(refreshed) : null });
    if (refreshed) setNativeSessionCookies(response.cookies, refreshed);
    else clearNativeSessionCookies(response.cookies);
    return response;
  } catch (error) {
    if (error instanceof TransientNativeSessionRefreshError) {
      console.warn("[auth] native session temporarily unavailable", error.message);
      return NextResponse.json(
        { error: error.message, code: "hub_unavailable" },
        { status: 503, headers: { "cache-control": "no-store" } },
      );
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Partial<AuthResponse>;
  if (!isCompleteAuthResponse(payload)) {
    return NextResponse.json({ error: "Native session payload is incomplete" }, { status: 400 });
  }

  const response = NextResponse.json({ session: sessionResponse(payload) });
  setNativeSessionCookies(response.cookies, payload);
  return response;
}

export async function DELETE(request: Request) {
  // Signing out ends the session at the Hub too, so the token this app held stops working.
  const refreshToken = parseCookieHeader(request.headers.get("cookie")).get(NATIVE_REFRESH_COOKIE);
  if (refreshToken) await revokeNativeSession(refreshToken);
  const response = NextResponse.json({ ok: true });
  clearNativeSessionCookies(response.cookies);
  return response;
}

/**
 * What the app's page may read of its session: the hour-long access token and
 * who it is. The 30-day refresh token stays in its HTTP-only cookie; the page
 * reaches account calls through the native-auth route instead.
 */
function sessionResponse(payload: AuthResponse) {
  return {
    token: payload.token,
    authProvider: payload.authProvider,
    user: payload.user,
    hubUrl: payload.hubUrl,
    relayUrl: payload.relayUrl,
  };
}

async function loadUserFromAccessToken(token: string): Promise<Omit<AuthResponse, "token" | "refreshToken" | "authProvider"> | null> {
  let response: Response;
  try {
    ({ response } = await fetchXMatrixHub(withRoute(getXMatrixHubUrl(), HUB_ROUTES.me), {
      headers: {
        authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }));
  } catch {
    throw new TransientNativeSessionRefreshError("Native session verification is temporarily unavailable");
  }

  if (!response.ok) {
    if (isTransientHubStatus(response.status)) {
      throw new TransientNativeSessionRefreshError("Native session verification is temporarily unavailable");
    }
    return null;
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        user?: AuthResponse["user"];
        hubUrl?: string;
        relayUrl?: string;
      }
    | null;

  if (!payload?.user || !payload.hubUrl || !payload.relayUrl) {
    return null;
  }

  return {
    user: payload.user,
    hubUrl: payload.hubUrl,
    relayUrl: payload.relayUrl,
  };
}

function parseCookieHeader(header: string | null) {
  const cookies = new Map<string, string>();
  for (const part of (header || "").split(";")) {
    const [rawName, ...rawValue] = part.split("=");
    const name = rawName?.trim();
    if (!name) continue;
    cookies.set(name, decodeURIComponent(rawValue.join("=").trim()));
  }
  return cookies;
}

function normalizeAuthProvider(value: string | undefined): AuthResponse["authProvider"] {
  if (value === "better-auth" || value === "supabase" || value === "mock") {
    return value;
  }
  return undefined;
}
