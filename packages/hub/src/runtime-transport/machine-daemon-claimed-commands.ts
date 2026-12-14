import { AGENT_BOOTSTRAP_PROMPTS, AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS, BOOTSTRAP_PROMPT_TEXTS_CAPABILITY } from "../agent-bootstrap";
import { plainRecord, type ChannelAttachment } from "@xmatrix/protocol";
import {
  MACHINE_SPAWN_INLINE_AUTH_CAPABILITY,
  MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY,
  type MachineDaemonCommandLease,
  type MachineDaemonHarnessActionCommand,
  type MachineDaemonInlineLaunchContext,
  type MachineDaemonInlineSpawnAdmission,
  type MachineDaemonCodexVoiceCommand,
  type MachineDaemonLogExcerptCommand,
  type MachineDaemonQuotaProbeCommand,
  type MachineDaemonRecoverReplyCommand,
  type MachineDaemonRequestResolveCommand,
  type MachineDaemonSleepCommand,
  type MachineDaemonSpawnCommand,
  type MachineDaemonStopCommand,
  type MachineDaemonTextTaskCommand,
  type MachineDaemonWorktreeActionCommand,
  type MachineDaemonWorktreeCleanupCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
  MACHINE_CODEX_VOICE_CAPABILITY,
  MACHINE_HARNESS_ACTION_CAPABILITY,
  MACHINE_LOG_EXCERPT_CAPABILITY,
  MACHINE_SLEEP_CAPABILITY,
  MACHINE_TEXT_TASK_CAPABILITY,
  MACHINE_WORKTREE_ACTION_CAPABILITY,
  parseCodexVoiceRequest,
  parseHarnessActionRequest,
  parseLogExcerptRequest,
  parseRoutingQuotaProbeRequest,
  parseTextTaskRequest,
  parseWorktreeActionRequest,
  withMachineSpawnHarness,
} from "@xmatrix/protocol";
import type { AuthUser } from "../auth";
import type { MachineDaemonPrincipal } from "../connections/machine-daemon/auth";
import { admitMachineDaemonSpawn } from "../machine-daemon-agent-run-authorization";
import { boundedInlineLaunchContext, readChannelLaunchContextForCaller } from "../channel-launch-context-read";
import type { Env } from "../types";
import type { MachineDaemonAuthorityPrincipal, MachineDaemonRuntimeSession } from "./machine-daemon-port";
import { recordValue } from "./runtime-messages";

export type MachineCommandLease = MachineDaemonCommandLease;
export type MachineDaemonLeasedCommand =
  | MachineDaemonHarnessActionCommand
  | MachineDaemonWorktreeActionCommand
  | MachineDaemonTextTaskCommand
  | MachineDaemonSleepCommand
  | MachineDaemonLogExcerptCommand
  | MachineDaemonCodexVoiceCommand
  | MachineDaemonQuotaProbeCommand
  | MachineDaemonRecoverReplyCommand
  | MachineDaemonSpawnCommand
  | MachineDaemonStopCommand
  | MachineDaemonRequestResolveCommand
  | MachineDaemonWorktreeCleanupCommand;

export type InlineSpawnAdmitter = (input: {
  session: Readonly<MachineDaemonRuntimeSession>;
  command: MachineDaemonSpawnCommand;
  daemonId?: string;
  connectionEpoch: number;
  leaseUntil?: string;
  includeLaunchContext: boolean;
}) => Promise<{
  inlineAdmission: MachineDaemonInlineSpawnAdmission;
  inlineLaunchContext?: MachineDaemonInlineLaunchContext;
  attachments?: ChannelAttachment[];
} | undefined>;

