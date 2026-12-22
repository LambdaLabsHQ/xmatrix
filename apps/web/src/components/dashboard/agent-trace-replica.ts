import {
  parseAgentTraceOrder,
  rfc3339TimestampEpochNanoseconds,
  type ObservabilityEvent,
} from "@xmatrix/protocol";

type AgentTraceScope = { channelId: string; agentId: string; instanceId: string };

export type AgentTraceReplica = {
  scope: AgentTraceScope;
  events: ObservabilityEvent[];
  eventIds: string[];
  liveEventIds: string[];
};
export type AgentTraceReplicaMergeOptions = {
  maxEventsPerReplica?: number;
  source?: "history" | "live"
};
export type AgentTraceReplicaPurgeBoundary = {
  agentId?: string;
  channelIds?: readonly string[];
  instanceIds?: readonly string[]
};
export type AgentTraceReplicaHistoryReadState = {
  instanceId: string;
  phase: "loading" | "available" | "unavailable" | "expired" | "error"
};

const traceInstantCache = new WeakMap<ObservabilityEvent, bigint>();

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const traceScopeKey = (s: AgentTraceScope) => `${s.channelId}:${s.agentId}:${s.instanceId}`;
const tracePayloadRecord = (e: ObservabilityEvent) =>
  e.metadata?.payload && typeof e.metadata.payload === "object" ? (e.metadata.payload as Record<string, unknown>) : null;
const tracePayloadAgent = (e: ObservabilityEvent) => {
  const agent = tracePayloadRecord(e)?.agent;
  return agent && typeof agent === "object" ? (agent as Record<string, unknown>) : null;
};

export function traceEventChannelInstanceId(event: ObservabilityEvent): string | null {
  const agent = tracePayloadAgent(event);
  const id = agent?.instanceId || agent?.channelInstanceId;
  return isNonEmptyString(id) ? id : null;
}

export function compareAgentTraceEvents(left: ObservabilityEvent, right: ObservabilityEvent): number {
  const lo = parseAgentTraceOrder(left.traceOrder);
  const ro = parseAgentTraceOrder(right.traceOrder);
  if (lo && ro && lo.streamId === ro.streamId) return lo.sequence - ro.sequence;
  const lt = traceEventInstant(left);
  const rt = traceEventInstant(right);
  return lt !== rt ? (lt < rt ? -1 : 1) : left.id.localeCompare(right.id);
}

function traceEventInstant(event: ObservabilityEvent): bigint {
  const cached = traceInstantCache.get(event);
  if (cached !== undefined) return cached;
  const instant = rfc3339TimestampEpochNanoseconds(event.timestamp) ?? 0n;
  traceInstantCache.set(event, instant);
  return instant;
}

function traceEventScope(event: ObservabilityEvent): AgentTraceScope | null {
  if (event.metadata?.eventType !== "llm_trace") return null;
  const payloadChannel = tracePayloadRecord(event)?.channelId;
  const payloadAgentId = tracePayloadAgent(event)?.id;
  const channelId = event.channelId || (isNonEmptyString(payloadChannel) ? payloadChannel : undefined);
  const agentId = event.agentId || event.targetAgentId || (isNonEmptyString(payloadAgentId) ? payloadAgentId : undefined);
  const instanceId = traceEventChannelInstanceId(event);
  return channelId && agentId && instanceId ? { channelId, agentId, instanceId } : null;
}

export function mergeAgentTraceReplicas(
  current: AgentTraceReplica[], incoming: ObservabilityEvent[], options: AgentTraceReplicaMergeOptions = {},
): AgentTraceReplica[] {
  const source = options.source || "live";
  const replicas = new Map<string, AgentTraceReplica>(current.map((r) => [traceScopeKey(r.scope), r]));
  const touched = new Map<string, {
    scope: AgentTraceScope;
    byId: Map<string, ObservabilityEvent>;
    liveEventIds: Set<string>
  }>();

  for (const event of incoming) {
    const scope = traceEventScope(event);
    if (!scope) continue;
    const key = traceScopeKey(scope);
    let draft = touched.get(key);
    if (!draft) {
      const existing = replicas.get(key);
      draft = {
        scope: existing?.scope ?? scope,
        byId: new Map((existing?.events ?? []).map((i) => [i.id, i])),
        liveEventIds: new Set(existing?.liveEventIds ?? []),
      };
      touched.set(key, draft);
    }
    const order = parseAgentTraceOrder(event.traceOrder);
    const retainedOrder = parseAgentTraceOrder(draft.byId.values().next().value?.traceOrder);
    if (retainedOrder && (!order || retainedOrder.streamId !== order.streamId)) continue;
    if (order && !retainedOrder && draft.byId.size > 0) {
      draft.byId.clear();
      draft.liveEventIds.clear();
    }
    if (draft.byId.has(event.id) && (source === "history" || draft.liveEventIds.has(event.id))) continue;
    draft.byId.set(event.id, event);
    if (source === "live") draft.liveEventIds.add(event.id);
  }

  for (const [key, draft] of touched) {
    let events = Array.from(draft.byId.values()).sort(compareAgentTraceEvents);
    if (options.maxEventsPerReplica && events.length > options.maxEventsPerReplica) {
      events = events.slice(-options.maxEventsPerReplica);
    }
    const kept = new Set(events.map((e) => e.id));
    replicas.set(key, {
      scope: draft.scope, events,
      eventIds: events.map((e) => e.id),
      liveEventIds: Array.from(draft.liveEventIds).filter((id) => kept.has(id)),
    });
  }

  return Array.from(replicas.values()).sort((l, r) =>
    l.scope.channelId.localeCompare(r.scope.channelId)
    || l.scope.agentId.localeCompare(r.scope.agentId)
    || l.scope.instanceId.localeCompare(r.scope.instanceId),
  );
}

export function purgeAgentTraceReplicas(current: AgentTraceReplica[], boundary: AgentTraceReplicaPurgeBoundary): AgentTraceReplica[] {
  const agentId = boundary.agentId?.trim();
  const channelIds = new Set((boundary.channelIds || []).filter(isNonEmptyString));
  const instanceIds = new Set((boundary.instanceIds || []).filter(isNonEmptyString));
  if (!agentId && channelIds.size === 0 && instanceIds.size === 0) return current;
  const kept = current.filter((r) =>
    (Boolean(agentId) && r.scope.agentId !== agentId)
    || (channelIds.size > 0 && !channelIds.has(r.scope.channelId))
    || (instanceIds.size > 0 && !instanceIds.has(r.scope.instanceId)),
  );
  return kept.length === current.length ? current : kept;
}

export function purgeThirdPartyAgentTraceReplicas(current: AgentTraceReplica[], currentUserId: string): AgentTraceReplica[] {
  const owner = currentUserId.trim();
  return owner ? current.filter((r) => r.events.length > 0 && r.events.every((e) => e.workspaceUserId === owner)) : [];
}

export function visibleAgentTraceReplicasForHistoryReads(current: AgentTraceReplica[], reads: readonly AgentTraceReplicaHistoryReadState[]): AgentTraceReplica[] {
  return purgeAgentTraceReplicas(current, {
    instanceIds: reads.filter((r) => r.phase === "unavailable" || r.phase === "expired" || r.phase === "error").map((r) => r.instanceId),
  });
}
