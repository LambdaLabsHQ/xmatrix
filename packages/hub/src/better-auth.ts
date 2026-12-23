import * as mbt from "#mbt/connectors_and_product_core";
import { passkey } from "@better-auth/passkey";
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { bearer, emailOTP, jwt } from "better-auth/plugins";
import { decodeJwt } from "jose";

import type { AuthSession, AuthUser } from "./auth";
import { authAuthority, authPostgresTransaction, requireAuthD1, withAuthPostgresPool } from "./auth-authority";
import { resolveAuthCookieDomain, resolveAuthCookiePrefix } from "./auth-cookie-domain";
import { SESSION_EXCHANGE_USER_MISMATCH } from "./auth-errors";
import { passwordResetEmail, VERIFIED_PASSWORD_OPTIONS } from "./auth-password-policy";
import { AUTH_POSTGRES_MODELS, AUTH_POSTGRES_PASSKEY_SCHEMA } from "./auth-postgres-models";
import { normalizeBetterAuthRouteStatus, type AuthRouteFailureStatus } from "./better-auth-error-policy";
import { runBetterAuthHandlerWithObservedHookFailure } from "./better-auth-request-lifecycle";
import { appOrigin, appOrigins, browserAuthBaseUrl, hubAuthBaseUrl, hubAuthOrigins } from "./deployment-origins";
import { recordSignupDiagnosticsRegime, requestDiagnosticsRegime, requestFromPersonsConnection } from "./diagnostics-consent";
import { EmailDeliveryConfigurationError, sendEmail } from "./email-delivery";
import { failureResponse, transientFailure } from "./error-contract";
import { mintHandleForNewAccount } from "./human-handle-mint";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { mcpOAuthPlugins } from "./mcp-oauth";
import { oauthStateDiagnostic } from "./oauth-state-diagnostic";
import { postgresTransactionConflict, retryablePostgresFailure } from "./postgres-error-classification";
import { TWO_FACTOR_REQUIRED, twoFactorPlugins } from "./two-factor";
import type { Env } from "./types";

const APPLE_APP_BUNDLE_ID = "sh.xmatrix.app";
type BetterAuthUserRow = { id: string; email: string; name?: string | null; image?: string | null };
type BetterAuthHandler = { handler(request: Request): Response | Promise<Response> };
type AuthDatabase = NonNullable<BetterAuthOptions["database"]>;

export interface AuthBehaviorHooks {
  mintHandleForNewAccount(userId: string): Promise<void>;
  recordSignupDiagnosticsRegime(userId: string): Promise<void>;
  sendLoginCode(email: string, otp: string): Promise<void>;
  sendPasswordReset(email: string, url: string): Promise<void>;
}

export class BetterAuthRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "BetterAuthRequestError"; this.status = status; this.code = code;
  }
}

function betterAuthRequestErrorFromUnknown(error: unknown): BetterAuthRequestError {
  if (error instanceof BetterAuthRequestError) return error;
  const kind = error instanceof EmailDeliveryConfigurationError ? "email_config" : error instanceof APIError ? "api_error" : "unknown";
  const status = error instanceof APIError ? error.statusCode : 503;
  const rawMsg = error instanceof EmailDeliveryConfigurationError ? error.message : error instanceof APIError ? (error.body?.message || error.message || "") : "";
  const rawCode = error instanceof EmailDeliveryConfigurationError ? (error.code ?? "") : error instanceof APIError ? (error.body?.code ?? "") : "";
  const res = JSON.parse(mbt.betterAuthClassifyErrorJson(kind, status, rawMsg, rawCode)) as { status: number; message: string; code?: string };
  return new BetterAuthRequestError(res.status, res.message, res.code, { cause: error });
}

export function betterAuthRouteErrorStatus(error: unknown, invalidStatus: AuthRouteFailureStatus = 500): AuthRouteFailureStatus {
  if (error instanceof EmailDeliveryConfigurationError) return 503;
  return normalizeBetterAuthRouteStatus(error instanceof BetterAuthRequestError ? error.status : undefined, invalidStatus);
}

