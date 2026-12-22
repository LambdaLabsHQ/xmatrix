import { dingtalkNativeCompany } from "./connectors/dingtalk-native";
import { teamsNativeApp } from "./connectors/teams-native";
import { telegramNativeApp } from "./connectors/telegram-native";
import { wecomNativeSuite } from "./connectors/wecom-suite";
import { sentryInstallationClient } from "./connectors/sentry-installation";
import { feishuNativeApp } from "./connectors/feishu-native";
import { googleChatNativeApp } from "./connectors/googlechat-native";
import type { Hono } from "hono";
import { HUB_ROUTES, appViewAddress } from "@xmatrix/protocol";
import { checkAppConnection } from "./app-connection-check";
import { getAppConnectorProvider } from "./app-connectors";
import { connectorCredentialRepository, INGRESS_KEY_FIELD, mintConnectorSecret } from "./connectors/credentials";
import { ProviderRequestError } from "./connectors/http";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, oauthProviderIds, oauthRedirectUri,
  verifyOAuthState } from "./connectors/oauth";
import { reportConnectorOAuthCallbackFailure } from "./connectors/oauth-grant-failure";
import { stripeAuthorizeEndpoint, stripeConnectOffered } from "./connectors/stripe-oauth";
import { appOrigin, appOrigins } from "./deployment-origins";
import { vercelCompletionUrl } from "./connectors/vercel-api";
import { connectorHubOrigin, requireAuth, requireHumanAuth, jsonErrors } from "./index-shared";
import { ControlError, SLACK_WORKSPACE_TAKEN } from "@xmatrix/db";
import { getAppConnection, upsertAppConnection } from "./apps";
import type { Env } from "./types";
import { addConnectedMailbox } from "./connectors/gmail-mailboxes";
import { connectStripeAccount } from "./connectors/stripe-accounts";
import { connectCloudflareLogin } from "./connectors/cloudflare-api";
import { upstreamMeter } from "./usage-cost-metering";
import { gmailPollCallback } from "./connectors/gmail-poll-oauth";
import { completeGitHubConnectAuthorization, isGitHubConnectState } from "./github-connect-authorization";
import { confirmGitHubInstallations, linkGitHubInstallation } from "./index-routes-auth-space-management";
import { notionImportReturnUrl, verifyNotionImportOAuthState } from "./notion-migration-oauth";

/*
 * One-click OAuth routes (docs/design/connector-platform.md §3.2): which
 * providers have it, starting it for a Space, the provider's callback, and
 * the signed-in completion. Completion stores the tokens as the admin who
 * started it and only for that admin, so the credential store's owner/admin
 * check still decides.
 */

/** The Web a connect returns to: the beta app when it started there, else the stable one. */
function returnOrigin(env: Env, verified: { beta?: boolean }): string {
  return verified.beta && env.APP_BETA_URL?.trim() ? appOrigins(env)[1]! : appOrigin(env);
}

function appsRedirect(env: Env, verified: { spaceId: string; beta?: boolean }, providerId: string,
  outcome: "connected" | "failed" | "elsewhere"): string {
  return new URL(appViewAddress(verified.spaceId, "apps", providerId, { oauth: outcome }), returnOrigin(env, verified)).toString();
}

/** The provider's callback parameters the app passes back to finish a connect. */
const COMPLETION_QUERY_KEYS = ["state", "code", "configurationId", "teamId", "next"] as const;

type VerifiedOAuthState = NonNullable<Awaited<ReturnType<typeof verifyOAuthState>>>;

