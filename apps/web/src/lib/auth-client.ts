"use client";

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

const AUTH_UNAVAILABLE = "The sign-in service can't be reached right now. Check your connection and try again.";

export interface WebAuthSession {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  token_type: "bearer";
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
    /** When the account was made (ISO), so its first pages can tell it is new. */
    created_at?: string;
  };
}

/** Sign-in could not be checked; the session stands until it can be. */
export class TransientAuthSessionError extends UserFacingProblem {
  readonly transient = true;

  constructor() {
    super(AUTH_UNAVAILABLE, true);
    this.name = "TransientAuthSessionError";
  }
}

/** A sign-in refusal; Better Auth and the Hub's sign-in routes word these for people. */
class AuthClientError extends UserFacingProblem {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = "AuthClientError";
    this.code = code;
    this.status = status;
  }
}

/**
 * A desktop or phone app signed in with a session of its own, kept in an
 * HTTP-only cookie the page cannot read. Its account calls go through the
 * web's native-auth route, which adds that session on the way to the Hub.
 */
let accountCallsThroughApp = false;

export function routeAccountCallsThroughApp(on: boolean): void {
  accountCallsThroughApp = on;
}

/** Where an account call goes: through the app's route, same-origin browser auth proxy, or straight to the Hub. */
function accountUrl(hubUrl: string): string {
  const authOrigin = authBaseUrl();
  const prefix = `${authOrigin}/api/auth/`;
  if (!hubUrl.startsWith(prefix)) return hubUrl;
  const suffix = hubUrl.slice(prefix.length);
  if (accountCallsThroughApp) return `${WEB_PROXY_ROUTES.native_auth}/${suffix}`;
  if (typeof window !== "undefined" && sharesAuthSite(window.location.origin, authOrigin)) {
    return `${window.location.origin}${WEB_PROXY_ROUTES.browser_auth}/${suffix}`;
  }
  return hubUrl;
}

const BROWSER_SESSION_PREFETCH_SLOT = "__xmatrixBrowserSessionRead";

function takePrestartedBrowserSessionRead(
  resolvedUrl: string,
  method: string,
): Promise<Response> | undefined {
  if (method !== "GET" || accountCallsThroughApp || typeof window === "undefined") return undefined;
  const slot = Reflect.get(window, BROWSER_SESSION_PREFETCH_SLOT) as
    | { url?: string; promise?: Promise<Response> }
    | undefined;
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
          if (!response.bodyUsed && (response.ok || !isTransientAuthStatus(response.status))) {
            return response;
          }
        } catch {
          // Fall through to normal xmatrixRawResponse retry/error transport.
        }
      }
      return xmatrixRawResponse(accountUrl(href), init);
    },
  },
});

/**
 * Where a first factor left the sign-in: done, or waiting for the code from
 * the authenticator app because this account turned two-step verification on.
 */
export type SignInStep = "signed_in" | "two_factor";

function signInStep(data: unknown): SignInStep {
  return (data as { twoFactorRedirect?: unknown } | null)?.twoFactorRedirect === true ? "two_factor" : "signed_in";
}

export { authBaseUrl };

export { SESSION_READ_TIMEOUT_MS };

/** A signed-in session arrived without `set-auth-jwt`. The name is what a later report keeps. */
class MissingAuthJwtError extends Error {
  constructor() {
    super("The sign-in service returned a session without its set-auth-jwt token");
    this.name = "MissingAuthJwtError";
  }
}

export async function loadBetterAuthSession(): Promise<{
  session: WebAuthSession | null;
  user: AuthUser | null;
  gap?: SessionReadGap;
}> {
  // At the site's own origin no one is signed in, and the Hub does not answer a page there: the read would fail
  // on every page of the site, and be tried again for as long as one stays open.
  if (typeof window !== "undefined" && isSiteOnlyOrigin(window.location.origin)) return { session: null, user: null };
  // The Hub's jwt plugin answers a signed-in get-session with its bearer in
  // `set-auth-jwt` (exposed to this origin), so the session and the token
  // arrive in one round trip instead of a second /token request.
  let sessionJwt: string | null = null;
  const sessionResponse = await authClient.getSession({
    fetchOptions: {
      // An unanswered sign-in check is a transient failure the caller retries,
      // not a startup that waits forever.
      signal: AbortSignal.timeout(SESSION_READ_TIMEOUT_MS),
      onSuccess: (context) => {
        sessionJwt = context.response.headers.get("set-auth-jwt")?.trim() || null;
      },
    },
  }).catch((error) => {
    console.warn("[auth] sign-in service unreachable", error);
    throw new TransientAuthSessionError();
  });
  if (sessionResponse.error) {
    if (isTransientAuthStatus(sessionResponse.error.status)) {
      throw new TransientAuthSessionError();
    }
    throw new AuthClientError(
      sessionResponse.error.message || "Failed to load Better Auth session",
      sessionResponse.error.code,
      sessionResponse.error.status,
    );
  }
  return parseBetterAuthSessionPayload(sessionResponse.data, sessionJwt);
}