export function betterAuthHandlerErrorResponse(error: unknown): Response {
  const failure = betterAuthRequestErrorFromUnknown(error);
  return Response.json({ error: failure.message, ...(failure.code ? { code: failure.code } : {}) }, { status: betterAuthRouteErrorStatus(failure) });
}

export function createAuth(env: Env): BetterAuthHandler {
  return {
    handler: request => authAuthority(env) === "postgres"
      ? withAuthPostgresPool(env, db => handleAuthWithDb(env, request, db, true))
      : handleAuthWithDb(env, request, requireAuthD1(env), false),
  };
}

async function handleAuthWithDb(env: Env, request: Request, database: AuthDatabase, postgres: boolean): Promise<Response> {
  let emailOtpFailure: unknown;
  let observedPostgresFailure: unknown;
  const behavior: AuthBehaviorHooks = {
    mintHandleForNewAccount: userId => mintHandleForNewAccount(env, userId),
    recordSignupDiagnosticsRegime: async userId => { if (requestFromPersonsConnection(request)) await recordSignupDiagnosticsRegime(env, userId, requestDiagnosticsRegime(request)); },
    sendLoginCode: (email, otp) => sendLoginCodeEmail(env, email, otp),
    sendPasswordReset: (email, url) => sendEmail(env, email, passwordResetEmail(url)),
  };
  const auth = createAuthWithDatabase(
    env,
    database,
    postgres,
    behavior,
    e => { emailOtpFailure = e; },
    mbt.betterAuthIsSocialCallbackPath(new URL(request.url).pathname),
    e => { observedPostgresFailure ??= e; },
  );
  try {
    const response = await runBetterAuthHandlerWithObservedHookFailure(() => Promise.resolve(auth.handler(request)), () => emailOtpFailure);
    if (observedPostgresFailure && response.status >= 500) {
      const failure = transientFailure(observedPostgresFailure);
      if (failure) return failureResponse(failure);
    }
    return response;
  } catch (error) {
    const failure = transientFailure(observedPostgresFailure ?? error);
    if (failure) return failureResponse(failure);
    throw error;
  }
}

