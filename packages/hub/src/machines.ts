import {
  MachineControlError,
  PostgresMachineControlRepository,
  retireMachine,
  type AuthorityDatabase,
} from "@xmatrix/db";
import { stableMachineDaemonId } from "@xmatrix/protocol";

import {
  postgresAuthorityDatabase,
  postgresRequestText,
  type PostgresAuthorityBindingEnv,
} from "./postgres-authority-http";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import {
  deliverPreparedMachineDaemonCommands,
  machineDaemonWakeFanOut,
  wakeCommittedPostgresMachineDaemonIssue,
  type MachineDaemonWakeResult,
} from "./relay-authority-machine-daemon-wake";
import { machineDaemonReachable } from "./runtime-transport/machine-daemon-deliverable";
import type { MachineDaemonAuthorityPrincipal } from "./runtime-transport/machine-daemon-port";
import { wakeRegistrationChannels } from "./registration-authority-wake";
import { wakeAgentLaunchChannel } from "./agent-launch-coordinator-wake";

export interface MachineCommandEnv extends PostgresAuthorityBindingEnv {
  MACHINE_NAME_REQUIRED?: string;
  XMATRIX_RUNTIME_LOCATION_HINT?: string;
  RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL?: DurableObjectNamespace;
  RELAY_RUNTIME?: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}

/** Machines, their daemons and the commands sent to them live on the directory shard. */
export function machineDatabase(env: PostgresAuthorityBindingEnv, database?: AuthorityDatabase): AuthorityDatabase {
  return postgresAuthorityDatabase(env, "Machine", "xmatrix-hub-machine-control", database);
}

export function machineRepository(env: PostgresAuthorityBindingEnv, database?: AuthorityDatabase) {
  return new PostgresMachineControlRepository(machineDatabase(env, database));
}

/**
 * Retires the owner's Machine, then wakes every Channel with a registration on
 * it: retirement disables those registrations and each Channel's coordinator
 * stops its Runs through the daemon, which stays connected until its next
 * credential refresh is refused. A failed wake fails the request, and its retry
 * wakes the same Channels again.
 */
export async function retireOwnerMachine(
  env: Parameters<typeof wakeRegistrationChannels>[0],
  database: AuthorityDatabase,
  scope: { ownerUserId: string; machineId: string },
  wake: typeof wakeRegistrationChannels = wakeRegistrationChannels,
) {
  const retired = await retireMachine(database, { requestId: crypto.randomUUID(), ...scope });
  return { ...retired, stoppingChannels: await wake(env, database, scope) };
}

/** Every daemon the owner runs, following the cursor. */
export async function listOwnerMachineDaemons(
  repository: PostgresMachineControlRepository,
  ownerUserId: string,
): Promise<Record<string, unknown>[]> {
  const daemons: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  do {
    const page = await repository.list({ requestId: crypto.randomUUID(), ownerUserId, cursor, limit: 200 });
    daemons.push(...page.daemons);
    cursor = page.cursor ?? undefined;
  } while (cursor);
  return daemons;
}

type Fields = Record<string, unknown>;

/** What a command must have been issued as for its status to be read back under its control id. */
export const MACHINE_COMMAND_EXPECTATIONS = {
  spawn: (controlId: string, input: Fields) => ({
    type: "machine_spawn_agent", requestId: controlId,
    runId: input.runId, executionKey: input.executionKey, instanceId: input.instanceId,
    ...(typeof input.launchId === "string" ? { launchId: input.launchId } : {}),
  }),
  stop: (controlId: string, input: Fields) => ({
    type: "machine_stop_agent", requestId: controlId, runId: input.runId,
    executionKey: input.executionKey, agentId: input.agentId, instanceId: input.instanceId,
    resumeSessionKey: input.resumeSessionKey, worktreeDisposition: input.worktreeDisposition,
    repoIdentity: input.repoIdentity, repoKeyId: input.repoKeyId, slotId: input.slotId,
  }),
  /* Continuation stops retain the Instance; legacy handoffs omitted the flag. */
  rebornStop: (controlId: string, input: Fields) => ({
    type: "machine_stop_agent", requestId: controlId,
    runId: input.runId, instanceId: input.instanceId,
    preserveInstanceForReborn: input.preserveInstanceForReborn === false ? undefined : true,
  }),
  recoverReply: (controlId: string, input: Fields) => ({
    type: "machine_recover_reply", requestId: controlId, runId: input.runId, instanceId: input.instanceId,
    executionKey: input.executionKey, channelId: input.channelId, executionId: input.executionId,
    ...(input.messageId === undefined ? {} : { messageId: input.messageId }),
  }),
} as const;

