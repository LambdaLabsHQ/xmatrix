import type { Context, Hono } from "hono";
import { CLIENT_COMPATIBILITY_HEADERS, deriveHumanConnectionUrl, HUB_ROUTES } from "@xmatrix/protocol";
import {
  APP_SIGN_IN_PROVIDERS,
  appSignInCallback,
  appSignInRedirectUri,
  CHROME_EXTENSION_ORIGIN,
  isAppSignInState,
  isChromeExtensionOrigin,
  isPkceChallenge,
  type AppSignInProvider,
} from "./app-sign-in";
import { hasBetterAuthConfig, InvalidAuthTokenError, readBearerToken } from "./auth";
import { SESSION_LABELS } from "./auth-sessions";
import {
  accessTokenSessionAlive,
  betterAuthUserFromCookies,
  createBetterAuthSessionForUser,
  startBetterAuthSocialRedirect,
} from "./better-auth";
import { escapeHtml } from "./email-delivery";
import { appOrigin, browserAuthBaseUrl } from "./deployment-origins";
import { logAuthMetric } from "./auth-observability";
import {
  getDeviceAuthBroker,
  hubOrigin,
  internalClientHeaders,
  requestFailure,
  requireAuth,
  requireHumanAuth,
} from "./index-shared";
import { failureResponse } from "./error-contract";
import type { Env } from "./types";

/** How recently an account was made for a provider sign-in to count as having made it. */
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;

/**
 * An app signs in at Google or GitHub in the system's sign-in sheet or browser
 * (app-sign-in.ts): `start` opens the provider, `finish` is where the provider
 * comes back to, and `token` is where the app redeems what `finish` handed it.
 * A start declares one intent. `session_only` answers from the browser's web
 * session and never opens a provider, so an app opening unsigned-in needs no
 * second sign-in. A provider start always opens that provider, signed in or
 * not: choosing Google or GitHub is how a person picks another account.
 */