function createAuthWithDatabase(
  env: Env,
  database: AuthDatabase,
  postgres: boolean,
  behavior: AuthBehaviorHooks,
  observeEmailOtpFailure?: (error: unknown) => void,
  socialCallback = false,
  observePostgresFailure?: (error: unknown) => void,
) {
  if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET is not configured");
  const authCookieDomain = resolveAuthCookieDomain(env), authCookiePrefix = resolveAuthCookiePrefix(env);
  const socialProviders = JSON.parse(mbt.betterAuthBuildSocialProvidersJson(
    env.GOOGLE_CLIENT_ID ?? "", env.GOOGLE_CLIENT_SECRET ?? "", env.GITHUB_APP_CLIENT_ID ?? "", env.GITHUB_APP_CLIENT_SECRET ?? "", APPLE_APP_BUNDLE_ID,
  )) as BetterAuthOptions["socialProviders"];
  const stateDiagnostic = socialCallback ? oauthStateDiagnostic() : undefined, browserBase = browserAuthBaseUrl(env);
  const trustedOrigins = JSON.parse(mbt.betterAuthDedupOriginsJson(JSON.stringify(appOrigins(env)), browserBase, JSON.stringify(hubAuthOrigins(env)))) as string[];
  const logger: NonNullable<BetterAuthOptions["logger"]> = {
    log(level, message, ...args: unknown[]) {
      if (level === "error") {
        // Better Auth catches DB errors inside its router and logs via console.error,
        // which would raise an unstructured auto.core.capture_console event (HUB-FT)
        // and return HTTP 500. Capture transient PostgreSQL outages here so
        // handleAuthWithDb reports structured database_failure_* evidence once and
        // responds with retryable 503.
        const pgError = args.find(arg => retryablePostgresFailure(arg) || postgresTransactionConflict(arg));
        if (pgError !== undefined) {
          observePostgresFailure?.(pgError);
          console.warn("Better Auth PostgreSQL failure", message, pgError);
          return;
        }
      }
      if (stateDiagnostic?.logger.log) {
        stateDiagnostic.logger.log(level, message, ...args);
        return;
      }
      if (level === "error") console.error(message, ...args);
      else if (level === "warn") console.warn(message, ...args);
      else console.log(message, ...args);
    },
  };
  return betterAuth({
    appName: "xMatrix", baseURL: browserBase, basePath: "/api/auth", secret: env.BETTER_AUTH_SECRET,
    database, trustedOrigins, socialProviders,
    logger,
    ...(socialCallback ? { onAPIError: { errorURL: `${appOrigin(env)}/login` } } : {}),
    emailAndPassword: {
      ...VERIFIED_PASSWORD_OPTIONS,
      async sendResetPassword({ user, url }) { try { await behavior.sendPasswordReset(user.email, url); } catch (e) { observeEmailOtpFailure?.(e); throw e; } },
    },
    rateLimit: { enabled: false },
    account: { ...(postgres ? AUTH_POSTGRES_MODELS.account : {}), accountLinking: { enabled: true, trustedProviders: ["google"], allowDifferentEmails: true } },
    user: {
      ...(postgres ? { modelName: AUTH_POSTGRES_MODELS.user.modelName, fields: AUTH_POSTGRES_MODELS.user.fields } : {}),
      additionalFields: {
        handle: { type: "string", required: false, input: true }, bio: { type: "string", required: false, input: true }, timeZone: { type: "string", required: false, input: true },
        profileVersion: { type: "number", required: false, input: false, ...(postgres ? { fieldName: AUTH_POSTGRES_MODELS.user.additionalFields.profileVersion } : {}) },
        profileCompletedAt: { type: "date", required: false, input: false, ...(postgres ? { fieldName: AUTH_POSTGRES_MODELS.user.additionalFields.profileCompletedAt } : {}) },
      },
    },
    ...(postgres ? { session: AUTH_POSTGRES_MODELS.session, verification: AUTH_POSTGRES_MODELS.verification } : {}),
    databaseHooks: { user: { create: { after: async user => { await behavior.mintHandleForNewAccount(user.id); await behavior.recordSignupDiagnosticsRegime(user.id); } } } },
    advanced: {
      trustedProxyHeaders: true, cookies: { state: { attributes: { maxAge: 600 } } },
      ...(authCookiePrefix ? { cookiePrefix: authCookiePrefix } : {}),
      ...(authCookieDomain ? { crossSubDomainCookies: { enabled: true, domain: authCookieDomain } } : {}),
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"] },
    },
    plugins: [
      appleIdTokenOnlyPlugin(env),
      ...(stateDiagnostic ? [stateDiagnostic.plugin] : []),
      emailOTP({ async sendVerificationOTP({ email, otp }) { try { await behavior.sendLoginCode(email, otp); } catch (e) { observeEmailOtpFailure?.(e); throw e; } }, expiresIn: 300, otpLength: 6 }),
      postgresJwtPlugin(env, postgres), bearer(), ...twoFactorPlugins(env, postgres),
      passkey({ rpID: new URL(appOrigin(env)).hostname, rpName: "xMatrix", origin: appOrigins(env), ...(postgres ? { schema: AUTH_POSTGRES_PASSKEY_SCHEMA } : {}) }),
      ...(postgres ? mcpOAuthPlugins(env) : []),
    ],
  });
}

function appleIdTokenOnlyPlugin(env: Env): BetterAuthPlugin {
  const origin = appOrigin(env);
  return {
    id: "xmatrix-apple-id-token-only",
    hooks: {
      before: [{
        matcher: ctx => ctx.path === "/sign-in/social" || ctx.path === "/link-social" || (ctx.path === "/callback/:id" && ctx.params?.id === "apple"),
        handler: createAuthMiddleware(async ctx => {
          const body = ctx.body && typeof ctx.body === "object" ? ctx.body as { provider?: unknown; idToken?: unknown } : undefined;
          const dec = JSON.parse(mbt.betterAuthAppleHookDecisionJson(ctx.path, typeof body?.provider === "string" ? body.provider : "", Boolean(body?.idToken), ctx.params?.id ?? "", origin)) as { action: string; code?: string; message?: string; url?: string };
          if (dec.action === "reject_bad_request") throw new APIError("BAD_REQUEST", { code: dec.code!, message: dec.message! });
          if (dec.action === "redirect") throw ctx.redirect(dec.url!);
        }),
      }],
    },
  };
}

