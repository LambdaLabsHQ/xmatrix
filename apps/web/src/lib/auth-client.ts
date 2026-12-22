"use client";

import * as rlm from "#mbt/relay_and_lib_models";
import { createAuthClient } from "better-auth/client";
import { emailOTPClient, twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { authBaseUrl } from "@/lib/auth-base-url";
import type { AuthUser } from "@/lib/auth-context";
import { classifyAuthClientFailure } from "@/lib/auth-error-policy";
import { isTransientAuthStatus, SESSION_READ_TIMEOUT_MS } from "@/lib/auth-session-policy";
import { xmatrixRawResponse } from "@/lib/query/api-client";
import { isSiteOnlyOrigin } from "@/lib/site-url";
import { sharesAuthSite } from "@/lib/shares-auth-site";
import { UserFacingProblem } from "@/lib/user-facing-error";
import type { SessionReadGap } from "@/lib/session-not-ready";

export { authBaseUrl, SESSION_READ_TIMEOUT_MS };

const AUTH_UNAVAILABLE = "The sign-in service can't be reached right now. Check your connection and try again.";
const BROWSER_SESSION_PREFETCH_SLOT = "__xmatrixBrowserSessionRead";
const OAUTH_SIGNATURE_PARAMS = ["sig", "exp", "ba_iat", "ba_pl"];

export interface WebAuthSession {
  access_token: string; refresh_token?: string; expires_at?: number; token_type: "bearer";
  user: { id: string; email?: string; user_metadata?: Record<string, unknown>; created_at?: string };
}
export type SignInStep = "signed_in" | "two_factor";
export type SocialSignInProvider = "google" | "github";
export interface AccountPasskey { id: string; name?: string | null; createdAt?: string | Date | null; aaguid?: string | null }
export interface OAuthClientSummary { name: string }
export interface ConnectedOAuthApp { consentId: string; clientId: string; name: string; scopes: string[] }

export class TransientAuthSessionError extends UserFacingProblem {
  readonly transient = true;
  constructor() { super(AUTH_UNAVAILABLE, true); this.name = "TransientAuthSessionError"; }
}
class AuthClientError extends UserFacingProblem {
  readonly code?: string;
  readonly status?: number;
  constructor(message: string, code?: string, status?: number) { super(message); this.name = "AuthClientError"; this.code = code; this.status = status; }
}
class MissingAuthJwtError extends Error {
  constructor() { super("The sign-in service returned a session without its set-auth-jwt token"); this.name = "MissingAuthJwtError"; }
}

let accountCallsThroughApp = false;
export function routeAccountCallsThroughApp(on: boolean): void { accountCallsThroughApp = on; }

function accountUrl(hubUrl: string): string {
  const authOrigin = authBaseUrl();
  const hasWindow = typeof window !== "undefined";
  const winOrigin = hasWindow ? window.location.origin : "";
  return rlm.arResolveAccountUrl(
    hubUrl, authOrigin, accountCallsThroughApp, hasWindow, winOrigin,
    hasWindow ? sharesAuthSite(winOrigin, authOrigin) : false,
    WEB_PROXY_ROUTES.native_auth, WEB_PROXY_ROUTES.browser_auth,
  );
}

function takePrestartedBrowserSessionRead(resolvedUrl: string, method: string): Promise<Response> | undefined {
  if (method !== "GET" || accountCallsThroughApp || typeof window === "undefined") return undefined;
  const slot = Reflect.get(window, BROWSER_SESSION_PREFETCH_SLOT) as { url?: string; promise?: Promise<Response> } | undefined;
  if (!slot || slot.url !== resolvedUrl || !slot.promise) return undefined;
  Reflect.deleteProperty(window, BROWSER_SESSION_PREFETCH_SLOT);
  return slot.promise;
}

const authClient = createAuthClient({
  baseURL: authBaseUrl(),
  plugins: [emailOTPClient(), twoFactorClient(), passkeyClient()],
  fetchOptions: {
    customFetchImpl: async (input, init) => {
      const href = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const prestarted = takePrestartedBrowserSessionRead(accountUrl(href), method);
      if (prestarted) {
        try {
          const response = await prestarted;
          if (!response.bodyUsed && (response.ok || !isTransientAuthStatus(response.status))) return response;
        } catch { /* Fall through to normal xmatrixRawResponse retry/error transport. */ }
      }
      return xmatrixRawResponse(accountUrl(href), init);
    },
  },
});

const signInStep = (data: unknown): SignInStep =>
  rlm.arSignInStep((data as { twoFactorRedirect?: unknown } | null)?.twoFactorRedirect === true) as SignInStep;

export async function loadBetterAuthSession(): Promise<{ session: WebAuthSession | null; user: AuthUser | null; gap?: SessionReadGap }> {
  if (typeof window !== "undefined" && isSiteOnlyOrigin(window.location.origin)) return { session: null, user: null };
  let sessionJwt: string | null = null;
  const sessionResponse = await authClient.getSession({
    fetchOptions: {
      signal: AbortSignal.timeout(SESSION_READ_TIMEOUT_MS),
      onSuccess: (ctx) => { sessionJwt = ctx.response.headers.get("set-auth-jwt")?.trim() || null; },
    },
  }).catch((error) => { console.warn("[auth] sign-in service unreachable", error); throw new TransientAuthSessionError(); });
  if (sessionResponse.error) {
    if (isTransientAuthStatus(sessionResponse.error.status)) throw new TransientAuthSessionError();
    throw new AuthClientError(sessionResponse.error.message || "Failed to load Better Auth session", sessionResponse.error.code, sessionResponse.error.status);
  }
  return parseBetterAuthSessionPayload(sessionResponse.data, sessionJwt);
}

function parseBetterAuthSessionPayload(rawPayload: unknown, sessionJwt: string | null): { session: WebAuthSession | null; user: AuthUser | null; gap?: SessionReadGap } {
  const data = rawPayload as { user?: { id?: string; email?: string; name?: string | null; image?: string | null; createdAt?: string | Date }; session?: { token?: string; expiresAt?: string | Date } } | null | undefined;
  const check = rlm.arClassifySessionCheck(Boolean(data?.user?.id), Boolean(data?.user?.email), Boolean(sessionJwt), accountCallsThroughApp);
  if (check === "empty_user") return { session: null, user: null, gap: "empty_user" };
  if (check === "missing_jwt_app") return { session: null, user: null, gap: "missing_jwt" };
  if (check === "missing_jwt_throw") throw new MissingAuthJwtError();
  const user: AuthUser = { id: data!.user!.id!, email: data!.user!.email!, name: data!.user!.name || undefined, avatarUrl: data!.user!.image || undefined };
  const expMs = data?.session?.expiresAt ? (data.session.expiresAt instanceof Date ? data.session.expiresAt.getTime() : new Date(data.session.expiresAt).getTime()) : NaN;
  const expSec = rlm.arExpiresAtSeconds(expMs);
  return {
    user,
    session: {
      access_token: sessionJwt!, refresh_token: data?.session?.token, expires_at: expSec >= 0 ? expSec : undefined, token_type: "bearer",
      user: {
        id: user.id, email: user.email,
        ...(data!.user!.createdAt ? { created_at: new Date(data!.user!.createdAt).toISOString() } : {}),
        user_metadata: { name: user.name, avatarUrl: user.avatarUrl, avatar_url: user.avatarUrl, picture: user.avatarUrl },
      },
    },
  };
}

export function takeResolvedPrestartedBrowserSession(): { session: WebAuthSession; user: AuthUser } | null {
  if (accountCallsThroughApp || typeof window === "undefined" || isSiteOnlyOrigin(window.location.origin)) return null;
  const slot = Reflect.get(window, BROWSER_SESSION_PREFETCH_SLOT) as { url?: string; resolved?: { token?: string; payload?: unknown } } | undefined;
  if (!slot?.resolved?.token || slot.url !== accountUrl(`${authBaseUrl()}/api/auth/get-session`)) return null;
  try {
    const parsed = parseBetterAuthSessionPayload(slot.resolved.payload, slot.resolved.token);
    if (!parsed.session || !parsed.user) return null;
    Reflect.deleteProperty(window, BROWSER_SESSION_PREFETCH_SLOT);
    return { session: parsed.session, user: parsed.user };
  } catch { return null; }
}

type AuthErr = { code?: string; message?: string; status?: number };
function assertNoAuthError(error: AuthErr | null | undefined, fallback: string): void { if (error) throw new AuthClientError(error.message || fallback, error.code, error.status); }
function throwAuthClientError(error: AuthErr, fallback: string, status = error.status): never {
  if (classifyAuthClientFailure({ status, emailConfiguration: error.code === "email_delivery_configuration_error" }) === "transient") throw new TransientAuthSessionError();
  throw new AuthClientError(error.message || fallback, error.code, status);
}
function assertAuthResult(error: AuthErr | null | undefined, fallback: string): void { if (error) throwAuthClientError(error, fallback, error.status); }
function throwPasskeyError(error: AuthErr, fallback: string): never {
  if (rlm.arIsPasskeyCancelCode(error.code ?? "")) throw new DOMException("The passkey prompt was dismissed.", "AbortError");
  throwAuthClientError(error, fallback);
}

export async function sendBetterAuthOtp(email: string): Promise<void> {
  const response = await xmatrixRawResponse(WEB_PROXY_ROUTES.login, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }), cache: "no-store",
  }).catch((error) => { console.warn("[auth] sign-in service unreachable", error); throw new TransientAuthSessionError(); });
  if (response.ok) return;
  const payload = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
  throwAuthClientError({ message: payload.error, code: payload.code, status: response.status }, "Failed to send login code", response.status);
}

