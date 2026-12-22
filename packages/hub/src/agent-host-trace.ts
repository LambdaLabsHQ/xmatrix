import {
  agentHostTraceBudgetCanJoin,
  agentHostTraceBudgetCanStart,
  agentHostTraceWaitMs as mbtAgentHostTraceWaitMs,
  parseAgentHostTraceLegacyCursor,
  sanitizeAgentHostTraceHistory as mbtSanitizeAgentHostTraceHistory,
  type MbtTraceCandidateInput,
} from "#mbt/domain_policies";
import {
  agentTraceOrderCursor,
  parseAgentTraceOrder,
  parseAgentTraceOrderCursor,
  plainRecord,
  rfc3339TimestampEpochNanoseconds,
  type ObservabilityEvent,
  utf8ByteLength,
} from "@xmatrix/protocol";
import type { AgentInstanceTraceHistoryResultMessage } from "@xmatrix/protocol/connections/agent-instance";

/** One page. Older retained history is read through `before` cursors. */
export const AGENT_HOST_TRACE_MAX_EVENTS = 500;
/** @testonly */
export const AGENT_HOST_TRACE_MAX_RESPONSE_BYTES = 900 * 1024;
/**
 * Host-encoded budget asked of the Agent host. Canonicalization adds scope
 * fields to every event, so the Hub page is cut again at the response bound.
 */
export const AGENT_HOST_TRACE_PAGE_MAX_BYTES = 512 * 1024;
export const AGENT_HOST_TRACE_REQUEST_TIMEOUT_MS = 5_000;
/**
 * Longest a live `since` read may wait on the Agent host for a newer event.
 * Matches the host's own bound; the request timeout is extended by the wait.
 */
export const AGENT_HOST_TRACE_MAX_WAIT_MS = 25_000;
/** @testonly */
export const AGENT_HOST_TRACE_MAX_PENDING_REQUESTS_PER_INSTANCE = 8;

/** Shared bounded accounting for the Runtime and legacy host request paths. */
export class AgentHostTraceRequestBudget {
  private readonly requests = new Map<string, { instanceId: string; waiters: number }>();
  private readonly requestsByInstance = new Map<string, number>();
  private totalWaiters = 0;

  tryStart(instanceId: string, requestId: string): boolean {
    if (!agentHostTraceBudgetCanStart(
      this.requests.has(requestId),
      this.requests.size,
      this.requestsByInstance.get(instanceId) ?? 0,
      this.totalWaiters,
    )) {
      return false;
    }
    this.requests.set(requestId, { instanceId, waiters: 1 });
    this.requestsByInstance.set(instanceId, (this.requestsByInstance.get(instanceId) ?? 0) + 1);
    this.totalWaiters += 1;
    return true;
  }

  tryJoin(requestId: string): boolean {
    const request = this.requests.get(requestId);
    if (!agentHostTraceBudgetCanJoin(
      request !== undefined,
      request?.waiters ?? 0,
      this.totalWaiters,
    )) {
      return false;
    }
    request!.waiters += 1;
    this.totalWaiters += 1;
    return true;
  }

  finish(requestId: string): void {
    const request = this.requests.get(requestId);
    if (!request) return;
    this.requests.delete(requestId);
    this.totalWaiters = Math.max(0, this.totalWaiters - request.waiters);
    const remainingForInstance = (this.requestsByInstance.get(request.instanceId) ?? 1) - 1;
    if (remainingForInstance > 0) {
      this.requestsByInstance.set(request.instanceId, remainingForInstance);
    } else {
      this.requestsByInstance.delete(request.instanceId);
    }
  }
}

export type AgentHostTraceAvailability = "available" | "unavailable" | "expired";

export interface AgentHostTraceBinding {
  instanceId: string;
  ownerUserId: string;
  agentId: string;
  agentName: string;
  channelId: string;
  allowedChannelIds?: readonly string[];
  /** Legacy only: retain bounded host channels for mandatory per-event authorization. */
  deferChannelAuthorization?: boolean;
  runId: string;
  machineId: string;
  hostId: string;
  channelInstanceId?: string;
  channelInstanceIdByChannel?: Readonly<Record<string, string>>;
}

export interface AgentHostTraceReadResult {
  availability: AgentHostTraceAvailability;
  /** No older retained event remains and nothing was evicted. */
  complete: boolean;
  /** Newest first in the negotiated order. */
  events: ObservabilityEvent[];
  /** Cursor for the next older page; null on the oldest or an unpaged read. */
  nextCursor?: string | null;
  reason?: "host_offline" | "host_timeout" | "host_expired" | "host_overloaded" |
    "invalid_host_response" | "host_paging_unsupported";
}

export interface AgentHostTraceReadRequest {
  maxEvents: number;
  receivedOrder?: boolean;
  since?: string;
  before?: string;
  /** Only with `since` and without `before`: wait up to this long for news. */
  waitMs?: number;
}

