import { CLIENT_COMPATIBILITY_HEADERS, HUB_ROUTES, deriveHumanConnectionUrl } from "@xmatrix/protocol";
import type { Hono } from "hono";
import {
  APP_SIGN_IN_PROVIDERS,
  CHROME_EXTENSION_ORIGIN,
  appSignInCallback,
  appSignInRedirectUri,
  isAppSignInState,
  isChromeExtensionOrigin,
  isPkceChallenge,
  type AppSignInProvider,
} from "./app-sign-in";
import { InvalidAuthTokenError, hasBetterAuthConfig, readBearerToken } from "./auth";
import { logAuthMetric } from "./auth-observability";
import { SESSION_LABELS } from "./auth-sessions";
import {
  accessTokenSessionAlive,
  betterAuthUserFromCookies,
  createBetterAuthSessionForUser,
  startBetterAuthSocialRedirect,
} from "./better-auth";
import { appOrigin, browserAuthBaseUrl } from "./deployment-origins";
import { escapeHtml } from "./email-delivery";
import { failureResponse } from "./error-contract";
import { getDeviceAuthBroker, hubOrigin, internalClientHeaders, requestFailure } from "./index-shared";
import { NO_STORE, readJsonObject, withHubRoute, type HubContext } from "./route-helpers";
import type { Env } from "./types";

const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
const EXTENSION_CORS = {
  "access-control-allow-origin": CHROME_EXTENSION_ORIGIN,
  "access-control-allow-credentials": "true",
  vary: "Origin",
  ...NO_STORE,
} as const;

async function readBrowserSession(c: HubContext, logMessage: string) {
  try {
    return await betterAuthUserFromCookies(c.env, c.req.header("cookie") ?? null);
  } catch (error) {
    console.error(logMessage, { error: (error as Error).message });
    return null;
  }
}

async function brokerJson<T>(c: HubContext, action: "start" | "answer" | "authorize", body: object): Promise<T | null> {
  const response = await getDeviceAuthBroker(c.env).fetch(new Request(
    new URL(`/internal/app-sign-in/${action}`, c.req.url).toString(),
    { method: "POST", headers: internalClientHeaders(c.req.raw), body: JSON.stringify(body) },
  ));
  return response.ok ? ((await response.json()) as T) : null;
}

function endedPage(c: HubContext, status: 400 | 410 | 503, text: string): Response {
  return c.html(
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
      + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>xMatrix sign-in</title></head>"
      + "<body style=\"font-family:system-ui,sans-serif;background:#f5efe5;color:#2a1c10;padding:40px 24px;max-width:28rem;margin:auto\">"
      + `<h1 style="font-size:1.25rem">Sign-in didn't finish</h1><p>${escapeHtml(text)}</p></body></html>`,
    status,
    NO_STORE,
  );
}

async function completeAppSignInFlow(
  c: HubContext,
  opts: {
    flowId: string;
    signedIn: Awaited<ReturnType<typeof betterAuthUserFromCookies>>;
    routeGroup: string;
    missingStatus: 410 | 503;
    missingText: string;
    successOutcome: string;
    errorCode: string;
  },
): Promise<Response> {
  const user = opts.signedIn?.user;
  const answer = await brokerJson<{ redirectUri: string; state: string; code?: string }>(c, "answer", {
    flowId: opts.flowId, ...(user ? { user } : {}),
  });
  if (!answer) return endedPage(c, opts.missingStatus, opts.missingText);
  const newAccount = opts.signedIn?.createdAt != null && Date.now() - opts.signedIn.createdAt < NEW_ACCOUNT_WINDOW_MS;
  await logAuthMetric({
    routeGroup: opts.routeGroup, status: 302, outcome: answer.code ? opts.successOutcome : opts.errorCode,
    ...(user ? { userId: user.id } : {}),
  });
  return c.redirect(appSignInCallback(
    answer.redirectUri, answer.state, answer.code ? { code: answer.code, newAccount } : { error: opts.errorCode },
  ), 302);
}