async function verifyBetterAuthOtp(email: string, otp: string): Promise<SignInStep> {
  const response = await authClient.signIn.emailOtp({ email, otp }).catch((e) => { console.warn("[auth] sign-in service unreachable", e); throw new TransientAuthSessionError(); });
  if (response.error) throwAuthClientError(response.error, "Invalid verification code", response.error.status);
  return signInStep(response.data);
}

async function hasBetterAuthSessionFor(email: string): Promise<boolean> {
  const cur = await loadBetterAuthSession().catch(() => null);
  return typeof cur?.session?.user.email === "string" && rlm.arEmailsMatch(cur.session.user.email, email);
}

export async function verifyBetterAuthOtpWithRetry(email: string, otp: string, retryDelaysMs: readonly number[] = [0, 700, 1500]): Promise<SignInStep> {
  let unanswered: unknown;
  for (const waitMs of retryDelaysMs) {
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    try { return await verifyBetterAuthOtp(email, otp); }
    catch (error) {
      if (!isTransientAuthSessionError(error)) { if (unanswered && await hasBetterAuthSessionFor(email)) return "signed_in"; throw error; }
      unanswered = error;
    }
  }
  if (await hasBetterAuthSessionFor(email)) return "signed_in";
  throw unanswered;
}

export async function signInWithBetterAuthSocial(provider: SocialSignInProvider, callbackURL: string, errorCallbackURL: string, newUserCallbackURL: string): Promise<void> {
  assertNoAuthError((await authClient.signIn.social({ provider, callbackURL, newUserCallbackURL, errorCallbackURL })).error, "Sign-in failed");
}

