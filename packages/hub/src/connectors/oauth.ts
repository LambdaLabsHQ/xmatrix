import { APP_CONNECTOR_PROVIDER_MANIFESTS, GOOGLE_IDENTITY_SCOPES, trimEnd, type AppConnectorProviderManifest } from "@xmatrix/protocol";
import { oauthStateProviderId, signOAuthState, verifyOAuthStateClaims } from "./oauth-state";
import type { Env } from "../types";
import { metered, type UpstreamMeter } from "../usage-cost-metering";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "./http";
import { vercelEventScopeId, vercelInstallationToken, vercelOAuthFields } from "./vercel-api";
import { pkceChallenge, pkceGrantProof, validPkceClaims, oauthGrantState } from "./oauth-pkce";
import { pagerDutyGrantContext, validatePagerDutyCredentials, validatePagerDutyGrant } from "./pagerduty-oauth";
import { discordCompanyApp, discordGrantContext, isDiscordInstallationGrant, validateDiscordCredentials } from "./discord-oauth";
import type { AppOAuthInstallation } from "@xmatrix/db";
import { isSentryInstallationGrant, refreshSentryInstallation } from "./sentry-installation";
import { cloudflareGrantContext } from "./cloudflare-api";
import { parseCloudflareLogins, serializeCloudflareLogins } from "./cloudflare-logins";
import { composioConnectedAccount, composioConnectUrl, composioUserId } from "./composio";
import { trimmedConnectorEnv } from "./connector-env";
import { allowedStripeAuthorizeUrl, stripeAppSecretsReady, validateStripeGrant } from "./stripe-oauth";
import { attachGoogleGrantValidationDiagnostic, diagnoseGoogleGrantValidation } from "./oauth-grant-failure";

const STATE_TTL_MS = 10 * 60_000, REFRESH_MARGIN_MS = 2 * 60_000;
const validStartTime = (value: unknown): boolean =>
  Number.isSafeInteger(value) && Number(value) <= Date.now() && Number(value) >= Date.now() - STATE_TTL_MS;
export const GOOGLE_PLAY_STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_only";

const GOOGLE_GRANTS: Record<string, { scope: string; name: string }> = {
  google: { scope: "https://www.googleapis.com/auth/drive.file", name: "per-file" },
  googlesearchconsole: { scope: "https://www.googleapis.com/auth/webmasters", name: "Search Console" },
  googleadsense: { scope: "https://www.googleapis.com/auth/adsense.readonly", name: "AdSense" },
  googleadmob: { scope: "https://www.googleapis.com/auth/admob.readonly", name: "AdMob" },
  googlecalendar: { scope: "https://www.googleapis.com/auth/calendar.events", name: "Google Calendar" },
  googleanalytics: { scope: "https://www.googleapis.com/auth/analytics.readonly", name: "Google Analytics" },
  googleads: { scope: "https://www.googleapis.com/auth/adwords", name: "Google Ads" },
  googlebusinessprofile: { scope: "https://www.googleapis.com/auth/business.manage", name: "Business Profile" },
  gcp: { scope: "https://www.googleapis.com/auth/cloud-platform", name: "Google Cloud" },
  googleplay: { scope: "https://www.googleapis.com/auth/androidpublisher", name: "Google Play Console" },
};

const manifestOf = (id: string) => APP_CONNECTOR_PROVIDER_MANIFESTS.find(c => c.id === id);

export function grantFieldsForgottenOnDisconnect(providerId: string): Record<string, null> | undefined {
  const manifest = manifestOf(providerId);
  if (!GOOGLE_GRANTS[providerId] && manifest?.oauth?.flow !== "composio" && manifest?.oauth?.flow !== "stripe-app") return undefined;
  return Object.fromEntries((manifest?.credentials ?? []).filter(f => f.managed).map(f => [f.id, null]));
}