/** A wait is honoured only on a live delta and within the host's bound. */
export function agentHostTraceWaitMs(
  request: Pick<AgentHostTraceReadRequest, "since" | "before" | "waitMs">,
): number {
  return mbtAgentHostTraceWaitMs(
    Boolean(request.since),
    Boolean(request.before),
    typeof request.waitMs === "number",
    typeof request.waitMs === "number" ? request.waitMs : 0,
  );
}

export function unavailableAgentHostTrace(
  reason: AgentHostTraceReadResult["reason"] = "host_offline",
): AgentHostTraceReadResult {
  return { availability: "unavailable", complete: false, events: [], reason };
}

export function sanitizeAgentHostTraceHistory(
  message: AgentInstanceTraceHistoryResultMessage,
  binding: AgentHostTraceBinding,
  request: AgentHostTraceReadRequest,
): AgentHostTraceReadResult | undefined {
  try {
    const { maxEvents, since, before, receivedOrder } = request;
    if (!Array.isArray(message.events)) return undefined;
    const sinceOrder = receivedOrder ? parseAgentTraceOrderCursor(since) : undefined;
    const sinceEpochNs = since === undefined || sinceOrder
      ? undefined
      : agentHostTraceTimestampEpochNanoseconds(since);
    const beforeKey = before === undefined ? undefined : parseAgentHostTraceCursor(before, receivedOrder ?? false);
    const pagingHost = message.nextCursor !== undefined;
    const hasHostNextCursor = message.nextCursor !== undefined && message.nextCursor !== null;
    const hostNextCursor = typeof message.nextCursor === "string" ? message.nextCursor : "";
    const hostNextCursorValid = !hasHostNextCursor
      || (typeof message.nextCursor === "string" && parseAgentHostTraceCursor(message.nextCursor) !== undefined);

    const builtEvents: (ObservabilityEvent | undefined)[] = [];
    const candidates: MbtTraceCandidateInput[] = [];
    if (message.availability === "available" && message.events.length <= AGENT_HOST_TRACE_MAX_EVENTS) {
      for (let i = 0; i < message.events.length; i += 1) {
        const candidate = message.events[i];
        const rawId = typeof candidate?.id === "string" ? candidate.id : "";
        const rawTs = typeof candidate?.timestamp === "string" ? candidate.timestamp : "";
        const rawCh = typeof candidate?.channelId === "string" ? candidate.channelId : "";
        const epochNs = typeof candidate?.timestamp === "string"
          ? agentHostTraceTimestampEpochNanoseconds(candidate.timestamp)
          : undefined;
        const traceOrder = receivedOrder ? parseAgentTraceOrder(candidate?.traceOrder) : undefined;
        const metadata = plainRecord(candidate?.metadata);
        const payload = plainRecord(metadata?.payload);
        const isLlmTraceWithPayload = metadata?.eventType === "llm_trace" && payload !== undefined;

        let event: ObservabilityEvent | undefined;
        let encodedBytes = 0;
        const trimmedId = rawId.trim();
        const trimmedCh = rawCh.trim();
        if (
          trimmedId && trimmedId.length <= 160 &&
          trimmedCh && trimmedCh.length <= 180 &&
          epochNs !== undefined &&
          candidate?.type === "event_published" &&
          isLlmTraceWithPayload
        ) {
          event = {
            id: trimmedId,
            ...(traceOrder ? { traceOrder } : {}),
            type: "event_published",
            workspaceUserId: binding.ownerUserId,
            agentId: binding.agentId,
            agentName: binding.agentName,
            channelId: trimmedCh,
            metadata: {
              eventType: "llm_trace",
              payload: canonicalAgentHostTracePayload(payload, binding, trimmedCh),
            },
            timestamp: rawTs,
          };
          encodedBytes = utf8ByteLength(JSON.stringify(event));
        }
        builtEvents.push(event);
        candidates.push({
          index: i,
          id: rawId,
          timestamp: rawTs,
          epochNsStr: epochNs !== undefined ? epochNs.toString() : "",
          channelId: rawCh,
          eventType: typeof candidate?.type === "string" ? candidate.type : "",
          isLlmTraceWithPayload,
          hasTraceOrderField: candidate?.traceOrder !== undefined,
          hasValidTraceOrder: traceOrder !== undefined,
          traceOrderStreamId: traceOrder?.streamId ?? "",
          traceOrderSequence: traceOrder?.sequence ?? 0,
          encodedBytes,
        });
      }
    }

    const res = mbtSanitizeAgentHostTraceHistory({
      instanceIdMatches: message.instanceId === binding.instanceId,
      maxEventsValid: Number.isSafeInteger(maxEvents),
      maxEvents: Number.isSafeInteger(maxEvents) ? maxEvents : 0,
      availability: message.availability,
      complete: Boolean(message.complete),
      rawEventCount: message.events.length,
      pagingHost,
      hasHostNextCursor,
      hostNextCursorValid,
      hostNextCursor,
      receivedOrder: Boolean(receivedOrder),
      hasSince: since !== undefined,
      hasSinceOrder: sinceOrder !== undefined,
      sinceOrderStreamId: sinceOrder?.streamId ?? "",
      sinceOrderSequence: sinceOrder?.sequence ?? 0,
      sinceEpochNsStr: sinceEpochNs !== undefined ? sinceEpochNs.toString() : "",
      hasBefore: before !== undefined,
      hasBeforeOrder: beforeKey?.traceOrder !== undefined,
      beforeOrderStreamId: beforeKey?.traceOrder?.streamId ?? "",
      beforeOrderSequence: beforeKey?.traceOrder?.sequence ?? 0,
      beforeEpochNsStr: beforeKey && !beforeKey.traceOrder ? beforeKey.epochNanoseconds.toString() : "",
      beforeId: beforeKey && !beforeKey.traceOrder ? beforeKey.id : "",
      allowedChannelIds: binding.allowedChannelIds ? [...binding.allowedChannelIds] : [binding.channelId],
      deferChannelAuthorization: Boolean(binding.deferChannelAuthorization),
      candidates,
    });
    if (!res.valid) return undefined;

    const events: ObservabilityEvent[] = [];
    for (const idx of res.selectedIndices) {
      const ev = builtEvents[idx];
      if (ev) events.push(ev);
    }
    const oldest = res.useOldestEventCursor ? builtEvents[res.oldestSelectedIndex] : undefined;
    const nextCursor = res.useOldestEventCursor && oldest
      ? agentHostTraceCursor(oldest)
      : res.hasNextCursor
        ? res.nextCursor
        : null;
    return {
      availability: res.availability as AgentHostTraceAvailability,
      complete: res.complete,
      events,
      nextCursor,
      ...(res.reason !== undefined ? { reason: res.reason as AgentHostTraceReadResult["reason"] } : {}),
    };
  } catch {
    return undefined;
  }
}

