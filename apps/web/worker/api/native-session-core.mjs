import { DEFAULT_HUB_URL, HUB_ROUTES, normalizeHubUrl, withRoute } from "@xmatrix/protocol";
import {
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
  decodeBase64UrlJson,
  decodeJwtClaims,
  decodeNativeSessionProfileForSubject,
  fetchEdgeHub,
} from "../../edge-hub-proxy.mjs";
import { getWorkerEnv } from "../request-context.mjs";

export {
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
  decodeBase64UrlJson,
};

export const FIRST_PARTY_COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
});

export const NATIVE_SESSION_COOKIE_OPTIONS = Object.freeze({
  ...FIRST_PARTY_COOKIE_OPTIONS,
  maxAge: 60 * 60 * 24 * 30,
});

export const AUTH_SESSION_REFRESH_MARGIN_SECONDS = 5 * 60;

export function resolveWorkerHubOrigin(env = getWorkerEnv()) {
  const candidates = [
    env?.XMATRIX_HUB_ORIGIN,
    env?.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL,
    env?.NEXT_PUBLIC_XMATRIX_HUB_URL,
    typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL : undefined,
    typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_XMATRIX_HUB_URL : undefined,
    DEFAULT_HUB_URL,
  ];
  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim()) {
      return normalizeHubUrl(raw.trim());
    }
  }
  return normalizeHubUrl(DEFAULT_HUB_URL);
}

export function encodeBase64UrlJson(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");
}

export function decodeUnverifiedJwtClaims(token) {
  return decodeJwtClaims(token);
}

export function accessTokenNeedsRefresh(
  token,
  nowSeconds = Math.floor(Date.now() / 1000),
  refreshMarginSeconds = AUTH_SESSION_REFRESH_MARGIN_SECONDS,
) {
  const exp = decodeUnverifiedJwtClaims(token)?.exp;
  if (typeof exp !== "number" || !Number.isFinite(exp)) return false;
  return exp - nowSeconds < refreshMarginSeconds;
}

export function encodeNativeSessionProfile(profile) {
  const { user, hubUrl, relayUrl } = profile;
  return encodeBase64UrlJson({
    user: {
      id: user.id,
      email: user.email,
      ...(user.name !== undefined ? { name: user.name } : {}),
      ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl } : {}),
    },
    hubUrl,
    relayUrl,
  });
}

export function decodeNativeSessionProfileForToken(rawProfile, accessToken) {
  if (!rawProfile) return null;
  const claims = decodeUnverifiedJwtClaims(accessToken);
  const sub = typeof claims?.sub === "string" ? claims.sub.trim() : "";
  return decodeNativeSessionProfileForSubject(rawProfile, sub);
}

export function setNativeSessionCookies(cookies, payload) {
  cookies.set(NATIVE_ACCESS_COOKIE, payload.token, NATIVE_SESSION_COOKIE_OPTIONS);
  cookies.set(NATIVE_REFRESH_COOKIE, payload.refreshToken || "", NATIVE_SESSION_COOKIE_OPTIONS);
  cookies.set(NATIVE_PROVIDER_COOKIE, payload.authProvider || "", NATIVE_SESSION_COOKIE_OPTIONS);
  cookies.set(
    NATIVE_PROFILE_COOKIE,
    encodeNativeSessionProfile({
      user: payload.user,
      hubUrl: payload.hubUrl,
      relayUrl: payload.relayUrl,
    }),
    NATIVE_SESSION_COOKIE_OPTIONS,
  );
}

export function replaceNativeSessionToken(cookies, signedToken) {
  const token = decodeURIComponent(signedToken).split(".", 1)[0];
  if (!token) return;
  cookies.set(NATIVE_REFRESH_COOKIE, token, NATIVE_SESSION_COOKIE_OPTIONS);
  cookies.set(NATIVE_ACCESS_COOKIE, "", { ...FIRST_PARTY_COOKIE_OPTIONS, maxAge: 0 });
  cookies.set(NATIVE_PROFILE_COOKIE, "", { ...FIRST_PARTY_COOKIE_OPTIONS, maxAge: 0 });
}

export function clearNativeSessionCookies(cookies) {
  for (const name of [
    NATIVE_ACCESS_COOKIE,
    NATIVE_REFRESH_COOKIE,
    NATIVE_PROVIDER_COOKIE,
    NATIVE_PROFILE_COOKIE,
  ]) {
    cookies.set(name, "", { ...FIRST_PARTY_COOKIE_OPTIONS, maxAge: 0 });
  }
}

export class TransientNativeSessionRefreshError extends Error {
  constructor(message) {
    super(message);
    this.transient = true;
  }
}

export function isTransientHubStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

function isAllowedHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isAllowedRelayUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return (
      parsed.protocol === "wss:" ||
      parsed.protocol === "ws:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "http:"
    );
  } catch {
    return false;
  }
}

export function isCompleteAuthResponse(payload) {
  return Boolean(
    payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      typeof payload.token === "string" &&
      payload.token.trim() &&
      typeof payload.refreshToken === "string" &&
      payload.refreshToken.trim() &&
      payload.user &&
      typeof payload.user === "object" &&
      !Array.isArray(payload.user) &&
      typeof payload.user.id === "string" &&
      payload.user.id.trim() &&
      isAllowedHttpUrl(payload.hubUrl) &&
      isAllowedRelayUrl(payload.relayUrl),
  );
}

export function normalizeAuthProvider(value) {
  return value === "better-auth" || value === "supabase" || value === "mock" ? value : undefined;
}

async function postRefreshToken(route, refreshToken, env, signal, fetchImpl) {
  const { response } = await fetchEdgeHub(
    env,
    withRoute(resolveWorkerHubOrigin(env), route),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      ...(signal ? { signal } : {}),
    },
    fetchImpl ? { fetch: fetchImpl } : {},
  );
  return response;
}

export async function refreshNativeSession(refreshToken, options = {}) {
  const env = options.env ?? getWorkerEnv();
  const response = await postRefreshToken(
    HUB_ROUTES.refresh,
    refreshToken,
    env,
    options.signal,
    options.fetch,
  ).catch((error) => {
    console.warn("[auth] native session refresh unreachable", error);
    throw new TransientNativeSessionRefreshError("Native session refresh is temporarily unavailable");
  });

  if (!response.ok) {
    if (isTransientHubStatus(response.status)) {
      throw new TransientNativeSessionRefreshError("Native session refresh is temporarily unavailable");
    }
    return null;
  }

  const payload = await response.json().catch(() => null);
  return isCompleteAuthResponse(payload) ? payload : null;
}

export async function revokeNativeSession(refreshToken, options = {}) {
  const env = options.env ?? getWorkerEnv();
  await postRefreshToken(HUB_ROUTES.sign_out, refreshToken, env, options.signal, options.fetch)
    .catch((error) => console.warn("[auth] native session revoke unreachable", error));
}
