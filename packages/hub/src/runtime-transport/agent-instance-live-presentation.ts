import { computeLiveOverlayFields, computeSerializeAgentFields } from "#mbt/runtime_policies";
import {
  ChannelPresenceConflict,
  decodeChannelSnapshot,
  emptyChannelPresence,
  encodeChannelSnapshot,
  presenceInstanceId,
  reduceChannelPresence,
  withRegistrationQuota,
  type AgentInstancePresence,
  type LiveChannel,
  type LlmUsage,
  type SerializedAgent,
  type SerializedAgentInstance,
  type SerializedChannel,
} from "@xmatrix/protocol";
import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  agentSummaryPresentation,
  sanitizeAgentInstancePresentation,
  type AgentInstancePresentation,
} from "./agent-instance-presentation";
import { omitUndefined } from "./relay-socket-port-shared";

export interface AgentInstanceLivePresenceSession {
  principal: Pick<AgentInstanceRuntimeSession["principal"], "ownerUserId" | "agentId" | "agentName" | "runId" | "channelId">;
  run: Pick<
    AgentInstanceRuntimeSession["run"],
    "runId" | "agentId" | "instanceId" | "channelId" | "channelInstanceId" | "machineId" | "hostId" | "cwd" | "repository" | "status" | "instanceStatus"
  >;
  connectedAt: string;
  lastSeenAt: string;
  presentation?: AgentInstancePresentation;
}

type OverlayInput = {
  reason: "connect" | "update" | "disconnect";
  session: Readonly<AgentInstanceLivePresenceSession>;
  status?: SerializedAgentInstance["status"];
  offlineReason?: SerializedAgentInstance["offlineReason"];
};

function runLocationFields(run: AgentInstanceLivePresenceSession["run"]) {
  return omitUndefined({
    machineId: run.machineId || undefined,
    hostId: run.hostId || undefined,
    cwd: run.cwd || undefined,
    repository: run.repository || undefined,
  });
}

function agentSessionMetadata(
  runId: string,
  presentation?: Readonly<AgentInstancePresentation>,
  executionKey?: string,
): Record<string, unknown> {
  return omitUndefined({
    runId,
    executionKey: executionKey || undefined,
    workspace: presentation?.workspace || undefined,
    workspaceName: presentation?.workspaceName || undefined,
  });
}

export function overlayAgentPresenceOnChannel(channel: SerializedChannel, input: OverlayInput): SerializedChannel {
  return encodeChannelSnapshot(overlayAgentPresenceSnapshot(decodeChannelSnapshot(channel), input));
}

export function overlayAgentPresenceSnapshot(channel: LiveChannel, input: OverlayInput): LiveChannel {
  try {
    return overlayBoundInstance(channel, input);
  } catch (error) {
    if (!(error instanceof ChannelPresenceConflict) && !(error instanceof TypeError)) throw error;
    console.error("[presence] rejected_live_session", channel.id, input.session.run.instanceId);
    return channel;
  }
}

function overlayBoundInstance(channel: LiveChannel, input: OverlayInput): LiveChannel {
  const { reason, session } = input;
  const id = presenceInstanceId(session.run.instanceId);
  const presence = channel.presence ?? emptyChannelPresence(channel.id);
  if (reason === "disconnect") {
    return { ...channel, presence: reduceChannelPresence(presence, { type: "remove", instanceId: id }) };
  }
  const existing = presence.instances.get(id);
  if (!existing) {
    console.warn("[presence] unbound_live_instance", channel.id, id);
    return channel;
  }
  const fields = computeLiveOverlayFields({
    sessionChannelInstanceId: session.run.channelInstanceId,
    existingChannelInstanceId: existing.channelInstanceId,
    existingAgentName: existing.agentName,
    sessionAgentName: session.principal.agentName,
    existingLabel: existing.label,
    existingConnectedAt: existing.connectedAt,
    sessionConnectedAt: session.connectedAt,
    sessionLastSeenAt: session.lastSeenAt,
    nowIso: new Date().toISOString(),
    inputStatus: input.status,
    runInstanceStatus: session.run.instanceStatus,
    inputOfflineReason: input.offlineReason,
  });
  if (!fields.ok) throw new ChannelPresenceConflict(channel.id);
  const reported = sanitizeAgentInstancePresentation(session.presentation) || {};
  const next: AgentInstancePresence = {
    ...existing,
    ...reported,
    id,
    channelId: channel.id,
    channelInstanceId: fields.channelInstanceId,
    agentName: fields.agentName,
    label: fields.label,
    connectedAt: fields.connectedAt,
    lastSeenAt: fields.lastSeenAt,
    status: fields.status as SerializedAgentInstance["status"],
    rest: undefined,
    offlineReason: fields.offlineReason as SerializedAgentInstance["offlineReason"],
    usage: withRegistrationQuota(reported.usage, existing.usage),
    ...runLocationFields(session.run),
  };
  return { ...channel, presence: reduceChannelPresence(presence, { type: "upsert", source: "live", authoritative: true, instance: next }) };
}

