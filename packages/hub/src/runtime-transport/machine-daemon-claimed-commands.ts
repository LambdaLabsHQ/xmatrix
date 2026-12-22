import { AGENT_BOOTSTRAP_PROMPTS, AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS, BOOTSTRAP_PROMPT_TEXTS_CAPABILITY } from "../agent-bootstrap";
import { plainRecord, type ChannelAttachment } from "@xmatrix/protocol";
import {
  MACHINE_SPAWN_INLINE_AUTH_CAPABILITY,
  MACHINE_SPAWN_INLINE_LAUNCH_CONTEXT_CAPABILITY,
  type MachineDaemonCodexVoiceCommand,
  type MachineDaemonCommandLease,
  type MachineDaemonHarnessActionCommand,
  type MachineDaemonInlineLaunchContext,
  type MachineDaemonInlineSpawnAdmission,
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
import { MACHINE_COMMAND_SPEC } from "./postgres-port-shared";
import { isPositiveSafeInt, omitUndefined, trimNonEmpty, warnErrorCode } from "./relay-socket-port-shared";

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
  const startedFor = !command.attachments?.length ? context?.startedFor : undefined;
  if (!startedFor?.attachments?.length) return undefined;
  const fallbackChannelId = startedFor.channelId || command.channelId;
  const fallbackMessageId = startedFor.messageId;
  return startedFor.attachments.map((attachment) => omitUndefined({
    ...attachment,
    channelId: attachment.channelId || fallbackChannelId || undefined,
    messageId: attachment.messageId || fallbackMessageId || undefined,
  }));
}

export function optionalString(value: unknown): string | undefined {
  return trimNonEmpty(value);
}

export function requiredString(value: unknown, field: string): string {
  const clean = optionalString(value);
  if (!clean) throw new Error(`PostgreSQL response is missing ${field}`);
  return clean;
}

function parseLeaseRecord(record: Record<string, unknown>, minEntityVersion: number): MachineCommandLease | undefined {
  const leaseOwner = optionalString(record.leaseOwner);
  const leaseGeneration = Number(record.leaseGeneration);
  const entityVersion = Number(record.entityVersion);
  const daemonEpoch = Number(record.daemonEpoch);
  if (!leaseOwner || !isPositiveSafeInt(leaseGeneration) ||
      !Number.isSafeInteger(entityVersion) || entityVersion < minEntityVersion ||
      !isPositiveSafeInt(daemonEpoch)) {
    return undefined;
  }
  return { leaseOwner, leaseGeneration, entityVersion, daemonEpoch };
}

function machineCommandLease(value: Record<string, unknown>): MachineCommandLease {
  requiredString(value.leaseOwner, "commands[].leaseOwner");
  const lease = parseLeaseRecord(value, 2);
  if (!lease) throw new Error("PostgreSQL returned invalid Machine Daemon lease evidence");
  return lease;
}

export function messageRelayLease(message: unknown): MachineCommandLease | undefined {
  const record = plainRecord(plainRecord(message)?.relayLease);
  return record ? parseLeaseRecord(record, 1) : undefined;
}

function hasUnexpectedKeys(payload: Record<string, unknown>, allowed: readonly string[]): boolean {
  const set = new Set(allowed);
  return Object.keys(payload).some((key) => !set.has(key));
}

function hasStrings(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.every((key) => optionalString(record[key]));
}

function parseValidatedCommand<T extends { requestId: string }>(
  payload: Record<string, unknown>,
  requestId: string,
  parse: (input: unknown) => T,
  allowedKeys: readonly string[],
  label: string,
  source: unknown = payload,
): T {
  const parsed = parse(source);
  if (parsed.requestId !== requestId || hasUnexpectedKeys(payload, allowedKeys)) {
    throw new Error(`PostgreSQL returned an invalid ${label} command`);
  }
  return parsed;
}

const CODEX_VOICE_KEYS = [
  "type", "requestId", "sessionId", "action", "sdpOffer", "voice", "instructions",
  "brainInstructions", "dynamicTools", "initialItems", "role", "callId", "success",
  "text", "afterSeq", "waitMs", "relayLease",
] as const;

