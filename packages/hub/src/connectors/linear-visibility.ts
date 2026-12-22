import type { Env } from "../types";
import { connectionCredentials } from "./connection-credentials";
import { connectorCredentialRepository } from "./credentials";
import { ProviderRequestError, providerJson } from "./http";
import type { ConnectorEvent } from "./provider";

const LINEAR_SUBJECTS = new Set(["issue", "comment", "project", "projectUpdate", "cycle"]);

export async function linearEventVisible(
  env: Env, spaceId: string, event: ConnectorEvent,
): Promise<{ credentialVersion: number; grantGeneration: string | null } | undefined> {
  const subject = event.subject;
  if (!subject || !LINEAR_SUBJECTS.has(subject.entity) || !/^[A-Za-z0-9-]{1,64}$/u.test(subject.id)) return undefined;
  const token = (await connectionCredentials(env, spaceId, "linear")).oauthToken;
  const grant = await connectorCredentialRepository(env).resolve({ requestId: crypto.randomUUID(), spaceId, providerId: "linear" });
  if (!token || grant?.status !== "configured" || !grant.oauthGrant || grant.values.oauthToken !== token) return undefined;
  let payload: Record<string, unknown>;
  try {
    payload = await providerJson("https://api.linear.app/graphql", {
      method: "POST", headers: { authorization: `Bearer ${token}` },
      json: { query: `query($id: String!) { ${subject.entity}(id: $id) { id } }`, variables: { id: subject.id } },
    });
  } catch (error) {
    if (error instanceof ProviderRequestError && error.status >= 400 && error.status < 500) return undefined;
    throw error;
  }
  const data = (payload.data ?? {}) as Record<string, { id?: unknown } | null | undefined>;
  return data[subject.entity]?.id === subject.id
    ? { credentialVersion: grant.version, grantGeneration: grant.oauthGrant.grantGeneration } : undefined;
}