function parseBetterAuthSessionPayload(
  rawPayload: unknown,
  sessionJwt: string | null,
): {
  session: WebAuthSession | null;
  user: AuthUser | null;
  gap?: SessionReadGap;
} {
  const data = rawPayload as
    | {
        user?: {
          id?: string;
          email?: string;
          name?: string | null;
          image?: string | null;
          createdAt?: string | Date;
        };
        session?: {
          token?: string;
          expiresAt?: string | Date;
        };
      }
    | null
    | undefined;

  if (!data?.user?.id || !data.user.email) {
    return { session: null, user: null, gap: "empty_user" };
  }

  const token: string | null = sessionJwt;
  if (!token) {
    // The app's own account route hands a page no Hub credentials, so a
    // session seen through it is not a browser session.
    if (accountCallsThroughApp) return { session: null, user: null, gap: "missing_jwt" };
    throw new MissingAuthJwtError();
  }

  const user: AuthUser = {
    id: data.user.id,
    email: data.user.email,
    name: data.user.name || undefined,
    avatarUrl: data.user.image || undefined,
  };

  return {
    user,
    session: {
      access_token: token,
      refresh_token: data.session?.token,
      expires_at: expiresAtSeconds(data.session?.expiresAt),
      token_type: "bearer",
      user: {
        id: user.id,
        email: user.email,
        ...(data.user.createdAt ? { created_at: new Date(data.user.createdAt).toISOString() } : {}),
        user_metadata: {
          name: user.name,
          avatarUrl: user.avatarUrl,
          avatar_url: user.avatarUrl,
          picture: user.avatarUrl,
        },
      },
    },
  };
}

export function takeResolvedPrestartedBrowserSession(): {
  session: WebAuthSession;
  user: AuthUser;
} | null {
  if (accountCallsThroughApp || typeof window === "undefined") return null;
  if (isSiteOnlyOrigin(window.location.origin)) return null;
  const expectedUrl = accountUrl(`${authBaseUrl()}/api/auth/get-session`);
  const slot = Reflect.get(window, BROWSER_SESSION_PREFETCH_SLOT) as
    | { url?: string; resolved?: { token?: string; payload?: unknown } }
    | undefined;
  if (!slot?.resolved?.token || slot.url !== expectedUrl) return null;
  try {
    const parsed = parseBetterAuthSessionPayload(slot.resolved.payload, slot.resolved.token);
    if (!parsed.session || !parsed.user) return null;
    Reflect.deleteProperty(window, BROWSER_SESSION_PREFETCH_SLOT);
    return { session: parsed.session, user: parsed.user };
  } catch {
    return null;
  }
}

/** Raises `AuthClientError` when a Better Auth result carries an error. */
function assertNoAuthError(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  fallbackMessage: string,
): void {
  if (error) throw new AuthClientError(error.message || fallbackMessage, error.code, error.status);
}

/** Raises via `throwAuthClientError` when a Better Auth result carries an error. */
function assertAuthResult(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  fallbackMessage: string,
): void {
  if (error) throwAuthClientError(error, fallbackMessage, error.status);
}

/** Raise a Better Auth failure, separating infrastructure failures from rejections. */
function throwAuthClientError(
  error: { code?: string; message?: string; status?: number },
  fallbackMessage: string,
  status = error.status,
): never {
  const message = error.message || "";
  const failure = classifyAuthClientFailure({
    status,
    emailConfiguration: error.code === "email_delivery_configuration_error",
  });
  if (failure === "transient") {
    throw new TransientAuthSessionError();
  }
  throw new AuthClientError(message || fallbackMessage, error.code, status);
}

/**
 * Request a login code through the Hub rather than calling Better Auth from the
 * browser.
 *
 * Better Auth runs its `sendVerificationOTP` hook inside a wrapper that
 * swallows thrown errors, so a refusal raised there would reach the browser as
 * a success with no mail behind it; the Hub route reports delivery failures.
 */