interface AgentHostTraceCursorKey {
  epochNanoseconds: bigint;
  id: string;
  traceOrder?: NonNullable<ObservabilityEvent["traceOrder"]>;
}

/** Same cursor shape as the host: received stream position, or legacy `<timestamp>|<id>`. */
export function agentHostTraceCursor(event: Pick<ObservabilityEvent, "timestamp" | "id" | "traceOrder">): string {
  return event.traceOrder ? agentTraceOrderCursor(event.traceOrder) : `${event.timestamp}|${event.id}`;
}

export function parseAgentHostTraceCursor(value: unknown, receivedOrder?: boolean): AgentHostTraceCursorKey | undefined {
  const traceOrder = parseAgentTraceOrderCursor(value);
  if (traceOrder) return receivedOrder === false ? undefined : { epochNanoseconds: 0n, id: "", traceOrder };
  if (typeof value !== "string") return undefined;
  const legacy = parseAgentHostTraceLegacyCursor(value);
  if (!legacy) return undefined;
  const epochNanoseconds = agentHostTraceTimestampEpochNanoseconds(legacy.timestamp);
  if (epochNanoseconds === undefined) return undefined;
  return { epochNanoseconds, id: legacy.id };
}

export function canonicalAgentHostTracePayload(
  payload: Record<string, unknown>,
  binding: AgentHostTraceBinding,
  channelId: string,
): Record<string, unknown> {
  const channelInstanceId = binding.channelInstanceIdByChannel &&
      Object.prototype.hasOwnProperty.call(binding.channelInstanceIdByChannel, channelId)
    ? binding.channelInstanceIdByChannel[channelId]
    : binding.channelInstanceId;
  const canonicalScope = {
    owner: binding.ownerUserId,
    user: binding.ownerUserId,
    ownerId: binding.ownerUserId,
    ownerUserId: binding.ownerUserId,
    workspaceUserId: binding.ownerUserId,
    userId: binding.ownerUserId,
    agentId: binding.agentId,
    targetAgentId: binding.agentId,
    instanceId: binding.instanceId,
    runtimeInstanceId: binding.instanceId,
    channelInstanceId,
    runId: binding.runId,
    channelId,
    machineId: binding.machineId,
    hostId: binding.hostId,
    // The trace binding has no workspace/Space authority. Never retain a
    // provider-supplied value that could be mistaken for one.
    workspaceId: undefined,
    spaceId: undefined,
  };
  return {
    ...payload,
    ...canonicalScope,
    scope: { ...plainRecord(payload.scope), ...canonicalScope },
    agent: {
      ...plainRecord(payload.agent),
      ...canonicalScope,
      id: binding.agentId,
      name: binding.agentName,
    },
  };
}

/** Exact timestamp profile shared with the Rust Agent host trace store. */
export function agentHostTraceTimestampEpochNanoseconds(value: unknown): bigint | undefined {
  return rfc3339TimestampEpochNanoseconds(value);
}

/** A live watermark is a host position for new reads, or a legacy timestamp. */
export function validAgentHostTraceSince(value: string, receivedOrder?: boolean): boolean {
  return (receivedOrder === true && parseAgentTraceOrderCursor(value) !== undefined) || agentHostTraceTimestampEpochNanoseconds(value) !== undefined;
}
