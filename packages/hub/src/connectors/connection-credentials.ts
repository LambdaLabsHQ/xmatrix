import { AppControlError, SLACK_WORKSPACE_TAKEN } from "@xmatrix/db";
import { getAppConnectorProvider } from "../app-connectors";
import type { Env } from "../types";
import { connectorCredentialRepository } from "./credentials";
import { verifyNotion } from "./actions/notion";
import { ProviderRequestError } from "./http";
import { oauthClient, refreshOAuthFields } from "./oauth";
import { isSentryInstallationGrant, verifySentryInstallation } from "./sentry-installation";

/**
 * Grants whose saved token can be lost while still unexpired: Notion revokes on reauthorization, and a
 * Sentry installation keeps one token, so a concurrent or lost refresh leaves the saved one deleted.
 */
function grantVerifier(providerId: string, credentials: Readonly<Record<string, string>>):
  ((values: Readonly<Record<string, string>>) => Promise<void>) | undefined {
  if (providerId === "notion" && credentials.oauthRefreshToken) return verifyNotion;
  if (providerId === "sentry" && isSentryInstallationGrant(credentials)) return verifySentryInstallation;
}

/** Refresh and verify Notion OAuth and Sentry installations before any action, without replaying writes. */
export async function connectionCredentials(env: Env, spaceId: string, providerId: string):
  Promise<Record<string, string>> {
  return (await connectionCredentialGrant(env, spaceId, providerId)).values;
}

/**
 * The Hub's own write of values a provider renewed during an action (a web
 * session's rotated cookies, a number read from the provider): it applies only
 * to the credentials the action read, so a Space admin's newer save is never
 * overwritten, and each save moves the version the next one expects.
 */
export function credentialRenewal(env: Env, spaceId: string, providerId: string, version: number) {
  const allowed = (getAppConnectorProvider(providerId)?.credentials ?? []).map((field) => field.id);
  let expected = version;
  return async (fields: Readonly<Record<string, string>>): Promise<void> => {
    await connectorCredentialRepository(env).put({ requestId: crypto.randomUUID(), spaceId, providerId,
      actorUserId: "hub:provider-renewal", fields: { ...fields }, policy: { allowed },
      at: new Date().toISOString(), asHub: true, expectedVersion: expected });
    expected += 1;
  };
}

/** The connection's values and the credential version they stand at, after any refresh this call saved. */
export async function connectionCredentialGrant(env: Env, spaceId: string, providerId: string):
  Promise<{ values: Record<string, string>; version: number }> {
  const repository = connectorCredentialRepository(env);
  const resolved = await repository.resolve({ requestId: crypto.randomUUID(), spaceId, providerId });
  // A Slack workspace speaks for one Space: while bindings made before that
  // rule share one, neither Space acts with its bot. The connection and its
  // encrypted grant stay until an administrator disconnects one of them.
  if (resolved?.oauthGrant?.workspaceShared) {
    throw new AppControlError(SLACK_WORKSPACE_TAKEN, 409,
      "This Slack workspace is also connected to another xMatrix Space; disconnect it in one of them");
  }
  const credentials: Record<string, string> = { ...resolved?.values };
  /* A Hub write must name the version it read; each one it makes moves it on by one. */
  let version = resolved?.version ?? 0;
  const verify = grantVerifier(providerId, credentials);
  let refreshed = await refreshOAuthFields(env, providerId, credentials).catch(error => {
    if (verify || ["google", "googlecalendar", "googlesearchconsole", "googleadsense", "googleadmob", "googleanalytics", "googleads", "googlebusinessprofile", "gcp", "googleplay", "bitbucket", "pagerduty", "sentry", "discord", "stripe", "vercel"].includes(providerId)) throw error;
    return undefined;
  });
  const persist = async (fields: Record<string, string | null>) => {
    const manifest = getAppConnectorProvider(providerId);
    await repository.put({ requestId: crypto.randomUUID(), spaceId, providerId, actorUserId: "hub:oauth-refresh",
      fields, policy: { allowed: (manifest?.credentials ?? []).map((field) => field.id) },
      at: new Date().toISOString(), asHub: true, expectedVersion: version });
    version += 1;
    for (const [name, value] of Object.entries(fields)) {
      if (value === null) delete credentials[name];
      else credentials[name] = value;
    }
  };
  // Save a complete rotated pair before another provider call can time out.
  if (refreshed) await persist(refreshed);
  if (verify) {
    try {
      await verify(credentials);
    } catch (error) {
      // Only an authenticated read's 401 warrants one rotation. Writes are never retried.
      if (refreshed || !(error instanceof ProviderRequestError) || error.status !== 401) throw error;
      refreshed = await refreshOAuthFields(env, providerId, credentials, Date.now(), { unauthorized: true });
      if (!refreshed) throw error;
      await persist(refreshed);
      await verify(credentials);
    }
  }
  /* A Composio connection stores only its account id; the project key stays a Hub secret, read per call. */
  if (getAppConnectorProvider(providerId)?.oauth?.flow === "composio") {
    credentials.composioApiKey = oauthClient(env, providerId)?.clientSecret ?? "";
  }
  return { values: credentials, version };
}
