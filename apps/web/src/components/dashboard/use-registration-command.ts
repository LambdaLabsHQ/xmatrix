"use client";

import { useMutation } from "@tanstack/react-query";
import { WEB_PROXY_ROUTES, type AgentRegistrationDetails, type SpaceAgentRegistrationKey } from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { registrationEnvironmentCommand, registrationModelGrantCommand, registrationSpaceCommand, type EnvironmentChange,
  type EnvironmentState, type RegistrationChange } from "./registration-space-command";
import { userErrorMessage } from "../../lib/user-facing-error";

/** Stable identity of one registration tuple, for busy flags and React keys. */
export function registrationTupleId(key: SpaceAgentRegistrationKey): string {
  return JSON.stringify([key.spaceId, key.ownerUserId, key.machineId, key.harness]);
}

/** Runs one registration command against the current server state: read the
 * registration, build the command from what was read, then submit it. */
export function useRegistrationCommand(spaceId: string, token: string, onChanged: () => void) {
  // One command at a time: whether it is on its way, for which tuple, and how it ended are read from it.
  const command = useMutation({
    mutationFn: async ({ key, change }: { key: SpaceAgentRegistrationKey; change: RegistrationChange | EnvironmentChange }) => {
      if (change.kind === "disable" || change.kind === "enable" || change.kind === "access") {
        // The owner's switch for this agent on its machine, in every Space.
        const physical = { ownerUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness };
        const current = await xmatrixApiRequest<EnvironmentState>({
          url: WEB_PROXY_ROUTES.agent_environment_query, token, method: "POST", body: physical });
        await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.agent_environment_command, token, method: "POST",
          body: registrationEnvironmentCommand(current, change) });
      } else {
        const current = await xmatrixApiRequest<AgentRegistrationDetails>({
          url: WEB_PROXY_ROUTES.space_agent_registration_query(spaceId), token, method: "POST", body: key });
        const body = registrationSpaceCommand(key, current, change);
        // A model the owner's grant does not list yet is added to it first.
        const grant = change.kind === "configure" ? registrationModelGrantCommand(key, current, change.model) : undefined;
        if (grant) {
          await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_agent_registration_command(spaceId), token, method: "POST",
            body: { ...grant, commandId: `registration-ui:${crypto.randomUUID()}` } });
        }
        await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_agent_registration_command(spaceId), token, method: "POST",
          body: { ...body, commandId: `registration-ui:${crypto.randomUUID()}` } });
      }
    },
    onSuccess: () => onChanged(),
  });
  const pendingId = command.isPending ? registrationTupleId(command.variables.key) : null;
  const done = command.variables?.change.kind ?? "";
  const notice = command.isError
    ? { error: true, text: userErrorMessage(command.error, "Couldn't update the agent") ?? "" }
    : command.isSuccess
      ? { error: false, text: done.endsWith("disable") ? "Disabled." : done.endsWith("enable") ? "Enabled." : "Saved." }
      : null;

  async function run(key: SpaceAgentRegistrationKey, change: RegistrationChange | EnvironmentChange): Promise<boolean> {
    if (command.isPending) return false;
    return command.mutateAsync({ key, change }).then(() => true, () => false);
  }

  return { run, pendingId, notice };
}
