import {
  oauth_additional_scopes, oauth_build_authorize_claims, oauth_build_authorize_params, oauth_build_token_fields,
  oauth_check_token_payload, oauth_describe_google_token_error, oauth_extract_provider_context, oauth_google_grant_info,
  oauth_plan_refresh_check, oauth_shared_client_prefix, oauth_should_forget_on_disconnect,
  oauth_validate_bitbucket_grant, oauth_validate_routed_installation, oauth_validate_verified_state_claims,
} from "#mbt/connectors_core";
import type { AppOAuthInstallation } from "@xmatrix/db";
import { APP_CONNECTOR_PROVIDER_MANIFESTS, GOOGLE_IDENTITY_SCOPES, trimEnd, type AppConnectorProviderManifest } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import type { Env } from "../types";
import { metered, type UpstreamMeter } from "../usage-cost-metering";
import { cloudflareGrantContext } from "./cloudflare-api";
import { parseCloudflareLogins, serializeCloudflareLogins } from "./cloudflare-logins";
import { composioConnectedAccount, composioConnectUrl, composioUserId } from "./composio";
import { trimmedConnectorEnv } from "./connector-env";
import { discordCompanyApp, discordGrantContext, isDiscordInstallationGrant, validateDiscordCredentials } from "./discord-oauth";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "./http";
import { attachGoogleGrantValidationDiagnostic, diagnoseGoogleGrantValidation } from "./oauth-grant-failure";
import { oauthGrantState, pkceChallenge, pkceGrantProof, validPkceClaims } from "./oauth-pkce";
import { oauthStateProviderId, signOAuthState, verifyOAuthStateClaims } from "./oauth-state";
import { pagerDutyGrantContext, validatePagerDutyCredentials, validatePagerDutyGrant } from "./pagerduty-oauth";
import { isSentryInstallationGrant, refreshSentryInstallation } from "./sentry-installation";
import { allowedStripeAuthorizeUrl, stripeAppSecretsReady, validateStripeGrant } from "./stripe-oauth";
import { vercelEventScopeId, vercelInstallationToken, vercelOAuthFields } from "./vercel-api";

const STATE_TTL_MS = 10 * 60_000, REFRESH_MARGIN_MS = 2 * 60_000;
export const GOOGLE_PLAY_STORAGE_SCOPE = "https://www.googleapis.com/auth/devstorage.read_only";

export function grantFieldsForgottenOnDisconnect(providerId: string): Record<string, null> | undefined {
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find((c) => c.id === providerId);
  if (!oauth_should_forget_on_disconnect(providerId, manifest?.oauth?.flow ?? "")) return undefined;
  return Object.fromEntries((manifest?.credentials ?? []).filter((f) => f.managed).map((f) => [f.id, null]));
}

export function googlePlayStorageScopeEnabled(env?: Env): boolean {
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find((c) => c.id === "googleplay");
  return Boolean(manifest?.oauth?.scopes.includes(GOOGLE_PLAY_STORAGE_SCOPE) || (env && trimmedConnectorEnv(env, "CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE") === "1"));
}

function validateGoogleGrant(providerId: string, payload: Record<string, unknown>, initial: boolean, expectedScopes?: readonly string[]): void {
  const info = oauth_google_grant_info(providerId);
  if (!info.ok) return;
  const { scope, name } = JSON.parse(info.payload_json) as { scope: string; name: string };
  const expected = expectedScopes ?? APP_CONNECTOR_PROVIDER_MANIFESTS.find(c => c.id === providerId)!.oauth!.scopes;
  const allowed = !initial && providerId === "googleplay" ? [...new Set([...expected, GOOGLE_PLAY_STORAGE_SCOPE])] : expected;
  const required = expected.filter(v => !(GOOGLE_IDENTITY_SCOPES as readonly string[]).includes(v));
  const diagnostic = diagnoseGoogleGrantValidation({
    providerId, initial, primaryScope: scope, payload, allowedScopes: allowed,
    requiredScopes: !initial && providerId === "googleplay" ? required.filter(v => v !== GOOGLE_PLAY_STORAGE_SCOPE) : required,
  });
  if (diagnostic) throw attachGoogleGrantValidationDiagnostic(new ProviderRequestError(502, `Google did not confirm an offline, ${name} OAuth grant; reconnect with the requested permission`), diagnostic);
}

function validateBitbucketGrant(payload: Record<string, unknown>, initial: boolean): void {
  const res = oauth_validate_bitbucket_grant(shieldJson(payload).json, initial);
  if (!res.ok) throw new ProviderRequestError(res.status, res.error);
}