/** Exchanges the grant, stores and checks the credential; answers where the browser goes next. */
async function completeOAuthConnect(env: Env, request: Request, verified: VerifiedOAuthState, state: string,
  input: { code?: string; configurationId?: string; teamId?: string; next?: string }): Promise<string> {
  const providerId = verified.client.manifest.id;
  /* Composio returns no code: the account is found from the signed state alone. */
  if (!input.code && verified.client.manifest.oauth.flow !== "composio") return appsRedirect(env, verified, providerId, "failed");
  const repository = connectorCredentialRepository(env);
  const canReplay = Boolean(verified.nonce && typeof repository.readOAuthCompletionReplay === "function");
  const readReplay = async (): Promise<{ redirect: string } | null> => {
    if (!canReplay) {
      await repository.authorizeAdmin({ requestId: crypto.randomUUID(),
        spaceId: verified.spaceId, actorUserId: verified.userId });
      return null;
    }
    return repository.readOAuthCompletionReplay({ requestId: crypto.randomUUID(),
      spaceId: verified.spaceId, providerId, actorUserId: verified.userId, nonce: verified.nonce! });
  };
  const recordReplay = async (redirect: string): Promise<void> => {
    if (!verified.nonce || typeof repository.recordOAuthCompletionReplay !== "function") return;
    await repository.recordOAuthCompletionReplay({ requestId: crypto.randomUUID(),
      spaceId: verified.spaceId, providerId, actorUserId: verified.userId, nonce: verified.nonce,
      redirect, at: new Date().toISOString() }).catch((replayError: unknown) => {
      console.warn("Connector OAuth completion replay write failed", providerId,
        replayError instanceof Error ? replayError.message : "unknown");
    });
  };
  try {
    // Signed state identifies the initiator; current Space authority still
    // decides whether that person may exchange a grant now. When the same
    // signed state nonce already completed, return its recorded outcome instead
    // of re-submitting a consumed one-use code to the provider.
    const prior = await readReplay();
    if (prior) return prior.redirect;
    if (providerId === "discord") {
      const current = await repository.installationSnapshot({ requestId: crypto.randomUUID(),
        spaceId: verified.spaceId, providerId: "discord", actorUserId: verified.userId });
      const original = verified.connectionSnapshot;
      if (!original || current.connectionVersion !== original.connectionVersion || current.credentialVersion !== original.credentialVersion ||
          current.connectionGeneration !== original.connectionGeneration) throw new Error("Discord connection changed before installation");
    }
    const meter = upstreamMeter(env, { spaceId: verified.spaceId, connector: providerId, action: "connect" });
    const grant = await exchangeOAuthGrant(verified.client, input.code ?? "", oauthRedirectUri(connectorHubOrigin(env, request)), state, meter);
    if (providerId === "stripe") {
      if (!verified.connectionSnapshot || verified.authorizationStartedAt === undefined) throw new Error("Restart Stripe Connect");
      await connectStripeAccount(env, { spaceId: verified.spaceId, actorUserId: verified.userId, fields: grant.fields,
        appClientId: verified.client.clientId, authorizedAt: verified.authorizationStartedAt, snapshot: verified.connectionSnapshot });
      const redirect = appsRedirect(env, verified, providerId, "connected");
      await recordReplay(redirect);
      return redirect;
    }
    /* A Cloudflare Connect adds one login to the connection's list. */
    if (providerId === "cloudflare") {
      const stored = await repository.resolveForAdmin({ requestId: crypto.randomUUID(),
        spaceId: verified.spaceId, providerId, actorUserId: verified.userId });
      grant.fields = await connectCloudflareLogin(stored?.values ?? {}, grant.fields, verified.userId);
    }
    /* A Gmail Connect adds one mailbox to the connection's list. */
    if (providerId === "gmail") grant.fields = await addConnectedMailbox(env, { spaceId: verified.spaceId,
      actorUserId: verified.userId, account: String(grant.fields.mailboxes ?? "") });
    const integration = verified.client.manifest.oauth.flow === "vercel-integration";
    const completion = integration ? vercelCompletionUrl({ configurationId: input.configurationId,
      teamId: input.teamId, next: input.next }, grant.fields) : undefined;
    if (integration && !completion) return appsRedirect(env, verified, providerId, "failed");
    /* The row comes first because credentials are stored on it; it is not
       Connected until the check below has used the token. */
    if (providerId !== "discord") {
      await upsertAppConnection(env, { commandId: `connector-oauth:${crypto.randomUUID()}`, spaceId: verified.spaceId,
        providerId, actorUserId: verified.userId, body: { status: "disconnected", ...(providerId === "gmail" ? { initializeOnly: true } : {}) } });
    }
    const manifest = getAppConnectorProvider(providerId)!;
    const generated = [...(manifest.credentials ?? []).filter(field => field.generated && !field.managed)
      .map(field => field.id), ...(manifest.events && manifest.events.ingress !== false ? [INGRESS_KEY_FIELD] : [])];
    await repository.put({ requestId: crypto.randomUUID(), spaceId: verified.spaceId,
      providerId, actorUserId: verified.userId, fields: grant.fields, oauthInstallation: grant.installation,
      ...(providerId === "discord" ? { expectedInstallationSnapshot: verified.connectionSnapshot } : {}),
      initialize: Object.fromEntries(generated.map(name => [name, mintConnectorSecret()])),
      policy: { allowed: [...(manifest.credentials ?? []).map((field) => field.id), ...generated] },
      at: new Date().toISOString() });
    const checked = await checkAppConnection(env, { spaceId: verified.spaceId, providerId,
      userId: verified.userId, commandId: `connector-oauth-check:${crypto.randomUUID()}` });
    if ((checked as { ok?: unknown }).ok !== true) return appsRedirect(env, verified, providerId, "failed");
    const redirect = completion ?? appsRedirect(env, verified, providerId, "connected");
    await recordReplay(redirect);
    return redirect;
  } catch (error) {
    // The workspace is another Space's (claimSlackWorkspace): say so, rather than that Connect failed.
    if (error instanceof ControlError && error.code === SLACK_WORKSPACE_TAKEN) {
      const redirect = appsRedirect(env, verified, providerId, "elsewhere");
      await recordReplay(redirect);
      return redirect;
    }
    // A concurrent duplicate callback with the same signed state nonce can lose
    // the race at the provider token endpoint (`400 invalid_grant`) while the
    // winning request is still persisting credentials and running connection
    // checks before recording the completed redirect. Re-check briefly before
    // treating it as a genuine failure.
    if (canReplay && error instanceof ProviderRequestError && error.status === 400 && error.providerErrorCode === "invalid_grant") {
      for (const waitMs of [0, 120, 250, 450]) {
        if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
        const concurrent = await readReplay().catch(() => null);
        if (concurrent) return concurrent.redirect;
      }
    }
    reportConnectorOAuthCallbackFailure(providerId, error);
    return appsRedirect(env, verified, providerId, "failed");
  }
}