export function registerAppSignInRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get(HUB_ROUTES.app_sign_in_start, async (c) => {
    const provider = c.req.query("provider");
    const sessionOnly = c.req.query("session_only") === "1";
    const redirectUri = appSignInRedirectUri(c.req.query("redirect_uri"));
    const challenge = c.req.query("code_challenge");
    const state = c.req.query("state");
    const providerOk = APP_SIGN_IN_PROVIDERS.includes(provider as AppSignInProvider);
    if (providerOk === sessionOnly || !redirectUri
      || c.req.query("code_challenge_method") !== "S256" || !isPkceChallenge(challenge) || !isAppSignInState(state)) {
      return endedPage(c, 400, "This sign-in link isn't valid. Go back to xMatrix and start again.");
    }
    const flowId = await brokerJson<{ flowId: string }>(c, "start", { challenge, redirectUri, state });
    if (!flowId) return endedPage(c, 503, "xMatrix couldn't start the sign-in. Go back and try again.");
    if (sessionOnly) {
      let existing: Awaited<ReturnType<typeof betterAuthUserFromCookies>> = null;
      try {
        existing = await betterAuthUserFromCookies(c.env, c.req.header("cookie") ?? null);
      } catch (error) {
        console.error("App sign-in could not read the browser session", { error: (error as Error).message });
      }
      return answerAppSignIn(c, flowId.flowId, existing);
    }
    const finish = new URL(HUB_ROUTES.app_sign_in_finish, browserAuthBaseUrl(c.env));
    finish.searchParams.set("flow", flowId.flowId);
    const failed = new URL(finish);
    failed.searchParams.set("failed", "1");
    try {
      const { url, cookies } = await startBetterAuthSocialRedirect(c.env, provider as AppSignInProvider,
        finish.toString(), failed.toString());
      await logAuthMetric({ routeGroup: "app_sign_in_start", status: 302, outcome: provider as string });
      const headers = new Headers({ location: url, "cache-control": "no-store" });
      for (const cookie of cookies) headers.append("set-cookie", cookie);
      return new Response(null, { status: 302, headers });
    } catch (error) {
      console.error("App sign-in could not reach the provider", { error: (error as Error).message });
      return endedPage(c, 503, "xMatrix couldn't open the sign-in page. Go back and try again.");
    }
  });

  app.get(HUB_ROUTES.app_sign_in_finish, async (c) => {
    const flowId = c.req.query("flow") ?? "";
    const refused = c.req.query("failed") === "1" || Boolean(c.req.query("error"));
    let signedIn: Awaited<ReturnType<typeof betterAuthUserFromCookies>> = null;
    if (!refused) {
      try {
        signedIn = await betterAuthUserFromCookies(c.env, c.req.header("cookie") ?? null);
      } catch (error) {
        console.error("App sign-in could not read the provider's session", { error: (error as Error).message });
      }
    }
    const user = signedIn?.user;
    const answer = await brokerJson<{ redirectUri: string; state: string; code?: string }>(c, "answer",
      { flowId, ...(user ? { user } : {}) });
    if (!answer) return endedPage(c, 410, "This sign-in has ended. Go back to xMatrix and start again.");
    const error = answer.code ? undefined : c.req.query("error") || (refused ? "access_denied" : "no_session");
    await logAuthMetric({ routeGroup: "app_sign_in_finish", status: 302, outcome: error ?? "signed_in",
      ...(user ? { userId: user.id } : {}) });
    // An account the provider sign-in just made is said so in the app.
    const newAccount = signedIn?.createdAt !== null && signedIn?.createdAt !== undefined
      && Date.now() - signedIn.createdAt < NEW_ACCOUNT_WINDOW_MS;
    return c.redirect(appSignInCallback(answer.redirectUri, answer.state,
      answer.code ? { code: answer.code, newAccount } : { error: error ?? "no_session" }), 302);
  });

  app.post(HUB_ROUTES.app_sign_in_token, async (c) => {
    const response = await getDeviceAuthBroker(c.env).fetch(new Request(
      new URL("/internal/app-sign-in/redeem", c.req.url).toString(),
      { method: "POST", headers: internalClientHeaders(c.req.raw), body: await c.req.text() },
    )).catch((error: unknown) => error);
    if (!(response instanceof Response)) return failureResponse(requestFailure(response));
    if (!response.ok) return new Response(response.body, { status: response.status, headers: response.headers });
    const session = await response.json() as Record<string, unknown>;
    const canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json({ ...session, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub) },
      200, { "cache-control": "no-store" });
  });

  app.options(HUB_ROUTES.extension_sign_in_session, (c) => {
    if (!isChromeExtensionOrigin(c.req.header("origin"))) {
      return new Response(null, { status: 403 });
    }
    return new Response(null, {
      status: 204,
      headers: {
        ...extensionSessionCorsHeaders(),
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": c.req.header("access-control-request-headers")
          || ["content-type", ...Object.values(CLIENT_COMPATIBILITY_HEADERS)].join(", "),
        "access-control-max-age": "86400",
      },
    });
  });

  app.post(HUB_ROUTES.extension_sign_in_session, async (c) => {
    const origin = c.req.header("origin");
    const platform = c.req.header(CLIENT_COMPATIBILITY_HEADERS.platform);
    if (!isChromeExtensionOrigin(origin) || platform !== "chrome-extension") {
      await logAuthMetric({ routeGroup: "extension_sign_in_session", status: 403, outcome: "forbidden_origin" });
      return c.json({ error: "Only the xMatrix Chrome extension may use this route" }, 403, { "cache-control": "no-store" });
    }

    const corsHeaders = extensionSessionCorsHeaders();
    const loginUrl = new URL("/login", appOrigin(c.env)).toString();
    const body = (await c.req.json<{ silent?: unknown }>().catch(() => ({}))) as { silent?: unknown };
    if (body.silent === false || !hasBetterAuthConfig(c.env)) {
      return c.json({ signedIn: false, loginUrl }, 200, corsHeaders);
    }

    try {
      const existing = await betterAuthUserFromCookies(c.env, c.req.header("cookie") ?? null);
      if (!existing?.user) {
        await logAuthMetric({ routeGroup: "extension_sign_in_session", status: 200, outcome: "sign_in_required" });
        return c.json({ signedIn: false, loginUrl }, 200, corsHeaders);
      }
      const session = await createBetterAuthSessionForUser(c.env, existing.user, SESSION_LABELS.extension);
      const canonicalHub = hubOrigin(c.req.raw, c.env);
      await logAuthMetric({
        routeGroup: "extension_sign_in_session",
        status: 200,
        outcome: "existing_session",
        authProvider: session.authProvider,
        userId: session.user.id,
      });
      await logAuthMetric({
        routeGroup: "session_created",
        status: 200,
        outcome: "extension_cookie",
        authProvider: session.authProvider,
        userId: session.user.id,
      });
      return c.json({
        signedIn: true,
        token: session.token,
        refreshToken: session.refreshToken,
        authProvider: session.authProvider,
        user: session.user,
        hubUrl: canonicalHub,
        relayUrl: deriveHumanConnectionUrl(canonicalHub),
      }, 200, corsHeaders);
    } catch (error) {
      const response = failureResponse(requestFailure(error));
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
  });

  app.post(HUB_ROUTES.extension_sign_in_authorize, async (c) => {
    try {
      const bearer = readBearerToken(c.req.header("authorization"));
      const authUser = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      if (bearer && !await accessTokenSessionAlive(c.env, bearer)) {
        throw new InvalidAuthTokenError();
      }
      const body = (await c.req.json<{
        codeChallenge?: unknown; codeChallengeMethod?: unknown; state?: unknown;
      }>().catch(() => ({}))) as {
        codeChallenge?: unknown; codeChallengeMethod?: unknown; state?: unknown;
      };
      const challenge = typeof body.codeChallenge === "string" ? body.codeChallenge : undefined;
      const state = typeof body.state === "string" ? body.state : undefined;
      if (body.codeChallengeMethod !== "S256" || !isPkceChallenge(challenge) || !isAppSignInState(state)) {
        await logAuthMetric({ routeGroup: "extension_sign_in_authorize", status: 400, outcome: "invalid_request", userId: authUser.id });
        return c.json({ error: "Invalid Chrome extension sign-in parameters" }, 400, { "cache-control": "no-store" });
      }
      const authorized = await brokerJson<{ code: string; state: string }>(c, "authorize", {
        challenge,
        state,
        user: authUser,
        sessionLabel: SESSION_LABELS.extension,
      });
      if (!authorized?.code) {
        return c.json({ error: "xMatrix couldn't finish the extension sign-in. Try again." }, 503, { "cache-control": "no-store" });
      }
      await logAuthMetric({ routeGroup: "extension_sign_in_authorize", status: 200, outcome: "authorized", userId: authUser.id });
      return c.json({ code: authorized.code, state: authorized.state }, 200, { "cache-control": "no-store" });
    } catch (error) {
      return failureResponse(requestFailure(error));
    }
  });
}