export interface OAuthClient {
  manifest: AppConnectorProviderManifest & { oauth: NonNullable<AppConnectorProviderManifest["oauth"]> };
  clientId: string;
  clientSecret: string;
}

export function oauthClient(env: Env, providerId: string, options?: { storageScope?: boolean }): OAuthClient | undefined {
  if (providerId === "sentry" && (trimmedConnectorEnv(env, "CONNECTOR_SENTRY_APP_UUID") || trimmedConnectorEnv(env, "CONNECTOR_SENTRY_APP_SLUG"))) return undefined;
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find((c) => c.id === providerId);
  if (!manifest?.oauth || manifest.status !== "available") return undefined;
  if (providerId === "discord" && !discordCompanyApp(env)) return undefined;
  const prefix = oauth_shared_client_prefix(manifest.id);
  const clientId = trimmedConnectorEnv(env, `${prefix}_CLIENT_ID`);
  const clientSecret = trimmedConnectorEnv(env, manifest.oauth.flow === "composio" ? "CONNECTOR_COMPOSIO_API_KEY" : `${prefix}_CLIENT_SECRET`);
  if (!clientId || !clientSecret || (manifest.oauth.flow === "stripe-app" && !stripeAppSecretsReady(env))) return undefined;
  const additional = oauth_additional_scopes(providerId, googlePlayStorageScopeEnabled(env) || options?.storageScope === true, trimmedConnectorEnv(env, "CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE") === "1");
  const effectiveManifest = additional.length ? { ...manifest, oauth: { ...manifest.oauth, scopes: [...new Set([...manifest.oauth.scopes, ...additional])] } } : manifest;
  return { manifest: effectiveManifest as OAuthClient["manifest"], clientId, clientSecret };
}

export function oauthProviderIds(env: Env): string[] {
  return APP_CONNECTOR_PROVIDER_MANIFESTS.filter((m) => oauthClient(env, m.id)).map((m) => m.id);
}

export function oauthRedirectUri(hubOrigin: string): string { return `${trimEnd(hubOrigin, "/")}/api/connectors/oauth/callback`; }

export async function oauthAuthorizeUrl(client: OAuthClient, input: { spaceId: string; userId: string;
  redirectUri: string; now?: number; accountId?: string; meter?: UpstreamMeter; authorizeUrl?: string;
  desktop?: boolean; beta?: boolean; storageScope?: boolean;
  connectionSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string } }): Promise<string> {
  const { oauth } = client.manifest, now = input.now ?? Date.now(), nonce = crypto.randomUUID();
  const claims = JSON.parse(oauth_build_authorize_claims(shieldJson({
    providerId: client.manifest.id, spaceId: input.spaceId, userId: input.userId, nonce, now,
    pkce: Boolean(oauth.pkce), clientId: client.clientId, redirectUri: input.redirectUri,
    connectionSnapshot: input.connectionSnapshot, accountId: input.accountId ?? "",
    desktop: Boolean(input.desktop), beta: Boolean(input.beta), storageScope: Boolean(input.storageScope),
  }).json)) as Record<string, unknown>;
  const state = await signOAuthState(claims, client.clientSecret);
  if (oauth.stateLimit && state.length > oauth.stateLimit) throw new ProviderRequestError(500, `${client.manifest.name} connect state exceeds the provider limit; restart Connect`);
  if (oauth.flow === "composio") {
    const callback = new URL(input.redirectUri);
    callback.searchParams.set("state", state);
    return composioConnectUrl(client, composioUserId(input.spaceId, nonce), callback.toString(), input.meter);
  }
  if (input.authorizeUrl && !allowedStripeAuthorizeUrl(input.authorizeUrl)) throw new ProviderRequestError(404, "One-click connect is not configured for this app");
  const url = new URL(input.authorizeUrl ?? oauth.authorizeUrl);
  const codeChallenge = oauth.pkce && oauth.flow !== "vercel-integration" && oauth.flow !== "stripe-app"
    ? await pkceChallenge(client, claims as Parameters<typeof pkceChallenge>[1]) : "";
  const params = JSON.parse(oauth_build_authorize_params(shieldJson({
    flow: oauth.flow ?? "", state, clientId: client.clientId, redirectUri: input.redirectUri,
    scopes: oauth.scopes, scopeSeparator: oauth.scopeSeparator ?? " ", extraAuthorizeParams: oauth.extraAuthorizeParams ?? {}, codeChallenge,
  }).json)) as [string, string][];
  for (const [k, v] of params) url.searchParams.set(k, v);
  return url.toString();
}