export function googlePlayStorageScopeEnabled(env?: Env): boolean {
  return Boolean(manifestOf("googleplay")?.oauth?.scopes.includes(GOOGLE_PLAY_STORAGE_SCOPE)
    || (env && trimmedConnectorEnv(env, "CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE") === "1"));
}

function validateGoogleGrant(providerId: string, payload: Record<string, unknown>, initial: boolean, expectedScopes?: readonly string[]): void {
  const { scope, name } = GOOGLE_GRANTS[providerId]!;
  const expected = expectedScopes ?? manifestOf(providerId)!.oauth!.scopes;
  const allowed = !initial && providerId === "googleplay" ? [...new Set([...expected, GOOGLE_PLAY_STORAGE_SCOPE])] : expected;
  const required = expected.filter(v => !(GOOGLE_IDENTITY_SCOPES as readonly string[]).includes(v));
  const diagnostic = diagnoseGoogleGrantValidation({
    providerId, initial, primaryScope: scope, payload, allowedScopes: allowed,
    requiredScopes: !initial && providerId === "googleplay" ? required.filter(v => v !== GOOGLE_PLAY_STORAGE_SCOPE) : required,
  });
  if (diagnostic) {
    throw attachGoogleGrantValidationDiagnostic(
      new ProviderRequestError(502, `Google did not confirm an offline, ${name} OAuth grant; reconnect with the requested permission`),
      diagnostic,
    );
  }
}

function validateBitbucketGrant(payload: Record<string, unknown>, initial: boolean): void {
  const seconds = Number(payload.expires_in), scopes = typeof payload.scope === "string" ? payload.scope.split(/\s+/u) : [];
  if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 86_400
    || typeof payload.token_type !== "string" || payload.token_type.toLowerCase() !== "bearer"
    || typeof payload.refresh_token !== "string" || !payload.refresh_token
    || ((initial || payload.scope !== undefined) && (!scopes.includes("account") || !scopes.includes("pullrequest")))) {
    throw new ProviderRequestError(502, "Bitbucket did not confirm an expiring account/pullrequest OAuth grant");
  }
}

export interface OAuthClient {
  manifest: AppConnectorProviderManifest & { oauth: NonNullable<AppConnectorProviderManifest["oauth"]> };
  clientId: string;
  clientSecret: string;
}

export function oauthClient(env: Env, providerId: string, options?: { storageScope?: boolean }): OAuthClient | undefined {
  if (providerId === "sentry" && (trimmedConnectorEnv(env, "CONNECTOR_SENTRY_APP_UUID") || trimmedConnectorEnv(env, "CONNECTOR_SENTRY_APP_SLUG"))) {
    return undefined;
  }
  const manifest = manifestOf(providerId);
  if (!manifest?.oauth || manifest.status !== "available") return undefined;
  if (providerId === "discord" && !discordCompanyApp(env)) return undefined;
  const prefix = `CONNECTOR_${(GOOGLE_GRANTS[manifest.id] ? "google" : manifest.id).toUpperCase()}`;
  const clientId = trimmedConnectorEnv(env, `${prefix}_CLIENT_ID`);
  const clientSecret = trimmedConnectorEnv(env, manifest.oauth.flow === "composio" ? "CONNECTOR_COMPOSIO_API_KEY" : `${prefix}_CLIENT_SECRET`);
  if (!clientId || !clientSecret) return undefined;
  if (manifest.oauth.flow === "stripe-app" && !stripeAppSecretsReady(env)) return undefined;
  const additional: string[] = [
    ...(providerId === "googleplay" && (googlePlayStorageScopeEnabled(env) || options?.storageScope === true) ? [GOOGLE_PLAY_STORAGE_SCOPE] : []),
    ...(providerId === "cloudflare" && trimmedConnectorEnv(env, "CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE") === "1"
      ? ["zone-settings.read", "zone-settings.write"] : []),
  ];
  const effectiveManifest = additional.length
    ? { ...manifest, oauth: { ...manifest.oauth, scopes: [...new Set([...manifest.oauth.scopes, ...additional])] } }
    : manifest;
  return { manifest: effectiveManifest as OAuthClient["manifest"], clientId, clientSecret };
}