export async function signInWithAppleIdToken(input: { identityToken: string; nonce: string; givenName?: string; familyName?: string }): Promise<SignInStep> {
  const name = input.givenName || input.familyName ? { name: { firstName: input.givenName ?? "", lastName: input.familyName ?? "" } } : {};
  const response = await authClient.signIn.social({
    provider: "apple", idToken: { token: input.identityToken, nonce: input.nonce, ...(Object.keys(name).length ? { user: name } : {}) },
  }).catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "Couldn't sign in with Apple");
  return signInStep(response.data);
}

export async function signInWithBetterAuthPasskey(autoFill = false): Promise<void> {
  const response = await authClient.signIn.passkey({ autoFill }).catch(() => { throw new TransientAuthSessionError(); });
  if (response?.error) throwPasskeyError(response.error, "Couldn't sign in with that passkey");
}
export async function listAccountPasskeys(): Promise<AccountPasskey[]> {
  const response = await authClient.passkey.listUserPasskeys();
  assertAuthResult(response.error, "Couldn't read your passkeys");
  return (response.data ?? []) as AccountPasskey[];
}
export async function addAccountPasskey(name: string): Promise<void> {
  const response = await authClient.passkey.addPasskey({ name });
  if (response?.error) throwPasskeyError(response.error, "Couldn't add a passkey");
}
export async function deleteAccountPasskey(id: string): Promise<void> { assertAuthResult((await authClient.passkey.deletePasskey({ id })).error, "Couldn't remove that passkey"); }

