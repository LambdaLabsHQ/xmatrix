import {
  SPACE_CONNECTOR, WEB_PROXY_ROUTES, type AgentRegistrationDetails, type AgentRegistrationSummary,
  type SerializedAppConnectorConnection,
} from "@xmatrix/protocol";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { localSetupMachine } from "@/lib/desktop/rejoin-machine";
import { pageApi, pageChildren } from "@/lib/pages/page-client";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { registrationSpaceCommand } from "./registration-space-command";
import { fetchChannelCatalog, fetchMachineDaemons, removeMachine } from "./workspace-admin-views";

export const resetGroups = ["setup", "work", "apps"] as const;
export const resetParts = { setup: ["agents", "machines"], work: ["flows", "memory"] } as const;
export type ResetGroup = typeof resetGroups[number];
export type ResetScope = { spaceId: string; userId: string; token: string };
export type ResetTarget = { group: ResetGroup; localMachineId?: string; part?: typeof resetParts[keyof typeof resetParts][number]; label: string; identity: string; apply: () => Promise<void> };

// Read only the selected categories. Each operation uses the same scoped,
// authenticated command as its individual control. No bulk authority or retries.
export async function resetTargets({ spaceId, userId, token }: ResetScope, group: ResetGroup): Promise<ResetTarget[]> {
  function target(label: string, key: unknown, apply: ResetTarget["apply"], part?: ResetTarget["part"]): ResetTarget {
    return { group, part, label, identity: JSON.stringify([group, part, spaceId, userId, label, key]), apply };
  }
  if (group === "work") {
    // Always read both lists, including when the first preview had only one kind of work.
    const [{ channels, catalogSync }, { pages }] = await Promise.all([
      fetchChannelCatalog(token, { spaceId }), pageApi.tree(spaceId, token),
    ]);
    if (catalogSync?.complete === false) throw new Error("Incomplete Flow catalog");
    const children = pageChildren(pages);
    // Walk the complete visible tree in reverse breadth order. The page
    // authority refuses to delete a parent if a child still exists.
    const ordered = [...(children.get(null) ?? [])];
    for (const page of ordered) ordered.push(...(children.get(page.pageId) ?? []));
    if (ordered.length !== pages.length) throw new Error("Incomplete page tree");
    const memory = ordered.reverse().filter(page => page.canEdit && !page.governance).map(page =>
      target(page.title, [page.pageId, page.headRevision, page.parentPageId], async () => {
        if (!(await pageApi.remove(spaceId, page.pageId, token)).removed) throw new Error("Page was not removed");
      }, "memory"));
    const flows = channels.filter(channel => channel.spaceId === spaceId && channel.name && channel.metadata?.welcome !== true)
      .map(channel => target(channel.name!, [channel.id, channel.historyHeadSequence, channel.contentAuthority?.contentRevision], async () => {
        await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_deletion(spaceId, channel.id), token,
          method: "POST", body: { name: channel.name, confirmation: "DELETE", acknowledge: true } });
      }, "flows"));
    return [...flows, ...memory];
  }
  if (group === "setup") {
    const bridge = getDesktopBridge();
    const [{ registrations }, daemons, context] = await Promise.all([
      xmatrixApiRequest<{ registrations: AgentRegistrationSummary[] }>({
        url: WEB_PROXY_ROUTES.space_agent_registrations(spaceId), token }),
      fetchMachineDaemons(token),
      bridge?.client === "desktop" && bridge.restartDaemon ? bridge.getContext() : null,
    ]);
    const agents = registrations.filter(row => row.key.spaceId === spaceId && row.key.ownerUserId === userId && row.state === "enabled")
      .map(({ displayName, machineName, key, version }) =>
        target(`${displayName} · ${machineName}`, [key.machineId, key.harness, version], async () => {
          const current = await xmatrixApiRequest<AgentRegistrationDetails>({
            url: WEB_PROXY_ROUTES.space_agent_registration_query(spaceId), token, method: "POST", body: key });
          const body = registrationSpaceCommand(key, current, { kind: "space-disable" });
          await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_agent_registration_command(spaceId), token, method: "POST",
            body: { ...body, commandId: `registration-ui:${crypto.randomUUID()}` } });
        }, "agents"));
    const machines = new Map(daemons.filter(machine => machine.userId === userId && machine.machineId)
      .map(machine => [machine.machineId!, machine]));
    const localId = context && localSetupMachine(context, userId);
    const computers = Array.from(machines, ([id, machine]) => ({
      ...target(machine.machineName ?? machine.name, [id, machine.activeRuns, id === localId],
        () => removeMachine(token, id), "machines"),
      localMachineId: id === localId ? id : undefined,
    }));
    return [...agents, ...computers];
  }
  const { connections } = await xmatrixApiRequest<{ connections: SerializedAppConnectorConnection[] }>({
    url: WEB_PROXY_ROUTES.space_app_connections(spaceId), token });
  return connections.filter(app => app.spaceId === spaceId && app.providerId !== SPACE_CONNECTOR.id)
    .map(app => target(app.providerName || app.providerId, [app.providerId, app.id, app.updatedAt], async () => {
      await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_app_connection(spaceId, app.providerId), token, method: "DELETE" });
    }));
}