export const oauthProviderIds = (env: Env): string[] =>
  APP_CONNECTOR_PROVIDER_MANIFESTS.filter(m => oauthClient(env, m.id)).map(m => m.id);

export const oauthRedirectUri = (hubOrigin: string): string => `${trimEnd(hubOrigin, "/")}/api/connectors/oauth/callback`;

export async function oauthAuthorizeUrl(client: OAuthClient, input: {
  spaceId: string; userId: string; redirectUri: string; now?: number; accountId?: string; meter?: UpstreamMeter;
  authorizeUrl?: string; desktop?: boolean; beta?: boolean; storageScope?: boolean;
  connectionSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string };
}): Promise<string> {
  const { oauth, id } = client.manifest, now = input.now ?? Date.now();
  const claims = {
    providerId: id, spaceId: input.spaceId, userId: input.userId, nonce: crypto.randomUUID(), expiresAt: now + STATE_TTL_MS,
    ...(oauth.pkce || id === "discord" || id === "stripe" ? { clientId: client.clientId, redirectUri: input.redirectUri } : {}),
    ...(id === "discord" || id === "x" || id === "stripe" ? { connectionSnapshot: input.connectionSnapshot } : {}),
    ...(id === "x" && input.accountId ? { accountId: input.accountId } : {}),
    ...(input.desktop ? { d: 1 } : {}), ...(input.beta ? { b: 1 } : {}),
    ...(id === "googleplay" && input.storageScope ? { ss: 1 } : {}),
    ...(id === "discord" || id === "stripe" ? { authorizationStartedAt: now } : {}),
  };
  const state = await signOAuthState(claims, client.clientSecret);
  if (oauth.stateLimit && state.length > oauth.stateLimit) {
    throw new ProviderRequestError(500, `${client.manifest.name} connect state exceeds the provider limit; restart Connect`);
  }
  if (oauth.flow === "composio") {
    const callback = new URL(input.redirectUri);
    callback.searchParams.set("state", state);
    return composioConnectUrl(client, composioUserId(input.spaceId, claims.nonce), callback.toString(), input.meter);
  }
  if (input.authorizeUrl && !allowedStripeAuthorizeUrl(input.authorizeUrl)) {
    throw new ProviderRequestError(404, "One-click connect is not configured for this app");
  }
  const url = new URL(input.authorizeUrl ?? oauth.authorizeUrl);
  url.searchParams.set("state", state);
  if (oauth.flow === "vercel-integration") return url.toString();
  url.searchParams.set("client_id", client.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  if (oauth.flow === "stripe-app") return url.toString();
  url.searchParams.set("response_type", "code");
  if (oauth.scopes.length) url.searchParams.set("scope", oauth.scopes.join(oauth.scopeSeparator ?? " "));
  for (const [k, v] of Object.entries(oauth.extraAuthorizeParams ?? {})) url.searchParams.set(k, v);
  if (oauth.pkce) {
    url.searchParams.set("code_challenge", await pkceChallenge(client, claims));
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

export async function verifyOAuthState(env: Env, state: string): Promise<{
  client: OAuthClient; spaceId: string; userId: string;
  connectionSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string };
  authorizationStartedAt?: number; desktop?: boolean; beta?: boolean;
} | undefined> {
  if (!state || state.length > 4_096) return undefined;
  const providerId = await oauthStateProviderId(state), client = oauthClient(env, providerId);
  if (!client) return undefined;
  const claims = await verifyOAuthStateClaims(state, client.clientSecret), id = client.manifest.id;
  if (!claims || claims.purpose !== undefined || claims.providerId !== id || typeof claims.spaceId !== "string"
    || typeof claims.userId !== "string" || ((client.manifest.oauth.pkce || id === "discord" || id === "stripe") && !validPkceClaims(client, claims))) {
    return undefined;
  }
  const snapshot = claims.connectionSnapshot as { connectionVersion: number; credentialVersion: number; connectionGeneration: string } | undefined;
  if (["discord", "x", "stripe"].includes(id) && (!snapshot || !Number.isSafeInteger(snapshot.connectionVersion) || snapshot.connectionVersion < 1
    || !Number.isSafeInteger(snapshot.credentialVersion) || snapshot.credentialVersion < 0
    || typeof snapshot.connectionGeneration !== "string" || !snapshot.connectionGeneration || snapshot.connectionGeneration.length > 1024)) {
    return undefined;
  }
  if (id === "x" && claims.accountId !== undefined && (typeof claims.accountId !== "string" || !/^[1-9][0-9]{0,19}$/u.test(claims.accountId))) {
    return undefined;
  }
  if (id === "stripe" && !validStartTime(claims.authorizationStartedAt)) return undefined;
  const effectiveClient = id === "googleplay" && claims.ss === 1 ? (oauthClient(env, providerId, { storageScope: true }) ?? client) : client;
  return {
    client: effectiveClient, spaceId: claims.spaceId, userId: claims.userId,
    ...(claims.d === 1 ? { desktop: true } : {}), ...(claims.b === 1 ? { beta: true } : {}),
    ...(["discord", "x", "stripe"].includes(id) ? { connectionSnapshot: snapshot } : {}),
    ...(id === "stripe" ? { authorizationStartedAt: Number(claims.authorizationStartedAt) } : {}),
  };
}

async function tokenRequest(client: OAuthClient, grant: Record<string, string>, meter?: UpstreamMeter): Promise<Record<string, unknown>> {
  const { oauth, id, name } = client.manifest;
  if (oauth.flow === "stripe-app") {
    const { redirect_uri: _redirect, ...stripeGrant } = grant;
    const payload = await providerJson(oauth.tokenUrl, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(`${client.clientSecret}:`)}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(stripeGrant), describeError: () => "Stripe OAuth token request failed",
    }).catch(error => {
      if (error instanceof ProviderRequestError) {
        throw new ProviderRequestError(error.status, "Stripe token exchange failed", error.failureKind, error.retryAfterMs, error.providerErrorCode);
      }
      throw error;
    });
    if (typeof payload.access_token !== "string" || !payload.access_token) throw new ProviderRequestError(400, "Stripe did not issue a token");
    return payload;
  }
  if (oauth.flow === "vercel-integration") {
    const { grant_type: _drop, ...rest } = grant;
    grant = rest;
  }
  const basic = oauth.clientAuth === "basic";
  const body: Record<string, string> = { ...grant, ...(basic ? {} : { client_id: client.clientId, client_secret: client.clientSecret }) };
  const headers: Record<string, string> = basic ? { authorization: `Basic ${btoa(`${client.clientId}:${client.clientSecret}`)}` } : {};
  const describeError = GOOGLE_GRANTS[id] ? (payload: Record<string, unknown>): string => {
    const label = GOOGLE_GRANTS[id]!.name;
    if (payload.error === "invalid_grant") {
      return payload.error_subtype === "invalid_rapt"
        ? `${label} session requires reauthentication (invalid_grant, invalid_rapt); reconnect this app`
        : `${label} authorization expired or was revoked (invalid_grant); reconnect this app`;
    }
    return payload.error === "invalid_client" ? `${label} OAuth application credentials were rejected; a Space admin must check the company app configuration`
      : `${label} OAuth token request failed`;
  } : undefined;
  const exchange = () => oauth.tokenRequest === "json"
    ? providerJson(oauth.tokenUrl, { method: "POST", headers, json: body, describeError })
    : providerJson(oauth.tokenUrl, {
      method: "POST", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), describeError,
    });
  const redacting = ["pagerduty", "discord", "x"].includes(id);
  const payload = await (id === "x" ? metered(meter, "x", "oauth_token", exchange) : exchange()).catch(error => {
    if (redacting && error instanceof ProviderRequestError) throw new ProviderRequestError(error.status, `${name} token exchange failed (${error.status})`);
    throw error;
  });
  if (payload.ok === false || typeof payload.access_token !== "string" || !payload.access_token) {
    throw new ProviderRequestError(400, `${name} did not issue a token${redacting ? "" : `: ${String(payload.error ?? "unknown")}`}`);
  }
  return payload;
}