function extensionSessionCorsHeaders(): Record<string, string> {
  return {
    "access-control-allow-origin": CHROME_EXTENSION_ORIGIN,
    "access-control-allow-credentials": "true",
    vary: "Origin",
    "cache-control": "no-store",
  };
}

/** Hands the app its code for the browser's current account, or says there is none. */
async function answerAppSignIn(
  c: Context<{ Bindings: Env }>,
  flowId: string,
  signedIn: Awaited<ReturnType<typeof betterAuthUserFromCookies>>,
): Promise<Response> {
  const user = signedIn?.user;
  const answer = await brokerJson<{ redirectUri: string; state: string; code?: string }>(c, "answer",
    { flowId, ...(user ? { user } : {}) });
  if (!answer) return endedPage(c, 503, "xMatrix couldn't start the sign-in. Go back and try again.");
  const newAccount = signedIn?.createdAt != null && Date.now() - signedIn.createdAt < NEW_ACCOUNT_WINDOW_MS;
  await logAuthMetric({
    routeGroup: "app_sign_in_start", status: 302, outcome: user ? "existing_session" : "sign_in_required",
    ...(user ? { userId: user.id } : {}),
  });
  return c.redirect(appSignInCallback(answer.redirectUri, answer.state,
    answer.code ? { code: answer.code, newAccount } : { error: "sign_in_required" }), 302);
}

async function brokerJson<T>(c: Context<{ Bindings: Env }>, action: "start" | "answer" | "authorize", body: object): Promise<T | null> {
  const response = await getDeviceAuthBroker(c.env).fetch(new Request(
    new URL(`/internal/app-sign-in/${action}`, c.req.url).toString(),
    { method: "POST", headers: internalClientHeaders(c.req.raw), body: JSON.stringify(body) },
  ));
  return response.ok ? await response.json() as T : null;
}

/** What the sign-in sheet shows when there is no app to go back to with an answer. */
function endedPage(c: Context<{ Bindings: Env }>, status: 400 | 410 | 503, text: string): Response {
  return c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>xMatrix sign-in</title></head>
<body style="font-family:system-ui,sans-serif;background:#f5efe5;color:#2a1c10;padding:40px 24px;max-width:28rem;margin:auto">
<h1 style="font-size:1.25rem">Sign-in didn't finish</h1><p>${escapeHtml(text)}</p></body></html>`, status,
  { "cache-control": "no-store" });
}