export async function verifyBetterAuthPassword(email: string, password: string): Promise<SignInStep> {
  const response = await authClient.signIn.email({ email, password }).catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "Couldn't sign in");
  return signInStep(response.data);
}
export async function verifyBetterAuthSecondFactor(code: string, { backup, trustDevice }: { backup: boolean; trustDevice: boolean }): Promise<void> {
  const response = await (backup ? authClient.twoFactor.verifyBackupCode({ code, trustDevice }) : authClient.twoFactor.verifyTotp({ code, trustDevice }))
    .catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "That code didn't work");
}
export async function twoFactorEnabled(): Promise<boolean> {
  const response = await authClient.getSession();
  assertNoAuthError(response.error, "Could not read your account");
  return (response.data?.user as { twoFactorEnabled?: boolean | null } | undefined)?.twoFactorEnabled === true;
}
export async function startTwoFactorSetup(password?: string): Promise<{ totpURI: string; backupCodes: string[] }> {
  const response = await authClient.twoFactor.enable(password ? { password } : {});
  if (response.error || !response.data) throwAuthClientError(response.error ?? {}, "Couldn't start two-step verification");
  return response.data;
}
export async function confirmTwoFactorSetup(code: string): Promise<void> { assertAuthResult((await authClient.twoFactor.verifyTotp({ code })).error, "That code didn't match"); }
export async function turnOffTwoFactor(password?: string): Promise<void> { assertAuthResult((await authClient.twoFactor.disable(password ? { password } : {})).error, "Couldn't turn off two-step verification"); }
export async function replaceBackupCodes(password?: string): Promise<string[]> {
  const response = await authClient.twoFactor.generateBackupCodes(password ? { password } : {});
  if (response.error || !response.data) throwAuthClientError(response.error ?? {}, "Couldn't make new backup codes");
  return response.data.backupCodes;
}
export async function requestAccountPassword(email: string): Promise<void> {
  assertAuthResult((await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reset-password` }).catch(() => { throw new TransientAuthSessionError(); })).error, "Couldn't send password email");
}
export async function resetAccountPassword(token: string, newPassword: string): Promise<void> {
  assertAuthResult((await authClient.resetPassword({ token, newPassword }).catch(() => { throw new TransientAuthSessionError(); })).error, "Couldn't set password");
}
export async function linkedGitHubAccount(): Promise<{ accountId: string } | null> {
  const response = await authClient.listAccounts();
  assertNoAuthError(response.error, "Could not read linked accounts");
  const account = (response.data ?? []).find((item) => item.providerId === "github");
  return account ? { accountId: account.accountId } : null;
}
export async function linkGitHubAccount(callbackURL: string): Promise<void> {
  assertNoAuthError((await authClient.linkSocial({ provider: "github", callbackURL, errorCallbackURL: callbackURL })).error, "Could not link GitHub");
}
export async function unlinkGitHubAccount(accountId: string): Promise<void> {
  assertNoAuthError((await authClient.unlinkAccount({ providerId: "github", accountId })).error, "Could not unlink GitHub");
}
export async function signOutBetterAuth(): Promise<void> { assertNoAuthError((await authClient.signOut()).error, "Failed to sign out"); }

export function oauthAuthorizeUrl(signedQuery: URLSearchParams): string {
  const query = new URLSearchParams(signedQuery);
  for (const name of OAUTH_SIGNATURE_PARAMS) query.delete(name);
  const filteredPrompt = rlm.arFilterOAuthPrompt(query.get("prompt") ?? "");
  if (filteredPrompt) query.set("prompt", filteredPrompt);
  else query.delete("prompt");
  return `${authBaseUrl()}/api/auth/oauth2/authorize?${query}`;
}

async function oauthRequest(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const response = await xmatrixRawResponse(accountUrl(`${authBaseUrl()}/api/auth${path}`), {
    ...init, credentials: "include", cache: "no-store",
    headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}) },
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new AuthClientError(
      typeof payload.error_description === "string" ? payload.error_description : "This app's request could not be read.",
      typeof payload.error === "string" ? payload.error : undefined, response.status,
    );
  }
  return payload;
}

export async function readOAuthClient(clientId: string): Promise<OAuthClientSummary> {
  const client = await oauthRequest(`/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`);
  return { name: typeof client.client_name === "string" && client.client_name ? client.client_name : clientId };
}
export async function answerOAuthConsent(accept: boolean, signedQuery: URLSearchParams): Promise<string> {
  const answer = await oauthRequest("/oauth2/consent", { method: "POST", body: JSON.stringify({ accept, oauth_query: signedQuery.toString() }) });
  const url = typeof answer.url === "string" ? answer.url : typeof answer.redirect_uri === "string" ? answer.redirect_uri : "";
  if (!url) throw new AuthClientError("The app's return address is missing.");
  return url;
}
export function mcpServerUrl(): string { return `${authBaseUrl()}/mcp`; }

export async function listConnectedOAuthApps(): Promise<ConnectedOAuthApp[]> {
  const consents = (await oauthRequest("/oauth2/get-consents")) as unknown;
  const rows = Array.isArray(consents) ? (consents as Array<Record<string, unknown>>) : [];
  return Promise.all(rows.map(async (row) => {
    const clientId = String(row.clientId ?? "");
    const scopes = Array.isArray(row.scopes) ? row.scopes.map(String) : typeof row.scopes === "string" ? rlm.arSplitOAuthScopes(row.scopes) : [];
    const client = await readOAuthClient(clientId).catch(() => ({ name: clientId }));
    return { consentId: String(row.id ?? ""), clientId, name: client.name, scopes };
  }));
}
export async function removeConnectedOAuthApp(consentId: string): Promise<void> {
  await oauthRequest("/oauth2/delete-consent", { method: "POST", body: JSON.stringify({ id: consentId }) });
}
export function isTransientAuthSessionError(error: unknown): boolean { return error instanceof TransientAuthSessionError; }
