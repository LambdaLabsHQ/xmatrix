"use client";

import { HUB_ROUTES, sha256Hex, WEB_PROXY_ROUTES, type AuthResponse } from "@xmatrix/protocol";
import type { DesktopBridge } from "@/lib/desktop/bridge";
import { authBaseUrl, type SocialSignInProvider } from "@/lib/auth-client";
import { errorFromResponse, shouldRetryXMatrixQuery, xmatrixRawResponse, xmatrixRetryDelayMs } from "@/lib/query/api-client";
import { isAbort, UserFacingProblem } from "@/lib/user-facing-error";

// The Hub returns the same session for the same code and verifier after a lost
// response. Retry only the exchange, never the browser authorization.
async function redeemAppSignIn(code: string, codeVerifier: string): Promise<Response> {
  const body = JSON.stringify({ code, codeVerifier });
  for (let failureCount = 0; ; failureCount++) {
    try {
      return await xmatrixRawResponse(WEB_PROXY_ROUTES.app_sign_in_token, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
    } catch (error) {
      if (!shouldRetryXMatrixQuery(failureCount, error)) throw error;
      await new Promise(resolve => setTimeout(resolve, xmatrixRetryDelayMs(failureCount, error)));
    }
  }
}

/**
 * A desktop or phone app signing in at Google or GitHub without leaving
 * itself: the provider's page opens in the system's sign-in sheet (iOS), a
 * browser tab over the app (Android) or the browser (desktop), and the app
 * redeems the one-time code it gets back with the PKCE verifier only it holds
 * (Hub: app-sign-in.ts). No device code is shown, compared or approved.
 */
export async function signInAppWithProvider(
  bridge: DesktopBridge,
  provider: SocialSignInProvider,
  options: { ephemeral?: boolean } = {},
): Promise<{ session: AuthResponse; newAccount: boolean }> {
  if (!bridge.authorizeInBrowser) throw new Error("This app signs in through the browser.");
  const verifier = randomBase64Url(32);
  const state = randomBase64Url(16);
  const start = new URL(HUB_ROUTES.app_sign_in_start, authBaseUrl());
  start.searchParams.set("provider", provider);
  start.searchParams.set("code_challenge", await sha256Base64Url(verifier));
  start.searchParams.set("code_challenge_method", "S256");
  start.searchParams.set("state", state);

  const callback = new URL(await bridge.authorizeInBrowser({
    url: start.toString(), redirectParam: "redirect_uri", ephemeral: options.ephemeral,
  }).catch((error: unknown) => {
    // A shell's bridge may carry only the message across; its cancellation still reads as one.
    if (error instanceof Error && error.name !== "AbortError" && /\bAbortError\b/u.test(error.message)) {
      throw new DOMException("The sign-in was cancelled.", "AbortError");
    }
    throw error;
  }));
  if (callback.searchParams.get("state") !== state) {
    throw new UserFacingProblem("That sign-in answer wasn't for this app. Start the sign-in again.");
  }
  const code = callback.searchParams.get("code");
  if (!code) throw new AppSignInRefused(callback.searchParams.get("error") || "no_session");

  const response = await redeemAppSignIn(code, verifier);
  if (!response.ok) throw await errorFromResponse(response);
  return { session: (await response.json()) as AuthResponse, newAccount: callback.searchParams.has("new_account") };
}

/** Set while this app window holds a person's sign-out; its session storage ends with the window. */
const SIGNED_OUT_KEY = "xmatrix.app-signed-out";

function signOutStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/** The person signed out in this window: the browser's web session is no longer theirs to resume. */
export function rememberAppSignOut(): void {
  try {
    signOutStorage()?.setItem(SIGNED_OUT_KEY, "1");
  } catch {
    // Ignore storage unavailability in restricted contexts.
  }
}

/** True after an explicit sign-out in this shell session (forces ephemeral/fresh browser sign-in). */
export function hasSignedOutInApp(): boolean {
  try {
    return signOutStorage()?.getItem(SIGNED_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Clears the local sign-out marker once a fresh sign-in has succeeded. */
export function clearAppSignOut(): void {
  try {
    signOutStorage()?.removeItem(SIGNED_OUT_KEY);
  } catch {
    // Ignore storage unavailability.
  }
}

/**
 * Opens the app's sign-in once, and completes it when this browser is already
 * signed in on the web. No provider page. Returns null when it is not, so the
 * app can offer Google or GitHub instead of asking for the same account again.
 * After a sign-out in this window it opens nothing: the person signed out to
 * leave that account, and choosing a provider picks the next one.
 */
export async function signInAppWithExistingSession(
  bridge: DesktopBridge,
): Promise<{ session: AuthResponse; newAccount: boolean } | null> {
  if (!bridge.authorizeInBrowser || hasSignedOutInApp()) return null;
  const verifier = randomBase64Url(32);
  const state = randomBase64Url(16);
  const start = new URL(HUB_ROUTES.app_sign_in_start, authBaseUrl());
  start.searchParams.set("session_only", "1");
  start.searchParams.set("code_challenge", await sha256Base64Url(verifier));
  start.searchParams.set("code_challenge_method", "S256");
  start.searchParams.set("state", state);
  const callback = new URL(await bridge.authorizeInBrowser({
    url: start.toString(), redirectParam: "redirect_uri",
  }));
  if (callback.searchParams.get("state") !== state) return null;
  const code = callback.searchParams.get("code");
  if (callback.searchParams.get("error") === "sign_in_required" || !code) return null;
  const response = await redeemAppSignIn(code, verifier);
  if (!response.ok) return null;
  return {
    session: (await response.json()) as AuthResponse,
    newAccount: callback.searchParams.has("new_account"),
  };
}

/** The provider, or the person, turned the sign-in down; `code` is the provider's or the Hub's reason. */
export class AppSignInRefused extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "AppSignInRefused";
  }
}

/**
 * A nonce for Sign in with Apple: Apple signs its SHA-256 into the identity
 * token, and the Hub checks the token against the nonce itself.
 */
async function appleSignInNonce(): Promise<{ nonce: string; hashed: string }> {
  const nonce = randomBase64Url(32);
  return { nonce, hashed: await sha256Hex(nonce) };
}

/** Apple's native authorization, before any token is exchanged with the Hub. */
export async function authorizeAppWithApple(bridge: DesktopBridge) {
  if (!bridge.signInWithApple) throw new Error("Native Apple sign-in is unavailable.");
  const { nonce, hashed } = await appleSignInNonce();
  try {
    return { ...await bridge.signInWithApple({ nonce: hashed }), nonce };
  } catch (error) {
    if (isAbort(error)) throw error;
    // WKWebView's injected script creates its Error at /login:1. Capture a
    // source-mapped boundary here; this message goes to diagnostics, not UI.
    throw new Error(`Apple sign-in native authorization failed: ${error instanceof Error ? error.message : "unknown native failure"}`);
  }
}

function randomBase64Url(bytes: number): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function sha256Base64Url(value: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}