export function registerAppSignInRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get(HUB_ROUTES.app_sign_in_start, async (c) => {
    const provider = c.req.query("provider");
    const sessionOnly = c.req.query("session_only") === "1";
    const redirectUri = appSignInRedirectUri(c.req.query("redirect_uri"));
    const challenge = c.req.query("code_challenge");
    const state = c.req.query("state");
    const providerOk = APP_SIGN_IN_PROVIDERS.includes(provider as AppSignInProvider);
    if (providerOk === sessionOnly || !redirectUri || c.req.query("code_challenge_method") !== "S256"
        || !isPkceChallenge(challenge) || !isAppSignInState(state)) {
      return endedPage(c, 400, "This sign-in link isn't valid. Go back to xMatrix and start again.");
    }
    const flowId = await brokerJson<{ flowId: string }>(c, "start", { challenge, redirectUri, state });
    if (!flowId) return endedPage(c, 503, "xMatrix couldn't start the sign-in. Go back and try again.");
    if (sessionOnly) {
      return completeAppSignInFlow(c, {
        flowId: flowId.flowId,
        signedIn: await readBrowserSession(c, "App sign-in could not read the browser session"),
        routeGroup: "app_sign_in_start", missingStatus: 503,
        missingText: "xMatrix couldn't start the sign-in. Go back and try again.",
        successOutcome: "existing_session", errorCode: "sign_in_required",
      });
    }
    const finish = new URL(HUB_ROUTES.app_sign_in_finish, browserAuthBaseUrl(c.env));
    finish.searchParams.set("flow", flowId.flowId);
    const failed = new URL(finish);
    failed.searchParams.set("failed", "1");
    try {
      const { url, cookies } = await startBetterAuthSocialRedirect(c.env, provider as AppSignInProvider, finish.toString(), failed.toString());
      await logAuthMetric({ routeGroup: "app_sign_in_start", status: 302, outcome: provider as string });
      const headers = new Headers({ location: url, ...NO_STORE });
      for (const cookie of cookies) headers.append("set-cookie", cookie);
      return new Response(null, { status: 302, headers });
    } catch (error) {
      console.error("App sign-in could not reach the provider", { error: (error as Error).message });
      return endedPage(c, 503, "xMatrix couldn't open the sign-in page. Go back and try again.");
    }
  });

  app.get(HUB_ROUTES.app_sign_in_finish, async (c) => {
    const refused = c.req.query("failed") === "1" || Boolean(c.req.query("error"));
    return completeAppSignInFlow(c, {
      flowId: c.req.query("flow") ?? "",
      signedIn: refused ? null : await readBrowserSession(c, "App sign-in could not read the provider's session"),
      routeGroup: "app_sign_in_finish", missingStatus: 410,
      missingText: "This sign-in has ended. Go back to xMatrix and start again.",
      successOutcome: "signed_in", errorCode: c.req.query("error") || (refused ? "access_denied" : "no_session"),
    });
  });

  app.post(HUB_ROUTES.app_sign_in_token, async (c) => {
    const response = await getDeviceAuthBroker(c.env).fetch(new Request(
      new URL("/internal/app-sign-in/redeem", c.req.url).toString(),
      { method: "POST", headers: internalClientHeaders(c.req.raw), body: await c.req.text() },
    )).catch((error: unknown) => error);
    if (!(response instanceof Response)) return failureResponse(requestFailure(response));
    if (!response.ok) return new Response(response.body, { status: response.status, headers: response.headers });
    const session = (await response.json()) as Record<string, unknown>;
    const canonicalHub = hubOrigin(c.req.raw, c.env);
    return c.json({ ...session, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub) }, 200, NO_STORE);
  });

  app.options(HUB_ROUTES.extension_sign_in_session, (c) => {
    if (!isChromeExtensionOrigin(c.req.header("origin"))) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        ...EXTENSION_CORS,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": c.req.header("access-control-request-headers")
          || ["content-type", ...Object.values(CLIENT_COMPATIBILITY_HEADERS)].join(", "),
        "access-control-max-age": "86400",
      },
    });
  });

  app.post(HUB_ROUTES.extension_sign_in_session, async (c) => {
    if (!isChromeExtensionOrigin(c.req.header("origin")) || c.req.header(CLIENT_COMPATIBILITY_HEADERS.platform) !== "chrome-extension") {
      await logAuthMetric({ routeGroup: "extension_sign_in_session", status: 403, outcome: "forbidden_origin" });
      return c.json({ error: "Only the xMatrix Chrome extension may use this route" }, 403, NO_STORE);
    }
    const loginUrl = new URL("/login", appOrigin(c.env)).toString();
    const body = (await c.req.json<{ silent?: unknown }>().catch(() => ({}))) as { silent?: unknown };
    if (body.silent === false || !hasBetterAuthConfig(c.env)) return c.json({ signedIn: false, loginUrl }, 200, EXTENSION_CORS);
    try {
      const existing = await betterAuthUserFromCookies(c.env, c.req.header("cookie") ?? null);
      if (!existing?.user) {
        await logAuthMetric({ routeGroup: "extension_sign_in_session", status: 200, outcome: "sign_in_required" });
        return c.json({ signedIn: false, loginUrl }, 200, EXTENSION_CORS);
      }
      const session = await createBetterAuthSessionForUser(c.env, existing.user, SESSION_LABELS.extension);
      const canonicalHub = hubOrigin(c.req.raw, c.env);
      const baseMetric = { status: 200, authProvider: session.authProvider, userId: session.user.id };
      await logAuthMetric({ routeGroup: "extension_sign_in_session", outcome: "existing_session", ...baseMetric });
      await logAuthMetric({ routeGroup: "session_created", outcome: "extension_cookie", ...baseMetric });
      return c.json({
        signedIn: true, token: session.token, refreshToken: session.refreshToken, authProvider: session.authProvider,
        user: session.user, hubUrl: canonicalHub, relayUrl: deriveHumanConnectionUrl(canonicalHub),
      }, 200, EXTENSION_CORS);
    } catch (error) {
      const response = failureResponse(requestFailure(error));
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(EXTENSION_CORS)) headers.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
  });

  app.post(HUB_ROUTES.extension_sign_in_authorize, withHubRoute({
    auth: "human", headers: NO_STORE, errors: (_c, error) => failureResponse(requestFailure(error)),
  }, async ({ c, user: authUser }) => {
    const bearer = readBearerToken(c.req.header("authorization"));
    if (bearer && !(await accessTokenSessionAlive(c.env, bearer))) throw new InvalidAuthTokenError();
    const body = await readJsonObject(c);
    const challenge = typeof body.codeChallenge === "string" ? body.codeChallenge : undefined;
    const state = typeof body.state === "string" ? body.state : undefined;
    if (body.codeChallengeMethod !== "S256" || !isPkceChallenge(challenge) || !isAppSignInState(state)) {
      await logAuthMetric({ routeGroup: "extension_sign_in_authorize", status: 400, outcome: "invalid_request", userId: authUser.id });
      return c.json({ error: "Invalid Chrome extension sign-in parameters" }, 400, NO_STORE);
    }
    const authorized = await brokerJson<{ code: string; state: string }>(c, "authorize", {
      challenge, state, user: authUser, sessionLabel: SESSION_LABELS.extension,
    });
    if (!authorized?.code) return c.json({ error: "xMatrix couldn't finish the extension sign-in. Try again." }, 503, NO_STORE);
    await logAuthMetric({ routeGroup: "extension_sign_in_authorize", status: 200, outcome: "authorized", userId: authUser.id });
    return { code: authorized.code, state: authorized.state };
  }));
}
