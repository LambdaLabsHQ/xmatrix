import {
  buildAgentTraceResult,
  buildChannelMessageTraceStream,
  buildTraceStatusFallback,
} from "#mbt/dashboard_models";
import { compareAgentTraceEvents } from "./agent-trace-replica";
import type { ChannelMessage, ObservabilityEvent } from "@xmatrix/protocol";

type AgentTraceTargetLike = {
  id?: string;
  name: string;
  status?: string;
  activity?: string;
  connectedAt?: string;
  instanceIds?: string[];
  instanceScoped?: boolean;
};

export type AgentTraceTimelineItem = {
  timestamp: number;
  title: string;
  body: string;
  kind: "input" | "output" | "tool" | "error" | "status" | "runtime";
  fields?: AgentTraceTimelineField[];
  blocks?: AgentTraceTimelineBlock[];
};

export type AgentTraceTimelineField = {
  label: string;
  value: string;
};

export type AgentTraceTimelineBlock = {
  label: string;
  text: string;
  format: "text" | "json" | "diff";
  collapsed?: boolean;
};

type AgentTraceHeaderStatus = {
  tone: "error" | "warning";
  title: string;
  detail: string;
};

type CachedTraceResult = {
  items: AgentTraceTimelineItem[];
  headerStatus: AgentTraceHeaderStatus | null;
};

const resultCache = new WeakMap<readonly ObservabilityEvent[], CachedTraceResult>();
const timestampCache = new WeakMap<ObservabilityEvent, number>();
const payloadJsonCache = new WeakMap<ObservabilityEvent, string>();

function eventTimestamp(event: ObservabilityEvent): number {
  const cached = timestampCache.get(event);
  if (cached !== undefined) return cached;
  const ts = Date.parse(event.timestamp) || Date.now();
  timestampCache.set(event, ts);
  return ts;
}

function eventPayloadJson(event: ObservabilityEvent): string {
  const cached = payloadJsonCache.get(event);
  if (cached !== undefined) return cached;
  const payload = event.metadata?.payload;
  const encoded = payload && typeof payload === "object" ? JSON.stringify(payload) : "";
  payloadJsonCache.set(event, encoded);
  return encoded;
}

function asTraceKind(kind: string): AgentTraceTimelineItem["kind"] {
  if (
    kind === "input" ||
    kind === "output" ||
    kind === "tool" ||
    kind === "error" ||
    kind === "status"
  ) {
    return kind;
  }
  return "runtime";
}

function asBlockFormat(format: string): AgentTraceTimelineBlock["format"] {
  if (format === "json" || format === "diff") return format;
  return "text";
}

function computeTraceResult(events: ObservabilityEvent[]): CachedTraceResult {
  const cached = resultCache.get(events);
  if (cached) return cached;

  const hasTraceOrder = events.some((event) => Boolean(event.traceOrder));
  const ordered = hasTraceOrder ? events : [...events].sort(compareAgentTraceEvents);
  const rawEvents = ordered.map((event) => ({
    id: event.id,
    timestamp: eventTimestamp(event),
    hasSequence: event.traceOrder?.sequence !== undefined,
    sequence: event.traceOrder?.sequence ?? 0,
    payloadJson: eventPayloadJson(event),
  }));

  const mbtResult = buildAgentTraceResult(rawEvents, hasTraceOrder);
  const items: AgentTraceTimelineItem[] = mbtResult.items.map((item) => ({
    timestamp: item.timestamp,
    title: item.title,
    body: item.body,
    kind: asTraceKind(item.kind),
    fields: item.hasFields ? item.fields.map((f) => ({ label: f.label, value: f.value })) : undefined,
    blocks: item.hasBlocks
      ? item.blocks.map((b) => ({
          label: b.label,
          text: b.text,
          format: asBlockFormat(b.format),
          collapsed: b.collapsed,
        }))
      : undefined,
  }));

  const headerStatus: AgentTraceHeaderStatus | null = mbtResult.headerStatus
    ? {
        tone: mbtResult.headerStatus.tone === "warning" ? "warning" : "error",
        title: mbtResult.headerStatus.title,
        detail: mbtResult.headerStatus.detail,
      }
    : null;

  const result: CachedTraceResult = { items, headerStatus };
  resultCache.set(events, result);
  return result;
}

export function buildAgentConversationTraceTimeline(
  history: ChannelMessage[],
  target: AgentTraceTargetLike,
  events: ObservabilityEvent[]
): AgentTraceTimelineItem[] {
  void history;
  void target;
  return computeTraceResult(events).items;
}

export function buildAgentChannelMessageTraceStream(
  history: ChannelMessage[],
  target: AgentTraceTargetLike,
  since?: string
): string {
  const sinceTime = since ? new Date(since).getTime() : 0;
  return buildChannelMessageTraceStream(
    history.map((message) => ({
      isAgent: message.from.kind === "agent",
      sentAtMs: new Date(message.sentAt).getTime(),
      instanceId: message.from.instanceId ?? "",
      identityId: message.from.identityId ?? "",
      label: message.from.label ?? "",
      agentName: message.from.agentName ?? "",
      body: message.body ?? "",
    })),
    {
      id: target.id ?? "",
      name: target.name,
      status: target.status ?? "",
      activity: target.activity ?? "",
      instanceIds: target.instanceIds ?? [],
      instanceScoped: Boolean(target.instanceScoped),
    },
    Boolean(since),
    Number.isFinite(sinceTime) ? sinceTime : 0,
  );
}

export function buildAgentTraceStatusFallback(target: AgentTraceTargetLike): string {
  return buildTraceStatusFallback(target.status ?? "", target.activity ?? "");
}

export function buildAgentTraceHeaderStatus(events: ObservabilityEvent[]): AgentTraceHeaderStatus | null {
  return computeTraceResult(events).headerStatus;
}