export function oauthTokenFields(client: OAuthClient, payload: Record<string, unknown>, now = Date.now()): Record<string, string | null> {
  const fields: Record<string, string | null> = { [client.manifest.oauth.tokenField]: String(payload.access_token) };
  const managed = (id: string) => client.manifest.credentials?.some(f => f.id === id && f.managed);
  if (managed("oauthRefreshToken")) {
    fields.oauthRefreshToken = typeof payload.refresh_token === "string" && payload.refresh_token ? payload.refresh_token : null;
  }
  if (managed("oauthExpiresAt")) {
    const seconds = Number(payload.expires_in);
    fields.oauthExpiresAt = Number.isFinite(seconds) && seconds > 0 ? String(now + seconds * 1_000) : null;
  }
  if (client.manifest.id === "pagerduty") {
    validatePagerDutyGrant(payload);
    fields.oauthScopes = String(payload.scope);
  }
  if ((client.manifest.id === "googlesearchconsole" || client.manifest.id === "googleplay") && typeof payload.scope === "string") {
    fields.oauthScopes = payload.scope;
  }
  return fields;
}

async function providerContext(client: OAuthClient, token: string): Promise<Record<string, string>> {
  if (client.manifest.id === "sentry") {
    const res = await providerJson("https://sentry.io/api/0/organizations/", { headers: { authorization: `Bearer ${token}` } });
    const list = Array.isArray(res.items) ? res.items as Record<string, unknown>[] : [];
    return list.length === 1 && typeof list[0]!.slug === "string" ? { organization: list[0]!.slug } : {};
  }
  if (client.manifest.id === "jira") {
    const res = await providerJson("https://api.atlassian.com/oauth/token/accessible-resources", { headers: { authorization: `Bearer ${token}` } });
    const site = (Array.isArray(res.items) ? res.items as Record<string, unknown>[] : [])[0];
    return site && typeof site.id === "string" ? { cloudId: site.id, ...(typeof site.url === "string" ? { siteUrl: site.url } : {}) } : {};
  }
  return client.manifest.id === "cloudflare" ? cloudflareGrantContext(token) : {};
}