function claimedCommand(value: unknown, capabilities: readonly string[]): MachineDaemonLeasedCommand {
  const payload = recordValue(value, "commands[].payload");
  const type = requiredString(payload.type, "commands[].payload.type");
  const requestId = requiredString(payload.requestId, "commands[].payload.requestId");

  switch (type) {
    case "machine_harness_action": {
      const action = parseValidatedCommand(payload, requestId, parseHarnessActionRequest,
        ["type", "requestId", "presetId", "action", "code", "relayLease"], "harness action");
      return omitUndefined({ type, requestId, presetId: action.presetId, action: action.action, code: action.code });
    }
    case "machine_log_excerpt":
      parseValidatedCommand(payload, requestId, parseLogExcerptRequest, ["type", "requestId", "relayLease"], "log excerpt");
      return { type, requestId };
    case "machine_codex_voice":
      return { type, ...parseValidatedCommand(payload, requestId, parseCodexVoiceRequest, CODEX_VOICE_KEYS, "Codex voice") };
    case "machine_sleep_agent": {
      const allowed = ["type", "requestId", "runId", "executionKey", "instanceId", "idleForMillis", "relayLease"];
      if (!hasStrings(payload, ["runId", "executionKey", "instanceId"]) ||
          !Number.isSafeInteger(payload.idleForMillis) || Number(payload.idleForMillis) < 0 ||
          hasUnexpectedKeys(payload, allowed)) {
        throw new Error("PostgreSQL returned an invalid sleep command");
      }
      return {
        type, requestId, runId: String(payload.runId), executionKey: String(payload.executionKey),
        instanceId: String(payload.instanceId), idleForMillis: Number(payload.idleForMillis),
      };
    }
    case "machine_text_task": {
      const task = parseValidatedCommand(payload, requestId, parseTextTaskRequest,
        ["type", "requestId", "presetId", "instruction", "input", "model", "effort", "relayLease"], "text task");
      return omitUndefined({
        type, requestId, presetId: task.presetId, instruction: task.instruction, input: task.input,
        model: task.model || undefined, effort: task.effort || undefined,
      });
    }
    case "machine_worktree_action": {
      const action = parseValidatedCommand(payload, requestId, parseWorktreeActionRequest,
        ["type", "requestId", "action", "paths", "relayLease"], "worktree action");
      return omitUndefined({ type, requestId, action: action.action, paths: action.paths || undefined });
    }
    case "machine_quota_probe":
      return {
        type, requestId,
        probe: parseValidatedCommand(payload, requestId, parseRoutingQuotaProbeRequest,
          ["type", "requestId", "probe", "relayLease", "readAfter"], "quota probe", payload.probe),
      };
    case "machine_spawn_agent": {
      const workspace = plainRecord(payload.workspace);
      if (!workspace || !hasStrings(workspace, ["machineId", "canonicalCwd"]) ||
          !hasStrings(payload, ["spaceId", "channelId", "runtime", "agentName"]) ||
          typeof payload.prompt !== "string" ||
          (payload.instanceId !== undefined && !optionalString(payload.instanceId))) {
        throw new Error("PostgreSQL returned an invalid machine_spawn_agent command");
      }
      return withMachineSpawnHarness({
        ...payload, type, requestId,
        bootstrapPrompts: capabilities.includes(BOOTSTRAP_PROMPT_TEXTS_CAPABILITY)
          ? AGENT_BOOTSTRAP_PROMPTS_WITH_TEXTS : AGENT_BOOTSTRAP_PROMPTS,
      }) as MachineDaemonSpawnCommand;
    }
    case "machine_stop_agent": {
      if (![payload.runId, payload.executionKey, payload.agentId, payload.instanceId, payload.pid].some(Boolean)) {
        throw new Error("PostgreSQL returned an invalid machine_stop_agent command");
      }
      if (payload.worktreeDisposition !== undefined &&
          payload.worktreeDisposition !== "retain" && payload.worktreeDisposition !== "abandon") {
        throw new Error("PostgreSQL returned an invalid Machine Daemon worktree disposition");
      }
      if (payload.worktreeDisposition === "abandon") {
        if (!hasStrings(payload, ["runId", "executionKey", "instanceId", "resumeSessionKey"])) {
          throw new Error("PostgreSQL returned an incomplete Machine Daemon abandon command");
        }
        const repoPoolFields = [payload.repoIdentity, payload.repoKeyId, payload.slotId];
        const supplied = repoPoolFields.filter((field) => field !== undefined).length;
        if (supplied !== 0 && (supplied !== repoPoolFields.length || !repoPoolFields.every(optionalString))) {
          throw new Error("PostgreSQL returned a partial Machine Daemon repo pool authority");
        }
      }
      return { ...payload, type, requestId } as MachineDaemonStopCommand;
    }
    case "machine_recover_reply":
      if (!hasStrings(payload, ["runId", "instanceId", "executionKey", "channelId", "executionId"])) {
        throw new Error("PostgreSQL returned an invalid recovery command");
      }
      return { ...payload, type, requestId } as MachineDaemonRecoverReplyCommand;
    case "machine_worktree_cleanup": {
      const workspace = plainRecord(payload.workspace);
      if (!workspace || !hasStrings(workspace, ["machineId", "canonicalCwd"]) ||
          !hasStrings(payload, ["channelId", "scopeChannelId", "worktreePath"])) {
        throw new Error("PostgreSQL returned an invalid machine_worktree_cleanup command");
      }
      return { ...payload, type, requestId } as MachineDaemonWorktreeCleanupCommand;
    }
    case "machine_request_resolve":
      if (!optionalString(payload.daemonRequestId) || !["approve", "deny"].includes(String(payload.decision))) {
        throw new Error("PostgreSQL returned an invalid machine_request_resolve command");
      }
      return { ...payload, type: "machine_request_resolve", requestId } as MachineDaemonRequestResolveCommand;
    default:
      throw new Error(`PostgreSQL returned unsupported Machine Daemon command ${type}`);
  }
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
  const registeredWithoutLaunch = !optionalString(command.launchId) && registration !== undefined && registration !== null;
  if (!leaseUntil || (!optionalString(command.launchId) && !registeredWithoutLaunch) ||
      !runId || !instanceId || !executionKey || !agentId || !canonicalCwd) {
    return undefined;
  }
  const daemonPrincipal: MachineDaemonPrincipal = omitUndefined({
    ownerUserId: session.principal.ownerUserId,
    ownerEmail: session.principal.ownerEmail,
    machineId: session.principal.machineId,
    hostId: session.principal.hostId,
    hostName: session.principal.hostName || undefined,
    hostname: session.principal.hostname || undefined,
  });
  const startedForId = optionalString((command as unknown as { sourceMessageId?: unknown }).sourceMessageId) ??
    optionalString(command.context?.initialMessageSource?.messageId);
  const baseAuthUser = {
    id: session.principal.ownerUserId, email: session.principal.ownerEmail, name: session.principal.ownerEmail,
  };
  const readContext = (agentRun: Record<string, unknown>) =>
    readChannelLaunchContextForCaller(env, { ...baseAuthUser, agentRun } as unknown as AuthUser, {
      channelId: command.channelId, spaceId: command.spaceId, runId, startedForId,
    }).catch(() => undefined);

  const [authorized, prefetchedContext] = await Promise.all([
    admitMachineDaemonSpawn(env, daemonPrincipal, omitUndefined({
      requestId: command.requestId,
      spaceId: command.spaceId,
      channelId: command.channelId,
      runId,
      instanceId,
      executionKey,
      agentId,
      registration,
      canonicalCwd,
      managedKey: optionalString(command.workspace.managedKey),
      managementSpaceId: optionalString(command.managementSpaceId),
      remoteRepo: optionalString(command.remoteRepo),
    }), omitUndefined({ daemonId: daemonId || undefined, connectionEpoch })),
    includeLaunchContext
      ? readContext({
          agentId: instanceId, agentName: optionalString(command.agentName) ?? "Agent",
          runId, instanceId, executionKey, spaceId: command.spaceId, channelId: command.channelId,
          ownerUserId: session.principal.ownerUserId,
        })
      : Promise.resolve(undefined),
  ]);
  if (authorized instanceof Response) return undefined;
  const inlineAdmission: MachineDaemonInlineSpawnAdmission = {
    leaseUntil, token: authorized.token, expiresIn: authorized.expiresIn, principal: authorized.principal,
  };
  if (!includeLaunchContext) return { inlineAdmission };
  const admittedAgentId = optionalString(authorized.principal.agentId);
  const contextResult = admittedAgentId && admittedAgentId !== instanceId
    ? await readContext({ ...authorized.principal, ownerUserId: session.principal.ownerUserId })
    : prefetchedContext;
  return omitUndefined({
    inlineAdmission,
    inlineLaunchContext: contextResult?.ok ? boundedInlineLaunchContext(contextResult.context) : undefined,
    attachments: startedForAttachments(command, contextResult?.ok ? contextResult.context : undefined),
  });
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
    const spec = MACHINE_COMMAND_SPEC.get(command.type);
    if (spec) {
      if (command.type === "machine_quota_probe") {
        if (!session.capabilities.includes(spec.capability) || command.probe.connectionEpoch !== session.connectionEpoch) {
          throw new Error("Quota probe command does not match the capable active connection");
        }
      } else if (!session.capabilities.includes(spec.capability)) {
        throw new Error(`${spec.label} command does not match a capable connection`);
      }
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
          leasedCommand = omitUndefined({
            ...leasedCommand,
            inlineAdmission: inline.inlineAdmission,
            inlineLaunchContext: inline.inlineLaunchContext,
            attachments: attachments?.length ? attachments : undefined,
          }) as MachineDaemonSpawnCommand;
        }
      } catch (error) {
        warnErrorCode("Inline spawn admission fell back to HTTP preflight", error, { requestId });
      }
    }
    return leasedCommand;
  }));
}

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