export function registerConnectorOAuthRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/connectors/oauth/providers", (c) => jsonErrors(c, async () => {
    requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const spaceId = c.req.query("spaceId");
    const providers = oauthProviderIds(c.env).filter((id) => id !== "stripe" || stripeConnectOffered(c.env, spaceId));
    return c.json({ providers: [...providers, ...(sentryInstallationClient(c.env) ? ["sentry"] : [])],
      nativeProviders: [...(teamsNativeApp(c.env) ? ["teams"] : []), ...(googleChatNativeApp(c.env) ? ["googlechat"] : []), ...(await feishuNativeApp(c.env) ? ["feishu"] : []), ...(await telegramNativeApp(c.env) ? ["telegram"] : []), ...(await wecomNativeSuite(c.env) ? ["wecom"] : []), ...(await dingtalkNativeCompany(c.env) ? ["dingtalk"] : [])] }, 200, { "cache-control": "private, no-store" });
  }));

  app.post("/api/spaces/:spaceId/app-connections/:providerId/oauth/start", (c) => jsonErrors(c, async () => {
    const authenticated = await requireAuth(c.req.raw, c.env);
    if (authenticated.agentRun) return c.json({ error: "Connecting an app requires a Space admin" }, 403);
    const user = requireHumanAuth(authenticated);
    const spaceId = c.req.param("spaceId"), providerId = c.req.param("providerId");
    const repository = connectorCredentialRepository(c.env);
    // Prove target-Space authority before signing state or creating a hosted
    // account. A person's admin role in another Space grants nothing here.
    await repository.authorizeAdmin({ requestId: crypto.randomUUID(), spaceId, actorUserId: user.id });
    if (providerId === "sentry") {
      const native = sentryInstallationClient(c.env);
      if (native) {
        return c.json({ url: `https://sentry.io/sentry-apps/${encodeURIComponent(native.appSlug)}/external-install/` },
          200, { "cache-control": "private, no-store" });
      }
    }
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const storageScope = providerId === "googleplay" && body?.storageScope === true;
    const client = oauthClient(c.env, providerId, { storageScope });
    if (!client) return c.json({ error: "One-click connect is not configured for this app" }, 404);
    const stripeAuthorizeUrl = providerId === "stripe" ? stripeAuthorizeEndpoint(c.env, spaceId) : undefined;
    if (providerId === "stripe" && !stripeAuthorizeUrl) {
      return c.json({ error: "One-click connect is not configured for this app" }, 404);
    }
    let connectionSnapshot;
    if (["discord", "stripe"].includes(client.manifest.id)) {
      const providerId = client.manifest.id as "discord" | "stripe";
      const existing = await getAppConnection(c.env, { connectionId: `${spaceId}:${providerId}`, actorUserId: user.id })
        .catch((error: unknown) => { if (error instanceof ControlError && error.status === 404) return null; throw error; });
      if (!existing) {
        await upsertAppConnection(c.env, { commandId: `connector-discord-start:${crypto.randomUUID()}`, spaceId,
          providerId, actorUserId: user.id, body: { status: "disconnected" } });
      }
      connectionSnapshot = await repository.installationSnapshot({ requestId: crypto.randomUUID(), spaceId,
        providerId, actorUserId: user.id });
    }
    return c.json({ url: await oauthAuthorizeUrl(client, { spaceId, userId: user.id, connectionSnapshot,
      desktop: body?.returnTo === "desktop",
      // Started on the beta Web: the callback returns there, not to the stable app.
      beta: typeof body?.returnOrigin === "string" && appOrigins(c.env).slice(1).includes(body.returnOrigin),
      ...(storageScope ? { storageScope: true } : {}),
      ...(stripeAuthorizeUrl ? { authorizeUrl: stripeAuthorizeUrl } : {}),
      redirectUri: oauthRedirectUri(connectorHubOrigin(c.env, c.req.raw)),
      meter: upstreamMeter(c.env, { spaceId, connector: client.manifest.id, action: "connect" }) }) },
    200, { "cache-control": "private, no-store" });
  }));

  // The provider's redirect carries no xMatrix session (the app signs in with
  // bearer tokens), so nothing is exchanged here: the signed-in app finishes it.
  app.get("/api/connectors/oauth/callback", async (c) => {
    const notification=await gmailPollCallback(c.env,c.req.raw).catch(()=>undefined);
    if(notification)return notification;
    const state = c.req.query("state") ?? "";
    const notionImport = state ? await verifyNotionImportOAuthState(c.env, state) : undefined;
    if (notionImport) {
      const code = c.req.query("code")?.trim();
      const oauthError = c.req.query("error")?.trim();
      if (oauthError || !code) {
        return c.redirect(notionImportReturnUrl(c.env, notionImport, "cancelled"), 302);
      }
      const url = new URL("/connect/oauth", returnOrigin(c.env, notionImport));
      url.searchParams.set("flow", "notion-import");
      url.searchParams.set("state", state);
      url.searchParams.set("code", code);
      if (notionImport.desktop) url.searchParams.set("via", "desktop");
      return c.redirect(url.toString(), 302);
    }
    const verified = state ? await verifyOAuthState(c.env, state) : undefined;
    if (!verified) return c.json({ error: "Invalid or expired connect request" }, 400);
    const url = new URL("/connect/oauth", returnOrigin(c.env, verified));
    for (const key of COMPLETION_QUERY_KEYS) {
      const value = c.req.query(key);
      if (value !== undefined) url.searchParams.set(key, value);
    }
    // Started in the desktop app: the browser page hands the grant back to the app, whose sign-in finishes it.
    if (verified.desktop) url.searchParams.set("via", "desktop");
    return c.redirect(url.toString(), 302);
  });

  /*
   * Exchanges the grant only for the admin who started it. Without this check
   * anyone could send their own connect link to another person, whose
   * approval would store that person's provider account in the sender's Space.
   */
  app.post(HUB_ROUTES.connector_oauth_complete, (c) => jsonErrors(c, async () => {
    const authenticated = await requireAuth(c.req.raw, c.env);
    if (authenticated.agentRun) return c.json({ error: "Connecting an app requires a Space admin" }, 403);
    const user = requireHumanAuth(authenticated);
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    const field = (key: string) => typeof body?.[key] === "string" ? body[key] as string : undefined;
    const state = field("state") ?? "";
    if (isGitHubConnectState(state)) {
      const url = new URL(c.req.url);
      url.searchParams.set("state", state);
      url.searchParams.set("code", field("code") ?? "");
      const response = await completeGitHubConnectAuthorization(c.env, new Request(url),
        { link: (spaceId, userId, installationId, githubUserId) =>
          linkGitHubInstallation(c.env, spaceId, userId, installationId, githubUserId),
        confirm: (spaceId, userId, githubUserId, installationIds) =>
          confirmGitHubInstallations(c.env, spaceId, userId, githubUserId, installationIds) },
        { userId: user.id, authorizeSpace: (spaceId, actorUserId) => connectorCredentialRepository(c.env)
          .authorizeAdmin({ requestId: crypto.randomUUID(), spaceId, actorUserId }) });
      return c.json({ redirect: response.headers.get("location") }, 200, { "cache-control": "private, no-store" });
    }
    const verified = state ? await verifyOAuthState(c.env, state) : undefined;
    if (!verified) return c.json({ error: "Invalid or expired connect request" }, 400);
    if (verified.userId !== user.id) {
      return c.json({ error: "This connect request was started by someone else" }, 403);
    }
    return c.json({ redirect: await completeOAuthConnect(c.env, c.req.raw, verified, state, {
      code: field("code"), configurationId: field("configurationId"), teamId: field("teamId"), next: field("next"),
    }) }, 200, { "cache-control": "private, no-store" });
  }));
}