function postgresJwtPlugin(env: Env, postgres: boolean): ReturnType<typeof jwt> {
  const hubBase = hubAuthBaseUrl(env);
  const plugin = jwt({
    jwks: { keyPairConfig: { alg: "ES256" }, jwksPath: "/jwks" },
    jwt: {
      issuer: hubBase, audience: hubBase, expirationTime: "1 hour",
      definePayload: ({ user, session }) => ({ auth_session_id: session.id, email: user.email, name: user.name, user_metadata: { name: user.name, avatar_url: user.image, picture: user.image } }),
    },
  });
  if (!postgres) return plugin;
  const f = plugin.schema.jwks.fields, m = AUTH_POSTGRES_MODELS.jwks.fields;
  return {
    ...plugin,
    schema: { ...plugin.schema, jwks: { ...plugin.schema.jwks, modelName: AUTH_POSTGRES_MODELS.jwks.modelName, fields: { publicKey: { ...f.publicKey, fieldName: m.publicKey }, privateKey: { ...f.privateKey, fieldName: m.privateKey }, createdAt: { ...f.createdAt, fieldName: m.createdAt }, expiresAt: { ...f.expiresAt, fieldName: m.expiresAt } } } },
  } as unknown as ReturnType<typeof jwt>;
}

export async function sendBetterAuthLoginOtp(env: Env, email: string): Promise<void> {
  await callBetterAuth(env, "/email-otp/send-verification-otp", { method: "POST", body: JSON.stringify({ email, type: "sign-in" }) });
}

export async function verifyBetterAuthEmailOtp(env: Env, email: string, otp: string): Promise<AuthSession> {
  const s = shieldJson(await (await callBetterAuth(env, "/sign-in/email-otp", { method: "POST", body: JSON.stringify({ email, otp }) })).json().catch(() => ({})));
  const res = unshieldValue(JSON.parse(mbt.betterAuthValidateOtpResponseJson(s.json, TWO_FACTOR_REQUIRED)) as { ok: boolean; token?: string; user?: AuthUser; status?: number; code?: string; error?: string }, s.shielded);
  if (!res.ok) throw new BetterAuthRequestError(res.status ?? 503, res.error ?? "Authentication service returned an incomplete session.", res.code);
  return completeSessionExchange(env, res.token!, res.user!);
}

export async function refreshBetterAuthSession(env: Env, refreshToken: string): Promise<AuthSession> {
  const s = shieldJson(await (await callBetterAuth(env, "/get-session", { headers: { authorization: `Bearer ${refreshToken}` } })).json().catch(() => null));
  const res = unshieldValue(JSON.parse(mbt.betterAuthValidateRefreshResponseJson(s.json, refreshToken)) as { ok: boolean; sessionToken?: string; user?: AuthUser; status?: number; error?: string }, s.shielded);
  if (!res.ok) throw new BetterAuthRequestError(res.status ?? 401, res.error ?? "Invalid or expired auth token");
  return completeSessionExchange(env, res.sessionToken!, res.user!);
}

function sessionExchangeFacts(user: AuthUser) {
  const now = new Date(), sU = shieldText(user.name ?? ""), sE = shieldText(user.email);
  const meta = unshieldValue(JSON.parse(mbt.betterAuthSessionExchangeMetaJson(now.getTime(), sU.text, sE.text)) as { expiresAtMs: number; name: string }, sU.shielded || sE.shielded);
  return { now, expiresAt: new Date(meta.expiresAtMs), sessionToken: crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, ""), sessionId: crypto.randomUUID(), name: meta.name };
}