export async function exchangeOAuthGrant(
  client: OAuthClient, code: string, redirectUri: string, state?: string, meter?: UpstreamMeter,
): Promise<{ fields: Record<string, string | null>; installation?: AppOAuthInstallation }> {
  const { id, oauth } = client.manifest;
  if (oauth.flow === "composio") {
    const claims = state && state.length <= 4_096 ? await verifyOAuthStateClaims(state, client.clientSecret) : undefined;
    if (!claims || claims.providerId !== id || typeof claims.spaceId !== "string" || typeof claims.nonce !== "string") {
      throw new ProviderRequestError(400, "Invalid or expired connect request; restart Connect");
    }
    return { fields: { [oauth.tokenField]: await composioConnectedAccount(client, composioUserId(claims.spaceId, claims.nonce), meter) } };
  }
  let discordStartedAt: string | undefined;
  if (id === "discord") {
    if (!code || code.length > 4096 || /\s/u.test(code)) throw new ProviderRequestError(400, "Invalid Discord authorization code");
    const claims = await oauthGrantState(client, state, redirectUri);
    if (!validStartTime(claims.authorizationStartedAt)) throw new ProviderRequestError(400, "Restart Discord Connect");
    discordStartedAt = new Date(Number(claims.authorizationStartedAt)).toISOString();
  }
  const proof = oauth.pkce ? await pkceGrantProof(client, state, redirectUri) : undefined;
  const grantReq = { grant_type: "authorization_code", code, redirect_uri: redirectUri, ...(proof ? { code_verifier: proof } : {}) };
  const payload = await tokenRequest(client, grantReq, meter);
  if (oauth.flow === "stripe-app") {
    const account = validateStripeGrant(payload);
    return {
      fields: { ...oauthTokenFields(client, payload), stripeUserId: account },
      installation: { appClientId: client.clientId, installationId: account },
    };
  }
  if (GOOGLE_GRANTS[id]) validateGoogleGrant(id, payload, true, oauth.scopes);
  if (id === "bitbucket") validateBitbucketGrant(payload, true);
  const fields = oauthTokenFields(client, payload);
  const vercelFields = oauth.flow === "vercel-integration" ? await vercelOAuthFields(client, payload) : {};
  let installationId: unknown;
  if (id === "slack") {
    if (payload.is_enterprise_install === true) throw new ProviderRequestError(400, "Connect a Slack workspace");
    installationId = payload.team && typeof payload.team === "object" ? (payload.team as Record<string, unknown>).id : undefined;
  } else if (id === "linear") {
    const result = await providerJson("https://api.linear.app/graphql", {
      method: "POST", headers: { authorization: `Bearer ${String(payload.access_token)}` }, json: { query: "query { organization { id } }" },
    });
    if (Array.isArray(result.errors) && result.errors.length) throw new ProviderRequestError(400, "Linear did not confirm the OAuth workspace");
    installationId = (result.data as { organization?: { id?: unknown } } | undefined)?.organization?.id;
  }
  const routed = id === "slack" || id === "linear";
  if (routed && (typeof installationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(installationId))) {
    throw new ProviderRequestError(400, "Provider did not confirm the OAuth workspace");
  }
  const discordContext = id === "discord" ? await discordGrantContext(client.clientId, payload) : undefined;
  const installation: AppOAuthInstallation | undefined = id === "vercel"
    ? {
      appClientId: client.clientId, installationId: vercelFields.oauthConfigurationId!,
      eventScopeId: vercelEventScopeId(vercelFields.oauthTeamId, vercelFields.oauthUserId)!,
    }
    : discordContext
      ? {
        appClientId: client.clientId, installationId: discordContext.oauthGuildId,
        eventScopeId: discordContext.oauthUserId, discordAuthorizedAt: discordStartedAt!,
      }
      : routed ? { appClientId: client.clientId, installationId: installationId as string } : undefined;
  return {
    fields: {
      ...fields, ...await providerContext(client, String(payload.access_token)),
      ...(id === "pagerduty" ? await pagerDutyGrantContext(client.clientId, payload) : {}),
      ...(id === "discord" ? { ...discordContext, botToken: null } : {}), ...vercelFields,
    },
    ...(installation ? { installation } : {}),
  };
}

