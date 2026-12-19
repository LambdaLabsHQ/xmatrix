import {
  parseSpaceAgentConfiguration,
  parseSpaceAgentRegistrationKey,
  parseStoredAgentRegistrationEnvironment,
  refusedAgentHarness,
  type SpaceAgentRegistrationKey,
} from "@xmatrix/protocol";
import type { MachineDaemonWarmStandbyCommand } from "@xmatrix/protocol/connections/machine-daemon";
import type { AuthorityDatabase } from "./contracts.js";
import type { DatabasePlacementContext } from "./context.js";
import { registrationLaunchSpawnFields } from "./agent-registration-launch.js";
import { connectedAppsSpawnFields } from "./connected-apps-spawn.js";
import { registrationInstructionsSpawnFields } from "./registration-instructions-spawn.js";
import { spaceRulesSpawnFields } from "./space-rules-spawn.js";

export interface PreparedWarmStandbyCommand {
  hostId: string;
  command: MachineDaemonWarmStandbyCommand;
}

/**
 * Builds the exact launch-shape payload for `machine_warm_standby` using the
 * same registration, environment, Space rules, and connected-apps fields that
 * `machine_spawn_agent` sends so the warmed standby wrapper produces the exact
 * `StandbyShape` a fresh managed launch will claim.
 */
export async function buildWarmStandbyCommand(input: {
  database: AuthorityDatabase;
  directory: AuthorityDatabase;
  placement: DatabasePlacementContext;
  requestId: string;
  key: SpaceAgentRegistrationKey;
  model?: string;
  preferredModel?: string;
  effort?: string;
  useRuntimeDefaultModel?: boolean;
  prewarmInference: boolean;
}): Promise<PreparedWarmStandbyCommand | null> {
  const key = parseSpaceAgentRegistrationKey(input.key);
  if (key.spaceId !== input.placement.spaceId || refusedAgentHarness(key.harness)) return null;

  const [spaceData, dirData] = await Promise.all([
    input.database.transaction({
      requestId: input.requestId,
      operation: "registration.standby.warm.space",
      placement: input.placement,
    }, async (tx) => {
      const rows = await tx.query({
        name: "standby_warm_registration_v1",
        text: `SELECT r.display_name,r.configuration_json
          FROM data.space_agent_registrations r
          JOIN data.space_members m ON m.space_id=r.space_id AND m.user_id=r.owner_user_id
          JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
            AND a.machine_id=r.machine_id AND a.harness=r.harness
          WHERE r.space_id=$1 AND r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness=$4
            AND a.grant_state='active' AND a.policy_state='enabled'
          LIMIT 1`,
        values: [key.spaceId, key.ownerUserId, key.machineId, key.harness],
        maxRows: 1,
      });
      const row = rows[0];
      if (!row) return null;
      const [spaceRules, connectedApps] = await Promise.all([
        spaceRulesSpawnFields(tx, key.spaceId),
        connectedAppsSpawnFields(tx, key.spaceId),
      ]);
      return {
        displayName: String(row.display_name || key.harness),
        configuration: parseSpaceAgentConfiguration(row.configuration_json),
        spaceRules,
        connectedApps,
      };
    }),
    input.directory.transaction({
      requestId: `${input.requestId}:dir`,
      operation: "registration.standby.warm.dir",
    }, async (tx) => {
      const [envRows, daemonRows] = await Promise.all([
        tx.query({
          name: "standby_warm_environment_v1",
          text: `SELECT declaration_json
            FROM control.agent_registration_environments
            WHERE owner_user_id=$1 AND machine_id=$2 AND harness=$3
            LIMIT 1`,
          values: [key.ownerUserId, key.machineId, key.harness],
          maxRows: 1,
        }),
        tx.query({
          name: "standby_warm_daemon_v1",
          text: `SELECT hostname
            FROM data.machine_daemons
            WHERE owner_user_id=$1 AND machine_id=$2 AND status='online'
            ORDER BY updated_at DESC
            LIMIT 1`,
          values: [key.ownerUserId, key.machineId],
          maxRows: 1,
        }),
      ]);
      if (!envRows[0] || !daemonRows[0]) return null;
      return {
        environment: parseStoredAgentRegistrationEnvironment(envRows[0].declaration_json),
        hostId: String(daemonRows[0].hostname ?? ""),
      };
    }),
  ]);

  if (!spaceData || !dirData || !dirData.environment.enabled) return null;
  if (
    refusedAgentHarness(dirData.environment.launch?.runtime)
    || refusedAgentHarness(dirData.environment.launch?.backend)
  ) {
    return null;
  }

  const spawnFields = registrationLaunchSpawnFields(dirData.environment.launch, key.harness);
  const instructionFields = registrationInstructionsSpawnFields(spaceData.configuration);
  const runtimeModel = input.useRuntimeDefaultModel
    ? (input.preferredModel || undefined)
    : (input.model ? (dirData.environment.modelAliases?.[input.model] ?? input.model) : undefined);

  const command: MachineDaemonWarmStandbyCommand = {
    type: "machine_warm_standby",
    requestId: input.requestId,
    spaceId: key.spaceId,
    ownerUserId: key.ownerUserId,
    machineId: key.machineId,
    agentName: spaceData.displayName,
    runtime: spawnFields.runtime,
    ...(spawnFields.runtimeArgs ? { runtimeArgs: spawnFields.runtimeArgs } : {}),
    ...(spawnFields.agentBackend ? { agentBackend: spawnFields.agentBackend } : {}),
    ...(spawnFields.agentPresetId ? { agentPresetId: spawnFields.agentPresetId } : {}),
    ...(spawnFields.agentAcpArgs ? { agentAcpArgs: spawnFields.agentAcpArgs } : {}),
    access: spawnFields.access,
    ...(instructionFields.roleInitialPrompt ? { roleInitialPrompt: instructionFields.roleInitialPrompt } : {}),
    ...(instructionFields.workingMode ? { workingMode: instructionFields.workingMode } : {}),
    ...spaceData.spaceRules,
    ...spaceData.connectedApps,
    ...(runtimeModel ? { requestedModel: runtimeModel } : {}),
    ...(input.effort ? { requestedEffort: input.effort } : {}),
    prewarmInference: input.prewarmInference,
  };

  return { hostId: dirData.hostId, command };
}
