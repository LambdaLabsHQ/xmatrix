import {
  SPACE_CONNECTOR, WEB_PROXY_ROUTES, type AgentRegistrationDetails, type AgentRegistrationSummary,
  type SerializedAppConnectorConnection,
} from "@xmatrix/protocol";
import { pageApi, pageChildren } from "@/lib/pages/page-client";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { registrationSpaceCommand } from "./registration-space-command";
import { fetchChannelCatalog, fetchMachineDaemons, removeMachine } from "./workspace-admin-views";

export const resetGroups = ["agents", "machines", "flows", "memory", "apps"] as const;
export type ResetGroup = typeof resetGroups[number];
export type ResetScope = { spaceId: string; userId: string; token: string };
export type ResetTarget = { group: ResetGroup; label: string; identity: string; apply: () => Promise<void> };

// Read only the selected categories. Each operation uses the same scoped,
// authenticated command as its individual control. No bulk authority or retries.
export async function resetTargets({ spaceId, userId, token }: ResetScope, group: ResetGroup): Promise<ResetTarget[]> {
  function target(label: string, key: unknown, apply: ResetTarget["apply"]): ResetTarget {
    return { group, label, identity: JSON.stringify([group, spaceId, userId, label, key]), apply };
  }
  if (group === "memory") {
    const { pages } = await pageApi.tree(spaceId, token);
    const children = pageChildren(pages);
    // Walk the complete visible tree in reverse breadth order. The page
    // authority refuses to delete a parent if a child still exists.
    const ordered = [...(children.get(null) ?? [])];
    for (const page of ordered) ordered.push(...(children.get(page.pageId) ?? []));
    if (ordered.length !== pages.length) throw new Error("Incomplete page tree");
    return ordered.reverse().filter(page => page.canEdit && !page.governance).map(page =>
      target(page.title, [page.pageId, page.headRevision, page.parentPageId], async () => {
        if (!(await pageApi.remove(spaceId, page.pageId, token)).removed) throw new Error("Page was not removed");
      }));
  }
  if (group === "flows") {
    const { channels, catalogSync } = await fetchChannelCatalog(token, { spaceId });
    if (catalogSync?.complete === false) throw new Error("Incomplete Flow catalog");
    return channels.filter(channel => channel.spaceId === spaceId && channel.name && channel.metadata?.welcome !== true)
      .map(channel => target(channel.name!, [channel.id, channel.historyHeadSequence, channel.contentAuthority?.contentRevision], async () => {
        await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_deletion(spaceId, channel.id), token,
          method: "POST", body: { name: channel.name, confirmation: "DELETE", acknowledge: true } });
      }));
  }
  if (group === "agents") {
    const { registrations } = await xmatrixApiRequest<{ registrations: AgentRegistrationSummary[] }>({
      url: WEB_PROXY_ROUTES.space_agent_registrations(spaceId), token });
    return registrations.filter(row => row.key.spaceId === spaceId && row.key.ownerUserId === userId && row.state === "enabled")
      .map(({ displayName, machineName, key, version }) =>
        target(`${displayName} · ${machineName}`, [key.machineId, key.harness, version], async () => {
          const current = await xmatrixApiRequest<AgentRegistrationDetails>({
            url: WEB_PROXY_ROUTES.space_agent_registration_query(spaceId), token, method: "POST", body: key });
          const body = registrationSpaceCommand(key, current, { kind: "space-disable" });
          await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_agent_registration_command(spaceId), token, method: "POST",
            body: { ...body, commandId: `registration-ui:${crypto.randomUUID()}` } });
        }));
  }
  if (group === "machines") {
    const machines = new Map((await fetchMachineDaemons(token)).filter(machine => machine.userId === userId && machine.machineId)
      .map(machine => [machine.machineId!, machine]));
    return Array.from(machines, ([id, machine]) =>
      target(machine.machineName ?? machine.name, [id, machine.activeRuns], () => removeMachine(token, id)));
  }
  const { connections } = await xmatrixApiRequest<{ connections: SerializedAppConnectorConnection[] }>({
    url: WEB_PROXY_ROUTES.space_app_connections(spaceId), token });
  return connections.filter(app => app.spaceId === spaceId && app.providerId !== SPACE_CONNECTOR.id)
    .map(app => target(app.providerName || app.providerId, [app.providerId, app.id, app.updatedAt], async () => {
      await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_app_connection(spaceId, app.providerId), token, method: "DELETE" });
    }));
}