async function refreshCloudflareLogins(env: Env, stored: string, now: number): Promise<Record<string, string | null> | undefined> {
  const logins = parseCloudflareLogins(stored), due = logins.filter(l => l.expiresAt - now <= REFRESH_MARGIN_MS), client = oauthClient(env, "cloudflare");
  if (!due.length || !client) return undefined;
  let changed = false;
  const next = [];
  for (const login of logins) {
    const payload = due.includes(login)
      ? await tokenRequest(client, { grant_type: "refresh_token", refresh_token: login.refreshToken }).catch(() => undefined)
      : undefined;
    if (!payload) {
      next.push(login);
      continue;
    }
    const seconds = Number(payload.expires_in);
    next.push({
      ...login, accessToken: String(payload.access_token),
      refreshToken: typeof payload.refresh_token === "string" && payload.refresh_token ? payload.refresh_token : login.refreshToken,
      expiresAt: Number.isFinite(seconds) && seconds > 0 ? now + seconds * 1_000 : now + 3_600_000,
    });
    changed = true;
  }
  return changed ? { logins: serializeCloudflareLogins(next) } : undefined;
}

const COMPLETE_GRANT_LABELS: Readonly<Record<string, string>> = {
  gcp: "Google Cloud", googleads: "Google Ads", googlecalendar: "Google Calendar",
  googleplay: "Google Play Console", bitbucket: "Bitbucket", stripe: "Stripe",
};

