import { PostgresRegistrationLaunchRepository, PostgresSpacePlacementDirectory } from "@xmatrix/db";
import { postgresJsonText, TEXT_TASK_HARNESSES } from "@xmatrix/protocol";
import { selectLightweightTextTaskOptions } from "./channel-about-policy";
import { machineDaemonCommand } from "./machines";
import { createPostgresAuthorityDatabase, createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "./postgres-authority-http";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { rankAutomaticTextTaskCandidates } from "./registration-launch-choice";
import type { Env } from "./types";

/**
 * A Machine that can answer one text task now: one of the Space's enabled Agents' harnesses on it,
 * with its daemon online and able to take the task. A task's text is disclosed to that Machine's
 * owner's environment, so whoever issues one reads the text as that owner first. Nobody names a
 * Machine for a text task, so selection reuses automatic launch routing: machines kept out of
 * automatic assignment, uninstalled/signed-out/quota-exhausted harnesses and recently failing text
 * tasks are excluded or ranked behind healthy environments.
 */
export interface TextTaskMachine {
  ownerUserId: string;
  machineId: string;
  hostId: string;
  harness: string;
  model?: string;
  effort?: string;
  daemon: { id: string; email: string };
}

/** Stable key identifying one `(owner, machine, harness)` text-task target. */
export function textTaskTargetKey(ownerUserId: string, machineId: string, harness: string): string {
  return `${ownerUserId}\0${machineId}\0${harness}`;
}

/** The Space's Machines that can take a text task now, ranked by automatic routing health and headroom. */
export async function* textTaskMachines(
  env: Env,
  spaceId: string,
  purpose: string,
  options: { exclude?: ReadonlySet<string> } = {},
): AsyncGenerator<TextTaskMachine> {
  const applicationName = `xmatrix-${purpose}-targets`;
  const database = createPostgresAuthorityDatabase(env, { applicationName,
    connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS, statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000 });
  const directory = createPostgresAuthorityFleet(env, { applicationName, ...POSTGRES_AUTHORITY_TIMEOUTS }).directoryDatabase;
  const placement = await new PostgresSpacePlacementDirectory(directory).find(
    { requestId: `${purpose}-placement:${crypto.randomUUID()}`, operation: `${purpose}.placement` }, spaceId);
  if (!placement || placement.state !== "active" || placement.targetShardId !== null || placement.spaceId !== spaceId) return;
  const repository = new PostgresRegistrationLaunchRepository(database, directory, {
    spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch });
  const candidates = await repository.textTaskCandidates(TEXT_TASK_HARNESSES);
  for (const candidate of rankAutomaticTextTaskCandidates(candidates)) {
    const daemon = candidate.daemon;
    if (!daemon) continue;
    if (options.exclude?.has(textTaskTargetKey(candidate.key.ownerUserId, candidate.key.machineId, candidate.key.harness))) {
      continue;
    }
    const lightweight = selectLightweightTextTaskOptions(candidate);
    yield {
      ownerUserId: candidate.key.ownerUserId,
      machineId: candidate.key.machineId,
      hostId: daemon.hostId,
      harness: candidate.key.harness,
      ...(lightweight.model ? { model: lightweight.model } : {}),
      ...(lightweight.effort ? { effort: lightweight.effort } : {}),
      daemon: { id: daemon.id, email: daemon.email },
    };
  }
}

/** Hands one text task to a Machine's daemon, for its harness to answer once. */
export async function issueTextTask(env: Env, machine: TextTaskMachine,
  task: { requestId: string; instruction: string; input: string }): Promise<void> {
  await machineDaemonCommand(env, {
    ownerUserId: machine.ownerUserId, machineId: machine.machineId, hostId: machine.hostId,
    ownerEmail: machine.daemon.email, daemonId: machine.daemon.id,
    commandId: `issue:${task.requestId}`, action: "issue", controlId: task.requestId, commandType: "text_task",
    principal: { kind: "user", id: machine.ownerUserId },
    payload: { type: "machine_text_task", requestId: task.requestId, presetId: machine.harness,
      instruction: postgresJsonText(task.instruction), input: postgresJsonText(task.input),
      ...(machine.model ? { model: machine.model } : {}),
      ...(machine.effort ? { effort: machine.effort } : {}) },
  });
}