const COMMAND_TYPES = { spawn: "spawn", stop: "stop", rebornStop: "stop", recoverReply: "recover_reply" } as const;

/** The status of one command the owner issued, checked against what it was issued as. */
export function machineCommandStatus(
  repository: PostgresMachineControlRepository,
  kind: keyof typeof MACHINE_COMMAND_EXPECTATIONS,
  input: Fields & { ownerUserId: string; controlId: string; machineId?: string; hostId?: string },
) {
  return repository.status({
    requestId: crypto.randomUUID(), ownerUserId: input.ownerUserId, controlId: input.controlId,
    ...(input.machineId !== undefined ? { machineId: input.machineId } : {}),
    ...(input.hostId !== undefined ? { hostId: input.hostId } : {}),
    commandType: COMMAND_TYPES[kind], expected: MACHINE_COMMAND_EXPECTATIONS[kind](input.controlId, input),
  });
}

function commandText(value: unknown, field: string, maximumBytes: number): string {
  return postgresRequestText(value, () => new MachineControlError(
    "invalid_machine_command", 400, `${field} is invalid`), maximumBytes);
}

export type MachineIssueWake = (
  input: Record<string, unknown>,
  result: Record<string, unknown>,
) => Promise<MachineDaemonWakeResult | undefined>;

/** Wakes the owner's daemon sockets for an issued command, wherever their Runtime cells are. */
function runtimeIssueWake(env: MachineCommandEnv): MachineIssueWake | undefined {
  const runtime = env.RELAY_RUNTIME;
  if (!runtime) return undefined;
  return (input, result) => wakeCommittedPostgresMachineDaemonIssue(
    (ownerUserId) => machineDaemonWakeFanOut(relayRuntimeCellsForOwners({
      RELAY_RUNTIME: runtime, XMATRIX_RUNTIME_LOCATION_HINT: env.XMATRIX_RUNTIME_LOCATION_HINT,
    }, [ownerUserId])), input, result);
}

/**
 * Applies one daemon control command — enroll, connect, issue, claim, renew,
 * complete and the rest — to the owner's Machine. An issued command wakes the
 * owner's daemon. A wake Runtime actually answered with no owner is recorded
 * as failed delivery and that connection reads as offline. A wake that never
 * got an answer, or a daemon that has since reconnected, is left alone.
 */
/**
 * A claim that ended starts its machine never answered recorded their
 * reports; their Channels' coordinators are told now. The report is already
 * durable and a Channel with a start outstanding looks again within seconds,
 * so a wake that fails costs those seconds and must not fail the claim.
 */
async function wakeUnansweredRunChannels(env: MachineCommandEnv, channelIds: unknown): Promise<void> {
  if (!Array.isArray(channelIds)) return;
  await Promise.all(channelIds.filter((id): id is string => typeof id === "string" && id.length > 0).map(channelId =>
    wakeAgentLaunchChannel(env.RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL, { channelId, work: ["runTerminal", "launch"] })
      .then(response => { if (!response.ok) throw new Error(`wake answered ${response.status}`); })
      .catch((error: unknown) => console.warn("Unanswered start wake failed", { channelId,
        error: error instanceof Error ? error.message : String(error) }))));
}