export async function refreshOAuthFields(
  env: Env, providerId: string, values: Readonly<Record<string, string>>, now = Date.now(), options: { unauthorized?: boolean } = {},
): Promise<Record<string, string | null> | undefined> {
  if (providerId === "sentry" && isSentryInstallationGrant(values)) return refreshSentryInstallation(env, values, now, options.unauthorized === true);
  if (providerId === "cloudflare" && values.logins) return refreshCloudflareLogins(env, values.logins, now);
  if (providerId === "vercel" && values.oauthConfigurationId) {
    const client = oauthClient(env, "vercel");
    if (!client) throw new ProviderRequestError(503, "The xMatrix Vercel integration is not configured on this Hub");
    return vercelInstallationToken(client, values, now, options.unauthorized === true);
  }
  const expiresAt = Number(values.oauthExpiresAt);
  if (providerId === "discord" && isDiscordInstallationGrant(values)) {
    const configured = discordCompanyApp(env);
    if (!configured) throw new ProviderRequestError(503, "Discord company application is unavailable; reconnect");
    validateDiscordCredentials(values, configured.clientId);
  }
  if (providerId === "pagerduty" && values.oauthToken) {
    validatePagerDutyCredentials(values);
    const configured = oauthClient(env, providerId);
    if (!configured || configured.clientId !== values.oauthClientId) {
      throw new ProviderRequestError(503, "PagerDuty OAuth application changed or is unavailable; reconnect");
    }
  }
  const completeLabel = COMPLETE_GRANT_LABELS[providerId];
  if (completeLabel && values.oauthToken && (!values.oauthRefreshToken || !Number.isSafeInteger(expiresAt) || expiresAt <= 0
    || (providerId === "stripe" && !values.stripeUserId))) {
    throw new ConnectorRemedy(401, `${completeLabel} OAuth requires a complete expiring grant; reconnect`, { kind: "reconnect" });
  }
  const afterNotionUnauthorized = providerId === "notion" && options.unauthorized === true;
  if (!values.oauthRefreshToken || (!afterNotionUnauthorized && (!Number.isFinite(expiresAt) || expiresAt - now > REFRESH_MARGIN_MS))) return undefined;
  const client = oauthClient(env, providerId);
  if (!client) {
    if (providerId === "bitbucket") throw new ProviderRequestError(503, "Bitbucket OAuth consumer is unavailable for refresh");
    if (providerId === "stripe") throw new ConnectorRemedy(503, "Stripe OAuth application is unavailable for refresh; reconnect", { kind: "reconnect" });
    if (providerId === "sentry") throw new ProviderRequestError(503, "Sentry user OAuth is unavailable for refresh; reconnect");
    if (completeLabel) throw new ProviderRequestError(503, `${completeLabel} OAuth application is unavailable for refresh; reconnect`);
    return undefined;
  }
  const payload = await tokenRequest(client, { grant_type: "refresh_token", refresh_token: values.oauthRefreshToken });
  if (GOOGLE_GRANTS[providerId]) validateGoogleGrant(providerId, payload, false, client.manifest.oauth.scopes);
  if (providerId === "bitbucket") validateBitbucketGrant(payload, false);
  if (providerId === "stripe") validateStripeGrant(payload, values.stripeUserId);
  if (providerId === "notion" && (typeof payload.refresh_token !== "string" || !payload.refresh_token)) {
    throw new ProviderRequestError(502, "Notion did not return its rotated refresh token");
  }
  const fields = oauthTokenFields(client, payload, now);
  if (providerId === "discord") Object.assign(fields, await discordGrantContext(client.clientId, payload, values));
  if (providerId === "pagerduty") Object.assign(fields, await pagerDutyGrantContext(client.clientId, payload, values));
  if (fields.oauthRefreshToken === null) delete fields.oauthRefreshToken;
  return fields;
}