export async function verifyOAuthState(env: Env, state: string):
  Promise<{ client: OAuthClient; spaceId: string; userId: string; nonce?: string; connectionSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string }; authorizationStartedAt?: number; desktop?: boolean; beta?: boolean } | undefined> {
  if (!state || state.length > 4_096) return undefined;
  const providerId = await oauthStateProviderId(state);
  const client = oauthClient(env, providerId);
  if (!client) return undefined;
  const claims = await verifyOAuthStateClaims(state, client.clientSecret);
  if (!claims || ((client.manifest.oauth.pkce || ["discord", "stripe"].includes(client.manifest.id)) && !validPkceClaims(client, claims))) return undefined;
  const checked = oauth_validate_verified_state_claims(shieldJson({ providerId: client.manifest.id, now: Date.now(), claims }).json);
  if (!checked.ok) return undefined;
  const p = JSON.parse(checked.payload_json) as {
    spaceId: string; userId: string; desktop: boolean; beta: boolean; storageScope: boolean;
    connectionSnapshot?: { connectionVersion: number; credentialVersion: number; connectionGeneration: string }; authorizationStartedAt?: number;
  };
  const nonce = typeof claims.nonce === "string" && claims.nonce.length > 0 && claims.nonce.length <= 128 ? claims.nonce : undefined;
  return {
    client: p.storageScope ? (oauthClient(env, providerId, { storageScope: true }) ?? client) : client,
    spaceId: p.spaceId, userId: p.userId,
    ...(nonce ? { nonce } : {}),
    ...(p.desktop ? { desktop: true } : {}), ...(p.beta ? { beta: true } : {}),
    ...(p.connectionSnapshot ? { connectionSnapshot: p.connectionSnapshot } : {}),
    ...(p.authorizationStartedAt !== undefined ? { authorizationStartedAt: p.authorizationStartedAt } : {}),
  };
}

