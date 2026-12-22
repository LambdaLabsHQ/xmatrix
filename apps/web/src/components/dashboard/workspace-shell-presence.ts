/**
 * Pure presence / trace-matching helpers (no workspace UI view module imports).
 */
import {
  wspAgentInstanceDisplayStatus,
  wspAgentInstancePresenceLabel,
  wspIsAgentTraceEvent,
  wspIsOlderThan,
  wspPartitionChannelEventIndicesJson,
  wspPresenceDisplayStatus,
  wspPresenceStatusLabel,
  wspSortWorkEventIndices,
} from "#mbt/voice_workspace_models";
import { agentTraceExactInstanceIds, agentTraceInstanceIds } from "@/components/dashboard/agent-trace-target";
import { traceEventChannelInstanceId } from "@/components/dashboard/agent-trace-replica";
import type { AgentTraceTarget } from "./workspace-shell-message-model";
import {
  channelPresenceInstances,
  channelPresenceMember,
  isChannelResidentInstance,
  isLiveAgentStatus,
  type ChannelHumanMemberPresence,
  type ChannelMemberPresence,
  type ChannelSnapshot,
  type LiveChannel,
  type ObservabilityEvent,
  type SerializedAgent,
  type SerializedAgentInstance,
} from "@xmatrix/protocol";
import { formatRelativeAge } from "./time-display";
import { sameValue } from "../../lib/same-value";

export type PresentedChannelMemberPresence = ChannelMemberPresence |
  (Omit<ChannelHumanMemberPresence, "status"> & { status?: undefined });

export function isOnlinePresence(status: string | undefined): boolean {
  return isLiveAgentStatus(status);
}

/**
 * An Instance the Channel still shows: live, or resting until the next message
 * wakes it (docs/instance-sleep.md §5). The work dock and the Channel list
 * share this so neither drops a sleeping Instance the other keeps.
 */
export function isChannelResidentPresence(instance: Pick<SerializedAgentInstance, "status" | "rest">): boolean {
  return isChannelResidentInstance(instance);
}

export function isOlderThan(timestamp: string | undefined, maxAgeMs: number): boolean {
  return wspIsOlderThan(Date.parse(timestamp || ""), Date.now(), maxAgeMs);
}

export function relativeTime(value: string): string {
  return formatRelativeAge(value) ?? value;
}

type DisplayPresence = { status?: string; rest?: string; activity?: string; offlineReason?: string };

/** A socket can still be offline during a launch. Use the Hub's lifecycle
 * state for display only, never to decide whether a message can be sent. */
export function presenceDisplayStatus(presence: DisplayPresence): string {
  return wspPresenceDisplayStatus(presence.status ?? "", presence.rest ?? "", presence.offlineReason ?? "");
}

export function presenceStatusLabel(presence: DisplayPresence): string {
  return wspPresenceStatusLabel(
    presence.status ?? "",
    presence.rest ?? "",
    presence.activity ?? "",
    presence.offlineReason ?? "",
  );
}

export function agentInstancePresenceLabel(
  presence: DisplayPresence,
  usageLimit?: { severity: "limit" | "warning"; title: string },
): string {
  // The status column is one word wide; the full sentence is its hover title.
  return wspAgentInstancePresenceLabel(
    presence.status ?? "",
    presence.rest ?? "",
    presence.activity ?? "",
    presence.offlineReason ?? "",
    usageLimit?.severity ?? "",
  );
}

export function memberPresence(
  channel: ChannelSnapshot,
  member: string,
  agentsById?: Map<string, SerializedAgent>,
): PresentedChannelMemberPresence {
  const presence = channelPresenceMember(channel, member);
  if (presence) return presence;
  // No presence at all, or one that speaks only for Agents, says nothing of a person.
  if (member.startsWith("user:") && (channel.presence === undefined || channel.presence.humansCovered === false)) {
    return { kind: "user", activity: "Status unknown" };
  }
  const agent = agentsById?.get(member);
  if (agent) {
    return {
      kind: "agent",
      label: agent.name,
      email: agent.email,
      lastSeenAt: agent.lastSeenAt,
      instances: [],
    };
  }
  return (member.startsWith("user:")
    ? { kind: "user" as const, status: "offline" as const }
    : { kind: "agent" as const });
}

export function channelMembersByPresence(channel: LiveChannel): string[] {
  return [
    ...(channel.presence?.humans.keys() ?? []),
    ...channelPresenceInstances(channel.presence).map((instance) => instance.id),
  ];
}

export function isAgentTraceEvent(
  event: ObservabilityEvent,
  target: AgentTraceTarget,
  options: { ignoreInstanceScope?: boolean } = {},
): boolean {
  const instanceScoped = Boolean(target.instanceScoped);
  const ignoreScope = Boolean(options.ignoreInstanceScope);
  const instanceIds = instanceScoped && !ignoreScope ? (target.instanceIds ?? []) : [];
  const exactIds = instanceScoped && !ignoreScope ? agentTraceExactInstanceIds(target) : [];
  const eventInstanceId = instanceScoped && !ignoreScope ? (traceEventChannelInstanceId(event) ?? "") : "";
  return wspIsAgentTraceEvent(
    event.channelId ?? "",
    eventInstanceId,
    event.agentId ?? "",
    event.targetAgentId ?? "",
    event.agentName ?? "",
    target.channelId ?? "",
    instanceScoped,
    instanceIds,
    exactIds,
    target.id ?? "",
    target.name,
    ignoreScope,
  );
}

