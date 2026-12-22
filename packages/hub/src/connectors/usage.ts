import { APP_CONNECTOR_PROVIDER_MANIFESTS, appResultRetentionDays, appResultRetentionNotice } from "@xmatrix/protocol";
import { listAppConnections } from "../apps";
import { nornConnectorEventSpecs } from "../norn-libraries";
import { getChannel } from "../space-reads";
import type { Env } from "../types";
import { record } from "./record";
import { connectorActionCatalog } from "./action-catalog";
import { connectorProvider } from "./registry";

export interface ConnectorUsage {
  provider: string;
  name: string;
  actions: Array<{ command: string; effect: "read" | "write"; via: "call" | "send"; description: string }>;
  events?: Array<{ kind: string; fields: Array<{ name: string; type: string; required: boolean }> }>;
}

export async function connectorUsage(env: Env, caller: { ownerUserId: string; channelId: string }): Promise<ConnectorUsage[]> {
  const { channel } = await getChannel(env, { channelId: caller.channelId, principal: { kind: "user", id: caller.ownerUserId } });
  const spaceId = record(channel).spaceId;
  if (typeof spaceId !== "string" || !spaceId) throw new Error("The Run's Channel has no Space");
  const listed = await listAppConnections(env, { spaceId, channelId: caller.channelId, actorUserId: caller.ownerUserId });
  return usageOf(new Set(listed.map(record).flatMap(c => (c.status === "configured" && typeof c.providerId === "string" ? [c.providerId] : []))));
}

export function usageOf(connected: ReadonlySet<string>): ConnectorUsage[] {
  return APP_CONNECTOR_PROVIDER_MANIFESTS.filter(m => connected.has(m.id)).flatMap(manifest => {
    const executable = connectorActionCatalog(manifest.id, connectorProvider(manifest.id)?.actions);
    const retention = appResultRetentionNotice(manifest.id), privateDays = Math.min(30, appResultRetentionDays(manifest.id) ?? 30);
    const actions = manifest.actions.flatMap(action => {
      if (!action.effect) return [];
      const executor = executable.get(action.id)?.executor;
      const callable = Boolean(executor) && (action.effect === "read" || executor!.callerOnly === true);
      const suffix = executor?.callerOnly
        ? " Run xmatrix call (caller-only; masked in Channel)."
        : callable
          ? ` Run xmatrix call (--private masks Channel output; Human owner in the Web for ${privateDays} days).`
          : action.effect === "read" ? " It runs only as a Channel message (write it inside `⟦say⟧ … ⟦/say⟧`); xmatrix call cannot run it." : "";
      return [{
        command: `@${manifest.id}:${action.id}:${action.usage ?? "<target> <text>"}`,
        effect: action.effect,
        via: callable ? "call" as const : "send" as const,
        description: `${action.description}${suffix}${retention ? ` ${retention}` : ""}`,
      }];
    });
    const events = nornConnectorEventSpecs(manifest.id).map(spec => ({
      kind: spec.kind,
      fields: spec.fields.map(f => ({ name: f.name, type: f.type, required: f.required ?? true })),
    }));
    return actions.length ? [{ provider: manifest.id, name: manifest.name, actions, ...(events.length ? { events } : {}) }] : [];
  });
}
