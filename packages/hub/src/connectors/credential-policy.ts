import { getAppConnectorProvider } from "../app-connectors";
import type { Env } from "../types";
import { connectorCredentialRepository, INGRESS_KEY_FIELD, mintConnectorSecret } from "./credentials";

export function credentialPolicy(providerId: string) {
  const manifest = getAppConnectorProvider(providerId);
  if (!manifest || manifest.status !== "available") return undefined;
  const declared = manifest.credentials ?? [];
  const generated = [
    ...declared.filter(f => f.generated && !f.managed).map(f => f.id),
    ...(manifest.events && manifest.events.ingress !== false && !["googlechat", "wecom", "teams"].includes(providerId) ? [INGRESS_KEY_FIELD] : []),
  ];
  const writable = declared.filter(f => !f.generated && !f.managed).map(f => f.id);
  const plain = declared.filter(f => f.plain && !f.generated && !f.managed).map(f => f.id);
  return generated.length || writable.length ? { manifest, generated, writable, plain, allowed: [...writable, ...generated] } : undefined;
}

export type CredentialPolicy = NonNullable<ReturnType<typeof credentialPolicy>>;

export const readConnectorReadback = (env: Env, input: { spaceId: string; policy: CredentialPolicy; actorUserId: string }) =>
  connectorCredentialRepository(env).readGenerated({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: input.policy.manifest.id,
    actorUserId: input.actorUserId, generated: [...input.policy.generated, ...input.policy.plain],
  });

export async function saveConnectorCredentials(
  env: Env,
  input: { spaceId: string; policy: CredentialPolicy; actorUserId: string; fields: Record<string, string | null>; regenerate?: readonly string[] },
) {
  const existing = await readConnectorReadback(env, input), fields = { ...input.fields };
  for (const name of input.policy.generated) {
    if (!existing[name] || input.regenerate?.includes(name)) fields[name] = mintConnectorSecret();
  }
  if (!Object.keys(fields).length) return undefined;
  return connectorCredentialRepository(env).put({
    requestId: crypto.randomUUID(), spaceId: input.spaceId, providerId: input.policy.manifest.id,
    actorUserId: input.actorUserId, fields, policy: { allowed: input.policy.allowed, generated: input.policy.generated }, at: new Date().toISOString(),
  });
}