function startedForAttachments(
  command: MachineDaemonSpawnCommand,
  context?: { startedFor?: { channelId?: string; messageId?: string; attachments?: ChannelAttachment[] } },
): ChannelAttachment[] | undefined {
  if (command.attachments?.length) return undefined;
  const startedFor = context?.startedFor;
  if (!startedFor?.attachments?.length) return undefined;
  const fallbackChannelId = startedFor.channelId || command.channelId;
  const fallbackMessageId = startedFor.messageId;
  return startedFor.attachments.map((attachment) => ({
    ...attachment,
    ...(attachment.channelId ? {} : fallbackChannelId ? { channelId: fallbackChannelId } : {}),
    ...(attachment.messageId ? {} : fallbackMessageId ? { messageId: fallbackMessageId } : {}),
  }));
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function requiredString(value: unknown, field: string): string {
  const clean = optionalString(value);
  if (!clean) throw new Error(`PostgreSQL response is missing ${field}`);
  return clean;
}

function machineCommandLease(value: Record<string, unknown>): MachineCommandLease {
  const leaseOwner = requiredString(value.leaseOwner, "commands[].leaseOwner");
  const leaseGeneration = Number(value.leaseGeneration);
  const entityVersion = Number(value.entityVersion);
  const daemonEpoch = Number(value.daemonEpoch);
  if (!Number.isSafeInteger(leaseGeneration) || leaseGeneration < 1 ||
      !Number.isSafeInteger(entityVersion) || entityVersion < 2 ||
      !Number.isSafeInteger(daemonEpoch) || daemonEpoch < 1) {
    throw new Error("PostgreSQL returned invalid Machine Daemon lease evidence");
  }
  return { leaseOwner, leaseGeneration, entityVersion, daemonEpoch };
}

export function messageRelayLease(message: unknown): MachineCommandLease | undefined {
  if (!message || typeof message !== "object" || Array.isArray(message)) return undefined;
  const relayLease = (message as { relayLease?: unknown }).relayLease;
  if (!relayLease || typeof relayLease !== "object" || Array.isArray(relayLease)) return undefined;
  const record = relayLease as Record<string, unknown>;
  const leaseOwner = optionalString(record.leaseOwner);
  const leaseGeneration = Number(record.leaseGeneration);
  const entityVersion = Number(record.entityVersion);
  const daemonEpoch = Number(record.daemonEpoch);
  if (!leaseOwner ||
      !Number.isSafeInteger(leaseGeneration) || leaseGeneration < 1 ||
      !Number.isSafeInteger(entityVersion) || entityVersion < 1 ||
      !Number.isSafeInteger(daemonEpoch) || daemonEpoch < 1) {
    return undefined;
  }
  return { leaseOwner, leaseGeneration, entityVersion, daemonEpoch };
}

function claimedCommand(value: unknown, capabilities: readonly string[]): MachineDaemonLeasedCommand {
  const payload = recordValue(value, "commands[].payload");
  const type = requiredString(payload.type, "commands[].payload.type");
  const requestId = requiredString(payload.requestId, "commands[].payload.requestId");
  if (type === "machine_harness_action") {
    const action = parseHarnessActionRequest(payload);
    if (action.requestId !== requestId || Object.keys(payload).some(key =>
        !["type", "requestId", "presetId", "action", "code", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid harness action command");
    }
    return { type, requestId, presetId: action.presetId, action: action.action,
      ...(action.code === undefined ? {} : { code: action.code }) };
  }
  if (type === "machine_log_excerpt") {
    const request = parseLogExcerptRequest(payload);
    if (request.requestId !== requestId ||
        Object.keys(payload).some(key => !["type", "requestId", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid log excerpt command");
    }
    return { type, requestId };
  }
  if (type === "machine_codex_voice") {
    const request = parseCodexVoiceRequest(payload);
    if (request.requestId !== requestId ||
        Object.keys(payload).some(key => !["type", "requestId", "sessionId", "action", "sdpOffer", "voice", "instructions", "brainInstructions", "dynamicTools", "initialItems", "role", "callId", "success", "text", "afterSeq", "waitMs", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid Codex voice command");
    }
    return { type, ...request };
  }
  if (type === "machine_sleep_agent") {
    if (!["runId", "executionKey", "instanceId"].every(key => optionalString(payload[key])) ||
        !Number.isSafeInteger(payload.idleForMillis) || Number(payload.idleForMillis) < 0 ||
        Object.keys(payload).some(key =>
          !["type", "requestId", "runId", "executionKey", "instanceId", "idleForMillis", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid sleep command");
    }
    return { type, requestId, runId: String(payload.runId), executionKey: String(payload.executionKey),
      instanceId: String(payload.instanceId), idleForMillis: Number(payload.idleForMillis) };
  }
  if (type === "machine_text_task") {
    const task = parseTextTaskRequest(payload);
    if (task.requestId !== requestId || Object.keys(payload).some(key =>
        !["type", "requestId", "presetId", "instruction", "input", "model", "effort", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid text task command");
    }
    return {
      type, requestId, presetId: task.presetId, instruction: task.instruction, input: task.input,
      ...(task.model ? { model: task.model } : {}),
      ...(task.effort ? { effort: task.effort } : {}),
    };
  }
  if (type === "machine_worktree_action") {
    const action = parseWorktreeActionRequest(payload);
    if (action.requestId !== requestId || Object.keys(payload).some(key =>
        !["type", "requestId", "action", "paths", "relayLease"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid worktree action command");
    }
    return { type, requestId, action: action.action, ...(action.paths ? { paths: action.paths } : {}) };
  }
  if (type === "machine_quota_probe") {
    const probe = parseRoutingQuotaProbeRequest(payload.probe);
    if (probe.requestId !== requestId || Object.keys(payload).some(key =>
        !["type", "requestId", "probe", "relayLease", "readAfter"].includes(key))) {
      throw new Error("PostgreSQL returned an invalid quota probe command");
    }
    return { type, requestId, probe };
  }
  if (type === "machine_spawn_agent") {
    const workspace = plainRecord(payload.workspace);
    if (!workspace || !optionalString(workspace.machineId) ||
        !optionalString(workspace.canonicalCwd) || !optionalString(payload.spaceId) ||
        !optionalString(payload.channelId) ||
        !optionalString(payload.runtime) || !optionalString(payload.agentName) ||
        typeof payload.prompt !== "string" ||
        (payload.instanceId !== undefined && !optionalString(payload.instanceId))) {
      throw new Error("PostgreSQL returned an invalid machine_spawn_agent command");
    }
  } else if (type === "machine_stop_agent") {
    if (![payload.runId, payload.executionKey, payload.agentId, payload.instanceId, payload.pid].some(Boolean)) {
      throw new Error("PostgreSQL returned an invalid machine_stop_agent command");
    }
    if (payload.worktreeDisposition !== undefined &&
        payload.worktreeDisposition !== "retain" && payload.worktreeDisposition !== "abandon") {
      throw new Error("PostgreSQL returned an invalid Machine Daemon worktree disposition");
    }
    if (payload.worktreeDisposition === "abandon" &&
        ![payload.runId, payload.executionKey, payload.instanceId, payload.resumeSessionKey]
          .every((field) => optionalString(field))) {
      throw new Error("PostgreSQL returned an incomplete Machine Daemon abandon command");
    }
    if (payload.worktreeDisposition === "abandon") {
      const repoPoolFields = [
        payload.repoIdentity, payload.repoKeyId, payload.slotId,
      ];
      const suppliedRepoPoolFields = repoPoolFields.filter((field) => field !== undefined).length;
      if (suppliedRepoPoolFields !== 0 &&
          (suppliedRepoPoolFields !== repoPoolFields.length ||
           !repoPoolFields.every((field) => optionalString(field)))) {
        throw new Error("PostgreSQL returned a partial Machine Daemon repo pool authority");
      }
    }
  } else if (type === "machine_recover_reply") {
    if (![payload.runId, payload.instanceId, payload.executionKey, payload.channelId, payload.executionId].every(optionalString)) {
      throw new Error("PostgreSQL returned an invalid recovery command");
    }
  } else if (type === "machine_worktree_cleanup") {
    const workspace = plainRecord(payload.workspace);
    if (!workspace || !optionalString(workspace.machineId) ||
        !optionalString(workspace.canonicalCwd) || !optionalString(payload.channelId) ||
        !optionalString(payload.scopeChannelId) || !optionalString(payload.worktreePath)) {
      throw new Error("PostgreSQL returned an invalid machine_worktree_cleanup command");
    }
  } else if (type === "machine_request_resolve") {
    if (!optionalString(payload.daemonRequestId) || !["approve", "deny"].includes(String(payload.decision))) {
      throw new Error("PostgreSQL returned an invalid machine_request_resolve command");
    }
  } else {
    throw new Error(`PostgreSQL returned unsupported Machine Daemon command ${type}`);
  }
  if (type === "machine_spawn_agent") {
    return withMachineSpawnHarness({ ...payload, type, requestId,
      bootstrapPrompts: capabilities.includes(BOOTSTRAP_PROMPT_TEXTS_CAPABILITY)
        ? AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS : AGENT_BOOTSTRAP_PROMPTS }) as MachineDaemonSpawnCommand;
  }
  if (type === "machine_stop_agent") {
    return { ...payload, type, requestId } as MachineDaemonStopCommand;
  }
  if (type === "machine_recover_reply") return { ...payload, type, requestId } as MachineDaemonRecoverReplyCommand;
  if (type === "machine_worktree_cleanup") {
    return { ...payload, type, requestId } as MachineDaemonWorktreeCleanupCommand;
  }
  return { ...payload, type: "machine_request_resolve", requestId } as MachineDaemonRequestResolveCommand;
}

export async function admitInlineSpawnForEnv(
  env: Env,
  input: {
    session: Readonly<MachineDaemonRuntimeSession>;
    command: MachineDaemonSpawnCommand;
    daemonId?: string;
    connectionEpoch: number;
    leaseUntil?: string;
    includeLaunchContext: boolean;
  },
): Promise<{
  inlineAdmission: MachineDaemonInlineSpawnAdmission;
  inlineLaunchContext?: MachineDaemonInlineLaunchContext;
  attachments?: ChannelAttachment[];
} | undefined> {
  const { session, command, daemonId, connectionEpoch, leaseUntil, includeLaunchContext } = input;
  const runId = optionalString(command.runId);
  const instanceId = optionalString(command.instanceId);
  const executionKey = optionalString(command.executionKey);
  const agentId = optionalString(command.identityId) ?? instanceId;
  const canonicalCwd = optionalString(command.workspace?.canonicalCwd);
  const registration = (command as unknown as { registration?: unknown }).registration;
  const registeredWithoutLaunch = !optionalString(command.launchId) &&
    registration !== undefined && registration !== null;
  if (!leaseUntil || (!optionalString(command.launchId) && !registeredWithoutLaunch) ||
      !runId || !instanceId || !executionKey || !agentId || !canonicalCwd) {
    return undefined;
  }
  const daemonPrincipal: MachineDaemonPrincipal = {
    ownerUserId: session.principal.ownerUserId,
    ownerEmail: session.principal.ownerEmail,
    machineId: session.principal.machineId,
    hostId: session.principal.hostId,
    ...(session.principal.hostName ? { hostName: session.principal.hostName } : {}),
    ...(session.principal.hostname ? { hostname: session.principal.hostname } : {}),
  };
  const managedKey = optionalString(command.workspace.managedKey);
  const managementSpaceId = optionalString(command.managementSpaceId);
  const remoteRepo = optionalString(command.remoteRepo);
  const startedForId = optionalString((command as unknown as { sourceMessageId?: unknown }).sourceMessageId) ??
    optionalString(command.context?.initialMessageSource?.messageId);
  const candidateAuthUser = {
    id: session.principal.ownerUserId,
    email: session.principal.ownerEmail,
    name: session.principal.ownerEmail,
    agentRun: {
      agentId: instanceId,
      agentName: optionalString(command.agentName) ?? "Agent",
      runId,
      instanceId,
      executionKey,
      spaceId: command.spaceId,
      channelId: command.channelId,
      ownerUserId: session.principal.ownerUserId,
    },
  } as unknown as AuthUser;
  const [authorized, prefetchedContext] = await Promise.all([
    admitMachineDaemonSpawn(env, daemonPrincipal, {
      requestId: command.requestId,
      spaceId: command.spaceId,
      channelId: command.channelId,
      runId,
      instanceId,
      executionKey,
      agentId,
      registration,
      canonicalCwd,
      ...(managedKey ? { managedKey } : {}),
      ...(managementSpaceId ? { managementSpaceId } : {}),
      ...(remoteRepo ? { remoteRepo } : {}),
    }, {
      ...(daemonId ? { daemonId } : {}),
      connectionEpoch,
    }),
    includeLaunchContext
      ? readChannelLaunchContextForCaller(env, candidateAuthUser, {
          channelId: command.channelId,
          spaceId: command.spaceId,
          runId,
          startedForId,
        }).catch(() => undefined)
      : Promise.resolve(undefined),
  ]);
  if (authorized instanceof Response) return undefined;
  const inlineAdmission: MachineDaemonInlineSpawnAdmission = {
    leaseUntil,
    token: authorized.token,
    expiresIn: authorized.expiresIn,
    principal: authorized.principal,
  };
  if (!includeLaunchContext) return { inlineAdmission };
  const admittedAgentId = optionalString(authorized.principal.agentId);
  const contextResult = admittedAgentId && admittedAgentId !== instanceId
    ? await readChannelLaunchContextForCaller(env, {
        ...candidateAuthUser,
        agentRun: { ...authorized.principal, ownerUserId: session.principal.ownerUserId },
      } as unknown as AuthUser, {
        channelId: command.channelId,
        spaceId: command.spaceId,
        runId,
        startedForId,
      }).catch(() => undefined)
    : prefetchedContext;
  const inlineLaunchContext = contextResult?.ok ? boundedInlineLaunchContext(contextResult.context) : undefined;
  const attachments = startedForAttachments(command, contextResult?.ok ? contextResult.context : undefined);
  return {
    inlineAdmission,
    ...(inlineLaunchContext ? { inlineLaunchContext } : {}),
    ...(attachments ? { attachments } : {}),
  };
}

export async function enrichRawClaimedCommands(input: {
  session: Readonly<MachineDaemonRuntimeSession>;
  daemonId?: string;
  claimedEpoch: number;
  rawCommands: readonly unknown[];
  admitInlineSpawn?: InlineSpawnAdmitter;
  onLeased?: (requestId: string, relayLease: MachineCommandLease, command: MachineDaemonLeasedCommand) => void;
}): Promise<readonly MachineDaemonLeasedCommand[]> {
  const { session, daemonId, claimedEpoch, rawCommands, admitInlineSpawn, onLeased } = input;
  const inlineAuthEnabled = session.capabilities.includes(MACHINE_SPAWN_INLINE_AUTH_CAPABILITY) &&
    typeof admitInlineSpawn === "function";
  const inlineLaunchContextEnabled = session.capabilities.includes(MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY);
  return Promise.all(rawCommands.map(async (item) => {
    const wrapper = recordValue(item, "commands[]");
    const command = claimedCommand(wrapper.payload, session.capabilities);
    if (command.type === "machine_quota_probe" &&
        (!session.capabilities.includes("machine_quota_probe_v2") || command.probe.connectionEpoch !== session.connectionEpoch)) {
      throw new Error("Quota probe command does not match the capable active connection");
    }
    if (command.type === "machine_harness_action" && !session.capabilities.includes(MACHINE_HARNESS_ACTION_CAPABILITY)) {
      throw new Error("Harness action command does not match a capable connection");
    }
    if (command.type === "machine_text_task" && !session.capabilities.includes(MACHINE_TEXT_TASK_CAPABILITY)) {
      throw new Error("Text task command does not match a capable connection");
    }
    if (command.type === "machine_log_excerpt" && !session.capabilities.includes(MACHINE_LOG_EXCERPT_CAPABILITY)) {
      throw new Error("Log excerpt command does not match a capable connection");
    }
    if (command.type === "machine_codex_voice" && !session.capabilities.includes(MACHINE_CODEX_VOICE_CAPABILITY)) {
      throw new Error("Codex voice command does not match a capable connection");
    }
    if (command.type === "machine_sleep_agent" && !session.capabilities.includes(MACHINE_SLEEP_CAPABILITY)) {
      throw new Error("Sleep command does not match a capable connection");
    }
    if (command.type === "machine_worktree_action" && !session.capabilities.includes(MACHINE_WORKTREE_ACTION_CAPABILITY)) {
      throw new Error("Worktree action command does not match a capable connection");
    }
    const requestId = requiredString(command.requestId, "commands[].payload.requestId");
    const relayLease = machineCommandLease(wrapper);
    let leasedCommand: MachineDaemonLeasedCommand = { ...command, relayLease };
    onLeased?.(requestId, relayLease, leasedCommand);
    if (inlineAuthEnabled && command.type === "machine_spawn_agent") {
      try {
        const inline = await admitInlineSpawn({
          session,
          command,
          daemonId,
          connectionEpoch: claimedEpoch,
          leaseUntil: optionalString(wrapper.leaseUntil),
          includeLaunchContext: inlineLaunchContextEnabled && command.resume !== true,
        });
        if (inline) {
          const attachments = !command.attachments?.length
            ? (inline.attachments ?? startedForAttachments(command, inline.inlineLaunchContext))
            : undefined;
          leasedCommand = {
            ...leasedCommand,
            inlineAdmission: inline.inlineAdmission,
            ...(inline.inlineLaunchContext ? { inlineLaunchContext: inline.inlineLaunchContext } : {}),
            ...(attachments?.length ? { attachments } : {}),
          } as MachineDaemonSpawnCommand;
        }
      } catch (error) {
        console.warn("Inline spawn admission fell back to HTTP preflight", {
          requestId,
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      }
    }
    return leasedCommand;
  }));
}

/**
 * Enrich inline-leased spawn commands directly on the Worker beside PostgreSQL
 * (admission + launch context in parallel) so the owner's Runtime Durable
 * Object only validates the live socket epoch and writes the frame in memory.
 */
export function prepareInlineClaimedCommandsForEnv(
  env: Env,
  input: {
    principal: MachineDaemonAuthorityPrincipal;
    capabilities: readonly string[];
    daemonId?: string;
    connectionEpoch: number;
    rawCommands: readonly unknown[];
  },
): Promise<readonly MachineDaemonLeasedCommand[]> {
  const now = new Date().toISOString();
  const session: MachineDaemonRuntimeSession = {
    principal: input.principal,
    connectionEpoch: input.connectionEpoch,
    displayName: input.principal.hostId || input.principal.machineId,
    capabilities: input.capabilities,
    machineMetadata: {},
    connectedAt: now,
    lastSeenAt: now,
  };
  return enrichRawClaimedCommands({
    session,
    daemonId: input.daemonId,
    claimedEpoch: input.connectionEpoch,
    rawCommands: input.rawCommands,
    admitInlineSpawn: (admitInput) => admitInlineSpawnForEnv(env, admitInput),
  });
}