export async function sendBetterAuthOtp(email: string): Promise<void> {
  await postAuthRequest(WEB_PROXY_ROUTES.login, { email }, "Failed to send login code");
}

/** POST to a Hub proxy route, raising the Hub's own reason for a refusal. */
async function postAuthRequest(
  route: string,
  body: Record<string, string>,
  fallbackMessage: string
): Promise<void> {
  const response = await xmatrixRawResponse(route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  }).catch((error) => {
    console.warn("[auth] sign-in service unreachable", error);
    throw new TransientAuthSessionError();
  });
  if (response.ok) return;

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };
  throwAuthClientError(
    { message: payload.error, code: payload.code, status: response.status },
    fallbackMessage,
    response.status,
  );
}

async function verifyBetterAuthOtp(email: string, otp: string): Promise<SignInStep> {
  const response = await authClient.signIn.emailOtp({
    email,
    otp,
  }).catch((error) => {
    console.warn("[auth] sign-in service unreachable", error);
    throw new TransientAuthSessionError();
  });
  if (response.error) {
    throwAuthClientError(response.error, "Invalid verification code", response.error.status);
  }
  return signInStep(response.data);
}

/**
 * Verify a login code through a connection that may drop. A request that got
 * no answer is sent again; the code stays valid until one is answered. When a
 * retry is refused, an earlier attempt may have signed in and lost only its
 * reply, so the code is spent: only a session for the requested account can
 * confirm that sign-in. Another tab may have signed into a different account.
 */
export async function verifyBetterAuthOtpWithRetry(
  email: string,
  otp: string,
  retryDelaysMs: readonly number[] = [0, 700, 1500],
): Promise<SignInStep> {
  let unanswered: unknown;
  for (const waitMs of retryDelaysMs) {
    if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    try {
      return await verifyBetterAuthOtp(email, otp);
    } catch (error) {
      if (!isTransientAuthSessionError(error)) {
        if (unanswered && await hasBetterAuthSessionFor(email)) return "signed_in";
        throw error;
      }
      unanswered = error;
    }
  }
  if (await hasBetterAuthSessionFor(email)) return "signed_in";
  throw unanswered;
}

async function hasBetterAuthSessionFor(email: string): Promise<boolean> {
  const current = await loadBetterAuthSession().catch(() => null);
  return current?.session?.user.email?.trim().toLowerCase() === email.trim().toLowerCase();
}

export type SocialSignInProvider = "google" | "github";

export async function signInWithBetterAuthSocial(
  provider: SocialSignInProvider,
  callbackURL: string,
  errorCallbackURL: string,
  newUserCallbackURL: string,
): Promise<void> {
  const response = await authClient.signIn.social({
    provider,
    callbackURL,
    // A sign-in that made a new account says so where it lands (NewAccountStep).
    newUserCallbackURL,
    // Without this, a failed sign-in redirects to the Hub's own error URL and
    // the person is left on a JSON document with no way back. It returns to
    // the page the sign-in started on, so a device waiting for approval or a
    // page to return to is not lost with the attempt.
    errorCallbackURL,
  });
  if (response.error) {
    throw new AuthClientError(response.error.message || "Sign-in failed", response.error.code, response.error.status);
  }
}

/**
 * Signs in with the identity token the iOS app's Sign in with Apple returned.
 * Apple shares the person's name only the first time, so it travels along.
 */
export async function signInWithAppleIdToken(input: {
  identityToken: string; nonce: string; givenName?: string; familyName?: string;
}): Promise<SignInStep> {
  const name = input.givenName || input.familyName
    ? { name: { firstName: input.givenName ?? "", lastName: input.familyName ?? "" } } : {};
  const response = await authClient.signIn.social({
    provider: "apple",
    idToken: { token: input.identityToken, nonce: input.nonce, ...(Object.keys(name).length ? { user: name } : {}) },
  }).catch(() => { throw new TransientAuthSessionError(); });
  if (response.error) throwAuthClientError(response.error, "Couldn't sign in with Apple");
  return signInStep(response.data);
}

/**
 * Signs in with a passkey. `autoFill` waits quietly for the browser to offer
 * one in the email field instead of asking at once. A dismissed prompt is a
 * cancellation, not a failure.
 */
export async function signInWithBetterAuthPasskey(autoFill = false): Promise<void> {
  const response = await authClient.signIn.passkey({ autoFill }).catch(() => { throw new TransientAuthSessionError(); });
  if (response?.error) throwPasskeyError(response.error, "Couldn't sign in with that passkey");
}