function resolveExchangedUser(user: AuthUser, existingUser?: BetterAuthUserRow): AuthUser {
  const sU = shieldJson(user), sE = shieldJson(existingUser ?? null);
  const res = unshieldValue(JSON.parse(mbt.betterAuthResolveExchangedUserJson(sU.json, Boolean(existingUser), sE.json)) as { ok: boolean; user?: AuthUser }, sU.shielded || sE.shielded);
  if (!res.ok || !res.user) throw new Error(SESSION_EXCHANGE_USER_MISMATCH);
  return res.user;
}

async function completeSessionExchange(env: Env, sessionToken: string, user: AuthUser): Promise<AuthSession> {
  const token = mbt.betterAuthValidateJwtToken(shieldJson(await (await callBetterAuth(env, "/token", { headers: { authorization: `Bearer ${sessionToken}` } })).json().catch(() => ({}))).json);
  if (!token) throw new BetterAuthRequestError(503, "Authentication service returned an incomplete token.");
  return { token, refreshToken: sessionToken, authProvider: "better-auth", user };
}

export async function createBetterAuthSessionForUser(env: Env, user: AuthUser, label?: string): Promise<AuthSession> {
  const { now, expiresAt, sessionToken, sessionId, name } = sessionExchangeFacts(user);
  if (authAuthority(env) === "postgres") {
    const existingUser = await authPostgresTransaction(env, "auth.session_exchange.read_user", async tx =>
      (await tx.query<BetterAuthUserRow & { [column: string]: unknown }>({ name: "auth_session_exchange_read_user_v1", text: "SELECT id, email, name, image FROM control.auth_users WHERE lower(email) = lower($1) LIMIT 1", values: [user.email], maxRows: 1 }))[0],
    { statement: "single_read" });
    const sessionUser = resolveExchangedUser(user, existingUser);
    await authPostgresTransaction(env, "auth.session_exchange.write", async tx => {
      if (!existingUser) await tx.query({ name: "auth_session_exchange_insert_user_v1", text: "INSERT INTO control.auth_users (id, name, email, email_verified, image, created_at, updated_at) VALUES ($1, $2, $3, true, $4, $5, $5)", values: [user.id, name, user.email, user.avatarUrl || null, now], maxRows: 0 });
      await tx.query({ name: "auth_session_exchange_prune_expired_v1", text: "DELETE FROM control.auth_sessions WHERE user_id = $1 AND expires_at < $2", values: [sessionUser.id, now], maxRows: 0 });
      await tx.query({ name: "auth_session_exchange_insert_session_v2", text: "INSERT INTO control.auth_sessions (id, expires_at, token, created_at, updated_at, user_id, user_agent) VALUES ($1, $2, $3, $4, $4, $5, $6)", values: [sessionId, expiresAt, sessionToken, now, sessionUser.id, label?.slice(0, 256) ?? null], maxRows: 0 });
    });
    return completeSessionExchange(env, sessionToken, sessionUser);
  }
  const db = requireAuthD1(env);
  const existingUser = await db.prepare('SELECT "id", "email", "name", "image" FROM "user" WHERE lower("email") = lower(?)').bind(user.email).first<BetterAuthUserRow>();
  const sessionUser = resolveExchangedUser(user, existingUser ?? undefined);
  await db.batch([
    ...(!existingUser ? [db.prepare('INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt") VALUES (?, ?, ?, 1, ?, ?, ?)').bind(user.id, name, user.email, user.avatarUrl || null, now.toISOString(), now.toISOString())] : []),
    db.prepare('INSERT INTO "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId") VALUES (?, ?, ?, ?, ?, ?)').bind(sessionId, expiresAt.toISOString(), sessionToken, now.toISOString(), now.toISOString(), sessionUser.id),
  ]);
  return completeSessionExchange(env, sessionToken, sessionUser);
}