export function isLlmTraceEvent(event: ObservabilityEvent): boolean {
  return event.metadata?.eventType === "llm_trace";
}

export function isAgentLlmTraceEvent(
  event: ObservabilityEvent,
  target: AgentTraceTarget,
  options: { ignoreInstanceScope?: boolean } = {},
): boolean {
  return isLlmTraceEvent(event) && isAgentTraceEvent(event, target, options);
}

export function isAgentSpawnEvent(event: ObservabilityEvent, target: AgentTraceTarget): boolean {
  if (event.type !== "agent_spawn_started" && event.type !== "agent_spawn_finished") return false;
  return isAgentTraceEvent(event, target);
}

const sortedWorkEventsCache = new WeakMap<readonly ObservabilityEvent[], readonly ObservabilityEvent[]>();

function sortedWorkEventsOf(events: readonly ObservabilityEvent[]): readonly ObservabilityEvent[] {
  const cached = sortedWorkEventsCache.get(events);
  if (cached) return cached;
  const isWorkFlags = events.map(
    (event) =>
      event.metadata?.eventType === "llm_trace"
      || event.type === "agent_spawn_started"
      || event.type === "agent_spawn_finished",
  );
  const timestamps = events.map((event) => Date.parse(event.timestamp) || 0);
  const indices = wspSortWorkEventIndices(isWorkFlags, timestamps);
  const sorted = indices.map((idx) => events[idx]!);
  sortedWorkEventsCache.set(events, sorted);
  return sorted;
}

export function latestAgentWorkEvent(
  events: readonly ObservabilityEvent[],
  target: AgentTraceTarget,
  channelId?: string,
): ObservabilityEvent | undefined {
  const candidates = sortedWorkEventsOf(events);
  for (const event of candidates) {
    if (channelId && event.channelId && event.channelId !== channelId) continue;
    if (isAgentLlmTraceEvent(event, target) || isAgentSpawnEvent(event, target)) {
      return event;
    }
  }
  return undefined;
}

export function agentTraceEventPhase(event: ObservabilityEvent | undefined): string {
  const payload = event?.metadata?.payload;
  if (!payload || typeof payload !== "object") return "";
  const phase = (payload as Record<string, unknown>).phase;
  return typeof phase === "string" ? phase : "";
}

export function agentInstanceDisplayStatus({
  agentId,
  channelId,
  events,
  instance,
  fallbackStatus,
  name,
  activity,
}: {
  agentId?: string;
  channelId?: string;
  events: readonly ObservabilityEvent[];
  instance?: SerializedAgentInstance;
  fallbackStatus?: string;
  name: string;
  activity?: string;
}): string {
  const isLive = instance ? isLiveAgentStatus(instance.status) : false;
  const needsTrace = Boolean(
    instance
    && agentId
    && instance.status !== "offline"
    && !(isLive && (instance.runtimeState?.waiting || instance.runtimeState?.issue?.kind === "retrying"))
    && instance.status !== "busy"
    && fallbackStatus !== "busy",
  );
  let latestPhase = "";
  if (needsTrace && instance) {
    const target: AgentTraceTarget = {
      id: agentId,
      instanceId: instance.id,
      instanceIds: agentTraceInstanceIds(instance),
      exactInstanceIds: [instance.id],
      instanceScoped: true,
      connectedAt: instance.connectedAt,
      name,
      status: instance.status,
      activity: activity || presenceStatusLabel(instance),
    };
    latestPhase = agentTraceEventPhase(latestAgentWorkEvent(events, target, channelId));
  }
  return wspAgentInstanceDisplayStatus(
    instance !== undefined,
    instance?.status ?? "",
    instance?.rest ?? "",
    instance?.offlineReason ?? "",
    isLive,
    Boolean(instance?.runtimeState?.waiting),
    instance?.runtimeState?.issue?.kind === "retrying",
    fallbackStatus ?? "",
    Boolean(agentId),
    latestPhase,
  );
}

/**
 * Each Channel's view of the realtime events: those naming it, then those
 * naming no Channel, which every Channel's presence may read. A Channel whose
 * view holds the same events as in `previous` keeps that same array, so a
 * conversation row re-renders when its own Channel's events change, not on
 * every event anywhere in the Space.
 */
export function channelEventViews(
  events: readonly ObservabilityEvent[],
  channelIds: readonly string[],
  previous: ReadonlyMap<string, readonly ObservabilityEvent[]>,
): Map<string, readonly ObservabilityEvent[]> {
  const partitioned = JSON.parse(
    wspPartitionChannelEventIndicesJson(
      events.map((e) => e.channelId ?? ""),
      channelIds,
    ),
  ) as Record<string, number[]>;
  const views = new Map<string, readonly ObservabilityEvent[]>();
  for (const [channelId, indices] of Object.entries(partitioned)) {
    const view = indices.map((idx) => events[idx]!);
    const before = previous.get(channelId);
    views.set(channelId, before && sameValue(before, view) ? before : view);
  }
  return views;
}