/** A passkey prompt the person dismissed is a cancellation; anything else is the refusal it says. */
function throwPasskeyError(error: { code?: string; message?: string; status?: number }, fallback: string): never {
  if (error.code === "AUTH_CANCELLED" || error.code === "ERROR_CEREMONY_ABORTED") {
    throw new DOMException("The passkey prompt was dismissed.", "AbortError");
  }
  throwAuthClientError(error, fallback);
}

export interface AccountPasskey { id: string; name?: string | null; createdAt?: string | Date | null; aaguid?: string | null }

export async function listAccountPasskeys(): Promise<AccountPasskey[]> {
  const response = await authClient.passkey.listUserPasskeys();
  assertAuthResult(response.error, "Couldn't read your passkeys");
  return (response.data ?? []) as AccountPasskey[];
}

/** Makes a passkey for this account on this device, or in the password manager the browser offers. */
export async function addAccountPasskey(name: string): Promise<void> {
  const response = await authClient.passkey.addPasskey({ name });
  if (response?.error) throwPasskeyError(response.error, "Couldn't add a passkey");
}

export async function deleteAccountPasskey(id: string): Promise<void> {
  const response = await authClient.passkey.deletePasskey({ id });
  assertAuthResult(response.error, "Couldn't remove that passkey");
}

export async function verifyBetterAuthPassword(email: string, password: string): Promise<SignInStep> {
  const response = await authClient.signIn.email({ email, password }).catch(() => {
    throw new TransientAuthSessionError();
  });
  assertAuthResult(response.error, "Couldn't sign in");
  return signInStep(response.data);
}

/** Finishes a waiting sign-in with the authenticator app's code, or one backup code. */
export async function verifyBetterAuthSecondFactor(
  code: string,
  { backup, trustDevice }: { backup: boolean; trustDevice: boolean },
): Promise<void> {
  const response = await (backup
    ? authClient.twoFactor.verifyBackupCode({ code, trustDevice })
    : authClient.twoFactor.verifyTotp({ code, trustDevice })
  ).catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "That code didn't work");
}

/** Whether this account asks for an authenticator code after its first factor. */
export async function twoFactorEnabled(): Promise<boolean> {
  const response = await authClient.getSession();
  assertNoAuthError(response.error, "Could not read your account");
  return (response.data?.user as { twoFactorEnabled?: boolean | null } | undefined)?.twoFactorEnabled === true;
}

/**
 * Starts turning two-step verification on: the authenticator secret and the
 * backup codes. Nothing changes at sign-in until a code from the app confirms it.
 * An account that also has a password confirms with it.
 */
export async function startTwoFactorSetup(password?: string): Promise<{ totpURI: string; backupCodes: string[] }> {
  const response = await authClient.twoFactor.enable(password ? { password } : {});
  if (response.error || !response.data) throwAuthClientError(response.error ?? {}, "Couldn't start two-step verification");
  return response.data;
}

export async function confirmTwoFactorSetup(code: string): Promise<void> {
  const response = await authClient.twoFactor.verifyTotp({ code });
  assertAuthResult(response.error, "That code didn't match");
}

export async function turnOffTwoFactor(password?: string): Promise<void> {
  const response = await authClient.twoFactor.disable(password ? { password } : {});
  assertAuthResult(response.error, "Couldn't turn off two-step verification");
}

/** Replaces every backup code; the old ones stop working. */
export async function replaceBackupCodes(password?: string): Promise<string[]> {
  const response = await authClient.twoFactor.generateBackupCodes(password ? { password } : {});
  if (response.error || !response.data) throwAuthClientError(response.error ?? {}, "Couldn't make new backup codes");
  return response.data.backupCodes;
}

export async function requestAccountPassword(email: string): Promise<void> {
  const response = await authClient.requestPasswordReset({
    email, redirectTo: `${window.location.origin}/reset-password`,
  }).catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "Couldn't send password email");
}

export async function resetAccountPassword(token: string, newPassword: string): Promise<void> {
  const response = await authClient.resetPassword({ token, newPassword })
    .catch(() => { throw new TransientAuthSessionError(); });
  assertAuthResult(response.error, "Couldn't set password");
}

/** The GitHub account this person linked, by GitHub's user id; null when none. */
export async function linkedGitHubAccount(): Promise<{ accountId: string } | null> {
  const response = await authClient.listAccounts();
  assertNoAuthError(response.error, "Could not read linked accounts");
  const account = (response.data ?? []).find((item) => item.providerId === "github");
  return account ? { accountId: account.accountId } : null;
}

