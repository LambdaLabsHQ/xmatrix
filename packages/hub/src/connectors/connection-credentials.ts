import { AppControlError, SLACK_WORKSPACE_TAKEN } from "@xmatrix/db";
import { getAppConnectorProvider } from "../app-connectors";
import type { Env } from "../types";
import { connectorCredentialRepository } from "./credentials";
import { verifyNotion } from "./actions/notion";
import { ProviderRequestError } from "./http";
import { oauthClient, refreshOAuthFields } from "./oauth";
import { isSentryInstallationGrant, verifySentryInstallation } from "./sentry-installation";

const STRICT_REFRESH = new Set([
  "google", "googlecalendar", "googlesearchconsole", "googleadsense", "googleadmob",
  "googleanalytics", "googleads", "googlebusinessprofile", "gcp", "googleplay",
  "bitbucket", "pagerduty", "sentry", "discord", "stripe", "vercel",
]);

function grantVerifier(providerId: string, credentials: Readonly<Record<string, string>>) {
  if (providerId === "notion" && credentials.oauthRefreshToken) return verifyNotion;
  if (providerId === "sentry" && isSentryInstallationGrant(credentials)) return verifySentryInstallation;
  return undefined;
}

export const connectionCredentials = async (env: Env, spaceId: string, providerId: string): Promise<Record<string, string>> =>
  (await connectionCredentialGrant(env, spaceId, providerId)).values;

export function credentialRenewal(env: Env, spaceId: string, providerId: string, version: number) {
  const allowed = (getAppConnectorProvider(providerId)?.credentials ?? []).map(f => f.id);
  let expected = version;
  return async (fields: Readonly<Record<string, string>>): Promise<void> => {
    await connectorCredentialRepository(env).put({
      requestId: crypto.randomUUID(), spaceId, providerId, actorUserId: "hub:provider-renewal",
      fields: { ...fields }, policy: { allowed }, at: new Date().toISOString(), asHub: true, expectedVersion: expected,
    });
    expected += 1;
  };
}

export async function connectionCredentialGrant(env: Env, spaceId: string, providerId: string): Promise<{ values: Record<string, string>; version: number }> {
  const repository = connectorCredentialRepository(env);
  const resolved = await repository.resolve({ requestId: crypto.randomUUID(), spaceId, providerId });
  if (resolved?.oauthGrant?.workspaceShared) {
    throw new AppControlError(SLACK_WORKSPACE_TAKEN, 409,
      "This Slack workspace is also connected to another xMatrix Space; disconnect it in one of them");
  }
  const credentials: Record<string, string> = { ...resolved?.values };
  let version = resolved?.version ?? 0;
  const verify = grantVerifier(providerId, credentials);
  let refreshed = await refreshOAuthFields(env, providerId, credentials).catch(error => {
    if (verify || STRICT_REFRESH.has(providerId)) throw error;
    return undefined;
  });
  const persist = async (fields: Record<string, string | null>) => {
    await repository.put({
      requestId: crypto.randomUUID(), spaceId, providerId, actorUserId: "hub:oauth-refresh", fields,
      policy: { allowed: (getAppConnectorProvider(providerId)?.credentials ?? []).map(f => f.id) },
      at: new Date().toISOString(), asHub: true, expectedVersion: version,
    });
    version += 1;
    for (const [name, value] of Object.entries(fields)) {
      if (value === null) delete credentials[name];
      else credentials[name] = value;
    }
  };
  if (refreshed) await persist(refreshed);
  if (verify) {
    try { await verify(credentials); }
    catch (error) {
      if (refreshed || !(error instanceof ProviderRequestError) || error.status !== 401) throw error;
      refreshed = await refreshOAuthFields(env, providerId, credentials, Date.now(), { unauthorized: true });
      if (!refreshed) throw error;
      await persist(refreshed);
      await verify(credentials);
    }
  }
  if (getAppConnectorProvider(providerId)?.oauth?.flow === "composio") {
    credentials.composioApiKey = oauthClient(env, providerId)?.clientSecret ?? "";
  }
  return { values: credentials, version };
}