export function serializeAgentFromSession(
  session: Readonly<AgentInstanceRuntimeSession>,
  presentation: Readonly<AgentInstancePresentation> | undefined = session.presentation,
  status: SerializedAgentInstance["status"] = session.run.instanceStatus,
  offlineReason?: SerializedAgentInstance["offlineReason"],
): SerializedAgent {
  return serializeAgentFromLivePresence(session, omitUndefined({
    presentation,
    status,
    offlineReason,
    metadata: agentSessionMetadata(session.principal.runId, presentation, session.principal.executionKey),
  }));
}

export function agentPresenceCard(
  session: Readonly<AgentInstanceLivePresenceSession>,
  input: {
    status?: SerializedAgentInstance["status"];
    offlineReason?: SerializedAgentInstance["offlineReason"];
    registrationQuota?: LlmUsage;
    executionKey?: string;
  } = {},
): Extract<HumanServerMessage, { type: "enhanced_presence" }> {
  const status = input.status ?? session.run.instanceStatus;
  const usage = withRegistrationQuota(session.presentation?.usage, input.registrationQuota);
  const { usage: _instanceUsage, ...presentation } = session.presentation ?? {};
  return {
    type: "enhanced_presence",
    agent: {
      ...serializeAgentFromLivePresence(session, omitUndefined({
        presentation: omitUndefined({ ...presentation, usage }),
        status,
        offlineReason: input.offlineReason,
        metadata: agentSessionMetadata(session.principal.runId, presentation, input.executionKey),
      })),
      status,
    },
  };
}

export function serializeAgentFromLivePresence(
  session: Readonly<AgentInstanceLivePresenceSession>,
  input: {
    presentation?: Readonly<AgentInstancePresentation>;
    status?: SerializedAgentInstance["status"];
    offlineReason?: SerializedAgentInstance["offlineReason"];
    metadata?: Record<string, unknown>;
  } = {},
): SerializedAgent {
  const presentation = sanitizeAgentInstancePresentation(input.presentation ?? session.presentation);
  const fields = computeSerializeAgentFields({
    agentName: session.principal.agentName,
    sessionChannelInstanceId: session.run.channelInstanceId,
    inputStatus: input.status,
    runInstanceStatus: session.run.instanceStatus,
    inputOfflineReason: input.offlineReason,
  });
  const status = fields.status as SerializedAgentInstance["status"];
  const offline = fields.offlineReason ? { offlineReason: fields.offlineReason as SerializedAgentInstance["offlineReason"] } : {};
  return {
    id: session.principal.agentId,
    instanceId: session.run.instanceId,
    channelInstanceId: fields.channelInstanceId,
    userId: session.principal.ownerUserId,
    name: session.principal.agentName,
    type: "agent",
    lifetime: "short",
    email: "",
    metadata: input.metadata ?? { runId: session.principal.runId },
    connectedAt: session.connectedAt,
    lastSeenAt: session.lastSeenAt,
    status,
    ...offline,
    ...agentSummaryPresentation(presentation),
    instances: [{
      ...presentation,
      id: session.run.instanceId,
      channelInstanceId: fields.channelInstanceId,
      channelId: session.run.channelId,
      label: fields.label,
      status,
      ...offline,
      connectedAt: session.connectedAt,
      lastSeenAt: session.lastSeenAt,
      ...runLocationFields(session.run),
    }],
  };
}