/** Proves which GitHub account is this person's, through GitHub's own sign-in. */
export async function linkGitHubAccount(callbackURL: string): Promise<void> {
  const response = await authClient.linkSocial({ provider: "github", callbackURL, errorCallbackURL: callbackURL });
  assertNoAuthError(response.error, "Could not link GitHub");
}

export async function unlinkGitHubAccount(accountId: string): Promise<void> {
  const response = await authClient.unlinkAccount({ providerId: "github", accountId });
  assertNoAuthError(response.error, "Could not unlink GitHub");
}

export async function signOutBetterAuth(): Promise<void> {
  const response = await authClient.signOut();
  assertNoAuthError(response.error, "Failed to sign out");
}

/** Parameters the Hub adds to sign an authorization request it hands to this app, not part of the request. */
const OAUTH_SIGNATURE_PARAMS = ["sig", "exp", "ba_iat", "ba_pl"];

/**
 * The Hub's authorization endpoint for an outside app's request, to resume it
 * once the person is signed in here; a `login` prompt has been answered.
 */
export function oauthAuthorizeUrl(signedQuery: URLSearchParams): string {
  const query = new URLSearchParams(signedQuery);
  for (const name of OAUTH_SIGNATURE_PARAMS) query.delete(name);
  const prompt = (query.get("prompt") ?? "").split(" ").filter((value) => value && value !== "login");
  if (prompt.length) query.set("prompt", prompt.join(" "));
  else query.delete("prompt");
  return `${authBaseUrl()}/api/auth/oauth2/authorize?${query}`;
}

export interface OAuthClientSummary { name: string }

async function oauthRequest(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const response = await xmatrixRawResponse(accountUrl(`${authBaseUrl()}/api/auth${path}`), {
    ...init, credentials: "include", cache: "no-store",
    headers: {
      accept: "application/json",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof payload.error_description === "string" ? payload.error_description : "This app's request could not be read.";
    throw new AuthClientError(message, typeof payload.error === "string" ? payload.error : undefined, response.status);
  }
  return payload;
}

/** What an outside app says about itself when it registered. */
export async function readOAuthClient(clientId: string): Promise<OAuthClientSummary> {
  const client = await oauthRequest(`/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`);
  const text = (key: string) => typeof client[key] === "string" && client[key] ? client[key] as string : undefined;
  return { name: text("client_name") ?? clientId };
}

/** The person's answer to an outside app; returns where the browser goes next (back to the app). */
export async function answerOAuthConsent(accept: boolean, signedQuery: URLSearchParams): Promise<string> {
  const answer = await oauthRequest("/oauth2/consent", {
    method: "POST", body: JSON.stringify({ accept, oauth_query: signedQuery.toString() }),
  });
  const url = typeof answer.url === "string" ? answer.url : typeof answer.redirect_uri === "string" ? answer.redirect_uri : "";
  if (!url) throw new AuthClientError("The app's return address is missing.");
  return url;
}

/** The address an outside AI app connects to (ChatGPT, Grok, Cursor…). */
export function mcpServerUrl(): string {
  return `${authBaseUrl()}/mcp`;
}

export interface ConnectedOAuthApp { consentId: string; clientId: string; name: string; scopes: string[] }

/** The outside apps this person has allowed, by the names they registered with. */
export async function listConnectedOAuthApps(): Promise<ConnectedOAuthApp[]> {
  const consents = await oauthRequest("/oauth2/get-consents") as unknown;
  const rows = Array.isArray(consents) ? consents as Array<Record<string, unknown>> : [];
  return Promise.all(rows.map(async (row) => {
    const clientId = String(row.clientId ?? "");
    const scopes = Array.isArray(row.scopes) ? row.scopes.map(String)
      : typeof row.scopes === "string" ? row.scopes.split(/[ ,]/u).filter(Boolean) : [];
    const client = await readOAuthClient(clientId).catch(() => ({ name: clientId }));
    return { consentId: String(row.id ?? ""), clientId, name: client.name, scopes };
  }));
}

/** Removes an app: it can no longer reach this person's xMatrix. */
export async function removeConnectedOAuthApp(consentId: string): Promise<void> {
  await oauthRequest("/oauth2/delete-consent", { method: "POST", body: JSON.stringify({ id: consentId }) });
}

function expiresAtSeconds(value: string | Date | undefined): number | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return Math.floor(date.getTime() / 1000);
}

export function isTransientAuthSessionError(error: unknown): boolean {
  return error instanceof TransientAuthSessionError;
}