async function projectFailedDeliver(
  repository: PostgresMachineControlRepository,
  input: Record<string, unknown>,
  daemonId: string,
  value: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  try {
    const observedEpoch = value.connectionEpoch;
    const failed = await repository.command({
      ...input,
      daemonId,
      commandId: `${String(input.commandId || "machine-issue")}:failed-deliver`.slice(0, 200),
      action: "failed-deliver",
      payload: {},
      ...(typeof observedEpoch === "number" ? { connectionEpoch: observedEpoch } : {}),
    });
    // The row kept the newer connection. The answer must not say offline.
    if (failed.stale === true) return value;
    if (value.daemon && typeof value.daemon === "object" && !Array.isArray(value.daemon)) {
      value.daemon = { ...value.daemon, status: "offline" };
    }
  } catch (error) {
    console.warn("Machine Daemon failed deliver could not project offline", {
      commandId: input.commandId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return value;
}

async function releaseUnsentInlineCommands(
  repository: PostgresMachineControlRepository,
  route: { ownerUserId: string; ownerEmail: string; machineId: string; hostId: string; daemonId: string; connectionEpoch: number },
  commands: readonly { requestId?: string; relayLease?: unknown }[],
): Promise<void> {
  await Promise.all(commands.map(async (command) => {
    if (!command.requestId || !command.relayLease) return;
    try {
      await repository.command({
        commandId: `machine-release:${command.requestId}:${crypto.randomUUID()}`.slice(0, 200),
        action: "retry",
        ownerUserId: route.ownerUserId,
        ownerEmail: route.ownerEmail,
        machineId: route.machineId,
        hostId: route.hostId,
        daemonId: route.daemonId,
        connectionEpoch: route.connectionEpoch,
        controlId: command.requestId,
        payload: {},
        relayLease: command.relayLease,
        backoffMs: 0,
        principal: {
          kind: "machine",
          id: `machine-daemon:${route.ownerUserId}:${route.machineId}:${route.hostId}`,
          ownerUserId: route.ownerUserId,
          machineId: route.machineId,
          hostId: route.hostId,
        },
      });
    } catch {
      // A newer epoch or completed command fences stale releases cleanly.
    }
  }));
}

export type MachineInlineCommandPreparer = (input: {
  principal: MachineDaemonAuthorityPrincipal;
  capabilities: readonly string[];
  daemonId?: string;
  connectionEpoch: number;
  rawCommands: readonly unknown[];
}) => Promise<readonly { requestId?: string; relayLease?: unknown }[]>;

type EnvInlineCommandPreparer = (
  env: MachineCommandEnv,
  input: Parameters<MachineInlineCommandPreparer>[0],
) => ReturnType<MachineInlineCommandPreparer>;

let defaultInlineCommandPreparer: EnvInlineCommandPreparer | undefined;

/** Registered once by the Hub entrypoint so Worker `issue_batch` enriches inline without a static module cycle. */
export function registerDefaultInlineCommandPreparer(preparer: EnvInlineCommandPreparer): void {
  defaultInlineCommandPreparer = preparer;
}

export async function machineDaemonCommand(
  env: MachineCommandEnv,
  input: Record<string, unknown>,
  dependencies: {
    database?: AuthorityDatabase;
    wake?: MachineIssueWake;
    prepareInlineCommands?: MachineInlineCommandPreparer;
  } = {},
): Promise<Record<string, unknown>> {
  const repository = machineRepository(env, dependencies.database);
  const ownerUserId = commandText(input.ownerUserId, "ownerUserId", 200);
  const machineId = commandText(input.machineId, "machineId", 160);
  const observation = input.hostname ?? input.hostId;
  const hostId = observation === undefined || observation === "" ? "" : commandText(observation, "hostname", 160);
  const current = !hostId && !input.daemonId
    ? await repository.getDaemon({ requestId: crypto.randomUUID(), ownerUserId, machineId, hostId: "" }) : null;
  const daemonId = typeof input.daemonId === "string" && input.daemonId.trim()
    ? input.daemonId.trim() : current?.daemon?.id ?? stableMachineDaemonId(ownerUserId, machineId, hostId);
  const prepareInlineCommands = dependencies.prepareInlineCommands ??
    (defaultInlineCommandPreparer ? (args) => defaultInlineCommandPreparer!(env, args) : undefined);
  const useInlineWorkerDeliver = input.action === "issue_batch" && input.skipWake !== true &&
    !dependencies.database && !dependencies.wake && Boolean(env.RELAY_RUNTIME) &&
    typeof prepareInlineCommands === "function";
  let value = await repository.command({
    ...input,
    ...(useInlineWorkerDeliver ? { inlineClaim: true } : {}),
    requireMachineName: env.MACHINE_NAME_REQUIRED === "true",
    daemonId,
  });
  const rawClaimed = Array.isArray(value.claimedCommands) ? value.claimedCommands : [];
  if (value.claimedCommands !== undefined) {
    value = { ...value };
    delete value.claimedCommands;
  }
  if (input.action === "claim" || input.action === "issue_batch") {
    await wakeUnansweredRunChannels(env, value.unansweredRunChannelIds);
  }
  if (value.unansweredRunChannelIds !== undefined && input.action === "issue_batch") {
    value = { ...value };
    delete value.unansweredRunChannelIds;
  }
  if (input.action !== "issue" && input.action !== "issue_batch") return value;
  if (useInlineWorkerDeliver && rawClaimed.length > 0 && env.RELAY_RUNTIME && prepareInlineCommands) {
    const daemonRecord = value.daemon && typeof value.daemon === "object" && !Array.isArray(value.daemon)
      ? value.daemon as Record<string, unknown> : undefined;
    const connectionEpoch = Number(value.connectionEpoch);
    const resolvedHostId = typeof daemonRecord?.hostId === "string" ? daemonRecord.hostId : hostId;
    const resolvedOwnerEmail = typeof daemonRecord?.email === "string"
      ? daemonRecord.email
      : typeof input.ownerEmail === "string" ? input.ownerEmail : `${ownerUserId}@unknown.invalid`;
    const capabilities = Array.isArray(daemonRecord?.capabilities)
      ? daemonRecord.capabilities.filter((item): item is string => typeof item === "string")
      : [];
    const prepared = Number.isSafeInteger(connectionEpoch) && connectionEpoch >= 1
      ? await prepareInlineCommands({
        principal: {
          ownerUserId,
          ownerEmail: resolvedOwnerEmail,
          machineId,
          hostId: resolvedHostId,
        },
        capabilities,
        daemonId: typeof daemonRecord?.id === "string" ? daemonRecord.id : daemonId,
        connectionEpoch,
        rawCommands: rawClaimed,
      }).catch(() => undefined)
      : undefined;
    if (prepared && prepared.length > 0) {
      const cells = relayRuntimeCellsForOwners({
        RELAY_RUNTIME: env.RELAY_RUNTIME,
        XMATRIX_RUNTIME_LOCATION_HINT: env.XMATRIX_RUNTIME_LOCATION_HINT,
      }, [ownerUserId]);
      const deliveredResult = cells.length === 1
        ? await deliverPreparedMachineDaemonCommands(
          cells[0]!,
          { ownerUserId, machineId, hostId: resolvedHostId },
          { connectionEpoch, commands: prepared },
        )
        : undefined;
      if (deliveredResult) {
        const unsent = prepared.slice(deliveredResult.delivered);
        if (unsent.length > 0) {
          await releaseUnsentInlineCommands(repository, {
            ownerUserId, ownerEmail: resolvedOwnerEmail, machineId, hostId: resolvedHostId, daemonId, connectionEpoch,
          }, unsent);
        }
        if (deliveredResult.epochMismatch) {
          // Daemon already moved to a newer epoch; let standard wake claim the released rows immediately.
        } else {
          const issuedCount = Array.isArray(value.commands) ? value.commands.length : rawClaimed.length;
          if (deliveredResult.delivered === prepared.length && rawClaimed.length < issuedCount) {
            const wake = runtimeIssueWake(env);
            const extra = wake ? await wake(input, value) : undefined;
            const totalDelivered = deliveredResult.delivered + (extra?.delivered ?? 0);
            return {
              ...value,
              delivered: totalDelivered,
              owners: Math.max(deliveredResult.owners, extra?.owners ?? 0),
              deliverable: totalDelivered > 0,
            };
          }
          value = {
            ...value,
            delivered: deliveredResult.delivered,
            owners: deliveredResult.owners,
            deliverable: deliveredResult.deliverable,
          };
          if (deliveredResult.unavailable || machineDaemonReachable(deliveredResult)) return value;
          return projectFailedDeliver(repository, input, daemonId, value);
        }
      } else {
        await releaseUnsentInlineCommands(repository, {
          ownerUserId, ownerEmail: resolvedOwnerEmail, machineId, hostId: resolvedHostId, daemonId, connectionEpoch,
        }, prepared);
      }
    } else if (Number.isSafeInteger(connectionEpoch) && connectionEpoch >= 1) {
      const rawLeases = rawClaimed.flatMap((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return [];
        const record = item as Record<string, unknown>;
        const requestId = typeof record.controlId === "string" ? record.controlId : undefined;
        const payload = record.payload && typeof record.payload === "object" && !Array.isArray(record.payload)
          ? record.payload as Record<string, unknown> : undefined;
        return requestId && payload?.relayLease ? [{ requestId, relayLease: payload.relayLease }] : [];
      });
      await releaseUnsentInlineCommands(repository, {
        ownerUserId, ownerEmail: resolvedOwnerEmail, machineId, hostId: resolvedHostId, daemonId, connectionEpoch,
      }, rawLeases);
    }
  }
  const wake = dependencies.wake ?? runtimeIssueWake(env);
  const woken = wake ? await wake(input, value) : undefined;
  if (!woken) return value;
  value = { ...value, delivered: woken.delivered, owners: woken.owners, deliverable: woken.deliverable };
  // A Runtime that did not answer is not a dead daemon. A daemon that
  // reconnected while this wake was in flight is fenced by connectionEpoch.
  if (woken.unavailable || machineDaemonReachable(woken)) return value;
  return projectFailedDeliver(repository, input, daemonId, value);
}