async function tokenRequest(client: OAuthClient, grant: Record<string, string>, meter?: UpstreamMeter): Promise<Record<string, unknown>> {
  const { oauth } = client.manifest;
  if (oauth.flow === "stripe-app") {
    const { redirect_uri: _redirect, ...stripeGrant } = grant;
    const payload = await providerJson(oauth.tokenUrl, { method: "POST",
      headers: { authorization: `Basic ${btoa(`${client.clientSecret}:`)}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(stripeGrant), describeError: () => "Stripe OAuth token request failed" }).catch(error => {
      if (error instanceof ProviderRequestError) throw new ProviderRequestError(error.status, "Stripe token exchange failed", error.failureKind, error.retryAfterMs, error.providerErrorCode);
      throw error;
    });
    if (typeof payload.access_token !== "string" || !payload.access_token) throw new ProviderRequestError(400, "Stripe did not issue a token");
    return payload;
  }
  if (oauth.flow === "vercel-integration") { const { grant_type: _gt, ...rest } = grant; grant = rest; }
  const body: Record<string, string> = { ...grant, ...(oauth.clientAuth === "basic" ? {} : { client_id: client.clientId, client_secret: client.clientSecret }) };
  const headers: Record<string, string> = oauth.clientAuth === "basic" ? { authorization: `Basic ${btoa(`${client.clientId}:${client.clientSecret}`)}` } : {};
  const describeError = oauth_google_grant_info(client.manifest.id).ok ? (p: Record<string, unknown>) => oauth_describe_google_token_error(client.manifest.id, shieldJson(p).json) : undefined;
  const exchange = () => oauth.tokenRequest === "json"
    ? providerJson(oauth.tokenUrl, { method: "POST", headers, json: body, describeError })
    : providerJson(oauth.tokenUrl, { method: "POST", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), describeError });
  const payload = await (client.manifest.id === "x" ? metered(meter, "x", "oauth_token", exchange) : exchange()).catch(error => {
    if (["pagerduty", "discord", "x"].includes(client.manifest.id) && error instanceof ProviderRequestError) {
      throw new ProviderRequestError(
        error.status,
        `${client.manifest.name} token exchange failed (${error.status})`,
        error.failureKind,
        error.retryAfterMs,
        error.providerErrorCode,
      );
    }
    throw error;
  });
  const checked = oauth_check_token_payload(client.manifest.id, client.manifest.name, shieldJson(payload).json);
  if (!checked.ok) throw new ProviderRequestError(checked.status, checked.error);
  return payload;
}

export function oauthTokenFields(client: OAuthClient, payload: Record<string, unknown>, now = Date.now()): Record<string, string | null> {
  if (client.manifest.id === "pagerduty") validatePagerDutyGrant(payload);
  const managed = (id: string) => Boolean(client.manifest.credentials?.some((f) => f.id === id && f.managed));
  const { json, shielded } = shieldJson({
    providerId: client.manifest.id, tokenField: client.manifest.oauth.tokenField,
    managedRefresh: managed("oauthRefreshToken"), managedExpires: managed("oauthExpiresAt"), now, payload,
  });
  return unshieldValue(JSON.parse(oauth_build_token_fields(json).payload_json) as Record<string, string | null>, shielded);
}

async function providerContext(client: OAuthClient, token: string): Promise<Record<string, string>> {
  if (client.manifest.id === "sentry" || client.manifest.id === "jira") {
    const url = client.manifest.id === "sentry" ? "https://sentry.io/api/0/organizations/" : "https://api.atlassian.com/oauth/token/accessible-resources";
    const res = await providerJson(url, { headers: { authorization: `Bearer ${token}` } });
    return JSON.parse(oauth_extract_provider_context(client.manifest.id, shieldJson(res).json)) as Record<string, string>;
  }
  return client.manifest.id === "cloudflare" ? cloudflareGrantContext(token) : {};
}

export async function exchangeOAuthGrant(client: OAuthClient, code: string, redirectUri: string, state?: string,
  meter?: UpstreamMeter): Promise<{ fields: Record<string, string | null>; installation?: AppOAuthInstallation }> {
  if (client.manifest.oauth.flow === "composio") {
    const claims = state && state.length <= 4_096 ? await verifyOAuthStateClaims(state, client.clientSecret) : undefined;
    if (!claims || claims.providerId !== client.manifest.id || typeof claims.spaceId !== "string" || typeof claims.nonce !== "string") {
      throw new ProviderRequestError(400, "Invalid or expired connect request; restart Connect");
    }
    return { fields: { [client.manifest.oauth.tokenField]: await composioConnectedAccount(client, composioUserId(claims.spaceId, claims.nonce), meter) } };
  }
  let discordStartedAt: string | undefined;
  if (client.manifest.id === "discord") {
    if (!code || code.length > 4096 || /\s/u.test(code)) throw new ProviderRequestError(400, "Invalid Discord authorization code");
    const claims = await oauthGrantState(client, state, redirectUri);
    if (!Number.isSafeInteger(claims.authorizationStartedAt) || Number(claims.authorizationStartedAt) > Date.now() || Number(claims.authorizationStartedAt) < Date.now() - STATE_TTL_MS) {
      throw new ProviderRequestError(400, "Restart Discord Connect");
    }
    discordStartedAt = new Date(Number(claims.authorizationStartedAt)).toISOString();
  }
  const proof = client.manifest.oauth.pkce ? await pkceGrantProof(client, state, redirectUri) : undefined;
  const payload = await tokenRequest(client, { grant_type: "authorization_code", code, redirect_uri: redirectUri, ...(proof ? { code_verifier: proof } : {}) }, meter);
  if (client.manifest.oauth.flow === "stripe-app") {
    const account = validateStripeGrant(payload);
    return { fields: { ...oauthTokenFields(client, payload), stripeUserId: account }, installation: { appClientId: client.clientId, installationId: account } };
  }
  validateGoogleGrant(client.manifest.id, payload, true, client.manifest.oauth.scopes);
  if (client.manifest.id === "bitbucket") validateBitbucketGrant(payload, true);
  const fields = oauthTokenFields(client, payload);
  const vercelFields = client.manifest.oauth.flow === "vercel-integration" ? await vercelOAuthFields(client, payload) : {};
  let routedInstallId: string | undefined;
  if (client.manifest.id === "slack" || client.manifest.id === "linear") {
    const source = client.manifest.id === "linear"
      ? await providerJson("https://api.linear.app/graphql", { method: "POST", headers: { authorization: `Bearer ${String(payload.access_token)}` }, json: { query: "query { organization { id } }" } })
      : payload;
    const checked = oauth_validate_routed_installation(client.manifest.id, shieldJson(source).json);
    if (!checked.ok) throw new ProviderRequestError(checked.status, checked.error);
    routedInstallId = checked.payload_json;
  }
  const discordContext = client.manifest.id === "discord" ? await discordGrantContext(client.clientId, payload) : undefined;
  return {
    fields: {
      ...fields, ...await providerContext(client, String(payload.access_token)),
      ...(client.manifest.id === "pagerduty" ? await pagerDutyGrantContext(client.clientId, payload) : {}),
      ...(client.manifest.id === "discord" ? { ...discordContext, botToken: null } : {}), ...vercelFields,
    },
    ...(client.manifest.id === "vercel" ? { installation: { appClientId: client.clientId, installationId: vercelFields.oauthConfigurationId!, eventScopeId: vercelEventScopeId(vercelFields.oauthTeamId, vercelFields.oauthUserId)! } } : {}),
    ...(discordContext ? { installation: { appClientId: client.clientId, installationId: discordContext.oauthGuildId, eventScopeId: discordContext.oauthUserId, discordAuthorizedAt: discordStartedAt! } } : {}),
    ...(routedInstallId ? { installation: { appClientId: client.clientId, installationId: routedInstallId } } : {}),
  };
}

async function refreshCloudflareLogins(env: Env, stored: string, now: number): Promise<Record<string, string | null> | undefined> {
  const logins = parseCloudflareLogins(stored), due = logins.filter((l) => l.expiresAt - now <= REFRESH_MARGIN_MS), client = oauthClient(env, "cloudflare");
  if (!due.length || !client) return undefined;
  let changed = false;
  const next = [];
  for (const login of logins) {
    const payload = due.includes(login) ? await tokenRequest(client, { grant_type: "refresh_token", refresh_token: login.refreshToken }).catch(() => undefined) : undefined;
    if (!payload) { next.push(login); continue; }
    const seconds = Number(payload.expires_in);
    next.push({ ...login, accessToken: String(payload.access_token), refreshToken: typeof payload.refresh_token === "string" && payload.refresh_token ? payload.refresh_token : login.refreshToken,
      expiresAt: Number.isFinite(seconds) && seconds > 0 ? now + seconds * 1_000 : now + 3_600_000 });
    changed = true;
  }
  return changed ? { logins: serializeCloudflareLogins(next) } : undefined;
}

export async function refreshOAuthFields(env: Env, providerId: string, values: Readonly<Record<string, string>>,
  now = Date.now(), options: { unauthorized?: boolean } = {}): Promise<Record<string, string | null> | undefined> {
  if (providerId === "sentry" && isSentryInstallationGrant(values)) return refreshSentryInstallation(env, values, now, options.unauthorized === true);
  if (providerId === "cloudflare" && values.logins) return refreshCloudflareLogins(env, values.logins, now);
  if (providerId === "vercel" && values.oauthConfigurationId) {
    const client = oauthClient(env, "vercel");
    if (!client) throw new ProviderRequestError(503, "The xMatrix Vercel integration is not configured on this Hub");
    return vercelInstallationToken(client, values, now, options.unauthorized === true);
  }
  if (providerId === "discord" && isDiscordInstallationGrant(values)) {
    const configured = discordCompanyApp(env);
    if (!configured) throw new ProviderRequestError(503, "Discord company application is unavailable; reconnect");
    validateDiscordCredentials(values, configured.clientId);
  }
  if (providerId === "pagerduty" && values.oauthToken) {
    validatePagerDutyCredentials(values);
    const configured = oauthClient(env, providerId);
    if (!configured || configured.clientId !== values.oauthClientId) throw new ProviderRequestError(503, "PagerDuty OAuth application changed or is unavailable; reconnect");
  }
  const client = oauthClient(env, providerId);
  const check = oauth_plan_refresh_check(shieldJson({ providerId, values, now, unauthorized: options.unauthorized === true, hasClient: Boolean(client) }).json);
  if (!check.ok) {
    if (check.code === "remedy_reconnect") throw new ConnectorRemedy(check.status, check.error, { kind: "reconnect" });
    throw new ProviderRequestError(check.status, check.error);
  }
  const plan = JSON.parse(check.payload_json) as { action: "skip" | "refresh"; refreshToken?: string };
  if (plan.action === "skip" || !client) return undefined;
  const payload = await tokenRequest(client, { grant_type: "refresh_token", refresh_token: plan.refreshToken! });
  validateGoogleGrant(providerId, payload, false, client.manifest.oauth.scopes);
  if (providerId === "bitbucket") validateBitbucketGrant(payload, false);
  if (providerId === "stripe") validateStripeGrant(payload, values.stripeUserId);
  if (providerId === "notion" && (typeof payload.refresh_token !== "string" || !payload.refresh_token)) throw new ProviderRequestError(502, "Notion did not return its rotated refresh token");
  const fields = oauthTokenFields(client, payload, now);
  if (providerId === "discord") Object.assign(fields, await discordGrantContext(client.clientId, payload, values));
  if (providerId === "pagerduty") Object.assign(fields, await pagerDutyGrantContext(client.clientId, payload, values));
  if (fields.oauthRefreshToken === null) delete fields.oauthRefreshToken;
  return fields;
}