export async function startBetterAuthSocialRedirect(env: Env, provider: "google" | "github", callbackURL: string, errorCallbackURL: string): Promise<{ url: string; cookies: string[] }> {
  const response = await callBetterAuth(env, "/sign-in/social", { method: "POST", body: JSON.stringify({ provider, callbackURL, errorCallbackURL, disableRedirect: true }) });
  const s = shieldJson(await response.json().catch(() => ({})));
  const url = unshieldValue(mbt.betterAuthValidateRedirectUrl(s.json), s.shielded);
  if (!url) throw new BetterAuthRequestError(503, "Authentication service returned no provider address.");
  return { url, cookies: response.headers.getSetCookie() };
}

export async function betterAuthUserFromCookies(env: Env, cookieHeader: string | null): Promise<{ user: AuthUser; createdAt: number | null } | null> {
  if (!cookieHeader) return null;
  const s = shieldJson(await (await callBetterAuth(env, "/get-session", { headers: { cookie: cookieHeader } })).json().catch(() => null));
  const res = unshieldValue(JSON.parse(mbt.betterAuthValidateCookieSessionJson(s.json)) as { ok: boolean; user?: AuthUser; createdAtRaw?: string }, s.shielded);
  if (!res.ok || !res.user) return null;
  const createdAt = res.createdAtRaw ? Date.parse(res.createdAtRaw) : Number.NaN;
  return { user: res.user, createdAt: Number.isNaN(createdAt) ? null : createdAt };
}

export async function revokeBetterAuthSession(env: Env, sessionToken: string): Promise<void> {
  if (authAuthority(env) === "postgres") {
    await authPostgresTransaction(env, "auth.session_revoke", async tx => { await tx.query({ name: "auth_session_revoke_v1", text: "DELETE FROM control.auth_sessions WHERE token = $1", values: [sessionToken], maxRows: 0 }); });
    return;
  }
  await requireAuthD1(env).prepare('DELETE FROM "session" WHERE "token" = ?').bind(sessionToken).run();
}

export async function accessTokenSessionAlive(env: Env, verifiedToken: string): Promise<boolean> {
  let sessionId: unknown;
  try { sessionId = decodeJwt(verifiedToken).auth_session_id; } catch { return true; }
  if (typeof sessionId !== "string" || !sessionId) return true;
  if (authAuthority(env) === "postgres") {
    const rows = await authPostgresTransaction(env, "auth.session_alive", async tx =>
      tx.query<{ id: string }>({ name: "auth_session_alive_v1", text: "SELECT id FROM control.auth_sessions WHERE id = $1 AND expires_at > now() LIMIT 1", values: [sessionId], maxRows: 1 }),
    { statement: "single_read" });
    return rows.length > 0;
  }
  return Boolean(await requireAuthD1(env).prepare('SELECT "id" FROM "session" WHERE "id" = ? AND "expiresAt" > ?').bind(sessionId, new Date().toISOString()).first());
}

async function callBetterAuth(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await createAuth(env).handler(new Request(`${browserAuthBaseUrl(env)}/api/auth${path}`, { ...init, headers: { "content-type": "application/json", ...init.headers } }));
  } catch (error) {
    if (error instanceof EmailDeliveryConfigurationError) throw error;
    throw betterAuthRequestErrorFromUnknown(error);
  }
  if (!response.ok) {
    const s = shieldJson(await response.json().catch(() => ({})));
    const err = unshieldValue(JSON.parse(mbt.betterAuthNormalizeHttpErrorJson(response.status, s.json)) as { status: number; message: string; code?: string }, s.shielded);
    throw new BetterAuthRequestError(err.status, err.message, err.code);
  }
  return response;
}

async function sendLoginCodeEmail(env: Env, email: string, code: string) {
  const sE = shieldText(email), sC = shieldText(code), sU = shieldText(`${appOrigin(env)}/login`);
  await sendEmail(env, email, unshieldValue(JSON.parse(mbt.betterAuthBuildLoginCodeEmailJson(sE.text, sC.text, sU.text)) as { subject: string; text: string; html: string }, sE.shielded || sC.shielded || sU.shielded));
}
