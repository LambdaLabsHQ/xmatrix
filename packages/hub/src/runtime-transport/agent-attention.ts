import { isPlainRecord, type PageEditCursorAnchor } from "@xmatrix/protocol";
import type { Context } from "hono";
import type { AgentRunPrincipal } from "../auth";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import type { Env } from "../types";
import { boundedText } from "./live-output-watches";
import { relayRuntimeOwnerCellName } from "./runtime-cell-locator";
import { deliverToAudience, runtimeJsonRequest } from "./runtime-principal-delivery";
import { isNonNegativeSafeInt, omitUndefined } from "./relay-socket-port-shared";

export const RELAY_RUNTIME_AGENT_ATTENTION_PATH = "/internal/product/agent-attention";
export const RUNTIME_AGENT_ATTENTION_URL = `https://relay-runtime${RELAY_RUNTIME_AGENT_ATTENTION_PATH}`;
export const RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH = "/internal/product/agent-channel-anchor";
export const RUNTIME_AGENT_CHANNEL_ANCHOR_URL = `https://relay-runtime${RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH}`;

const MAX_CHAR_OFFSET = 10_000_000;
const VALID_CONTAINER_KINDS = new Set<string>(["channel", "page"]);
const VALID_HTTP_VERBS = new Set<string>(["reading", "editing", "writing"]);
const VALID_HTTP_SOURCES = new Set<string>(["explicit_read", "explicit_write"]);

export interface AgentChannelAnchorQuery {
  readonly instanceId: string;
  readonly channelId?: string;
}

export type AgentAttentionContainerKind = "channel" | "page";
export type AgentAttentionVerb = "reading" | "editing" | "writing";

export interface AgentAttentionDelivery {
  containerKind: AgentAttentionContainerKind;
  containerId: string;
  instanceId: string;
  actorName?: string;
  blockId: string;
  charOffset?: number;
  charEnd?: number;
  verb: AgentAttentionVerb;
  source: "explicit_read" | "explicit_write";
  object?: string;
}

function parseBoundedOffset(value: unknown): number | undefined {
  return isNonNegativeSafeInt(value) && value <= MAX_CHAR_OFFSET ? value : undefined;
}

export function parseAgentChannelAnchorQuery(value: unknown): AgentChannelAnchorQuery | undefined {
  if (!isPlainRecord(value) || !boundedText(value.instanceId, 200)) return undefined;
  if (value.channelId !== undefined && !boundedText(value.channelId, 180)) return undefined;
  return omitUndefined({ instanceId: value.instanceId, channelId: typeof value.channelId === "string" ? value.channelId : undefined });
}

export function parseAgentAttentionDelivery(value: unknown): AgentAttentionDelivery | undefined {
  if (!isPlainRecord(value)) return undefined;
  const containerKind = value.containerKind === undefined ? "channel" : value.containerKind;
  const containerId = value.containerId ?? value.channelId;
  if (typeof containerKind !== "string" || !VALID_CONTAINER_KINDS.has(containerKind) ||
      !boundedText(containerId, 180) || !boundedText(value.instanceId, 200) || !boundedText(value.blockId, 300) ||
      typeof value.verb !== "string" || !VALID_HTTP_VERBS.has(value.verb) ||
      typeof value.source !== "string" || !VALID_HTTP_SOURCES.has(value.source)) {
    return undefined;
  }
  if (value.actorName !== undefined && !boundedText(value.actorName, 120)) return undefined;
  if (value.object !== undefined && !boundedText(value.object, 160)) return undefined;
  const charOffset = value.charOffset === undefined ? undefined : parseBoundedOffset(value.charOffset);
  if (value.charOffset !== undefined && charOffset === undefined) return undefined;
  const charEnd = value.charEnd === undefined ? undefined : parseBoundedOffset(value.charEnd);
  if (value.charEnd !== undefined && (charEnd === undefined || (charOffset !== undefined && charEnd < charOffset))) return undefined;
  return omitUndefined({
    containerKind: containerKind as AgentAttentionContainerKind,
    containerId,
    instanceId: value.instanceId,
    blockId: value.blockId,
    charOffset,
    charEnd,
    verb: value.verb as AgentAttentionVerb,
    source: value.source as "explicit_read" | "explicit_write",
    actorName: typeof value.actorName === "string" ? value.actorName : undefined,
    object: typeof value.object === "string" ? value.object : undefined,
  });
}

export function notifyAgentBlockAttention(
  env: Env,
  input: AgentAttentionDelivery & { ownerUserId: string },
  scheduleBackground?: (task: Promise<unknown>) => void,
): void {
  if (!env.RELAY_RUNTIME || !input.ownerUserId.trim() || !input.instanceId.trim() ||
      !input.containerId.trim() || !input.blockId.trim()) return;
  const { ownerUserId, ...payload } = input;
  const task = deliverToAudience({
    env,
    label: "Agent attention",
    audience: { humans: [], instanceOwners: [ownerUserId] },
    request: () => runtimeJsonRequest(RUNTIME_AGENT_ATTENTION_URL, payload),
  }).catch(() => undefined);
  scheduleBackground?.(task);
}

export async function readAgentChannelAnchor(
  env: Env,
  input: { readonly ownerUserId: string; readonly instanceId: string; readonly channelId: string },
): Promise<PageEditCursorAnchor | undefined> {
  if (!env.RELAY_RUNTIME || !input.ownerUserId.trim() || !input.instanceId.trim() || !input.channelId.trim()) return undefined;
  try {
    const cellName = relayRuntimeOwnerCellName(input.ownerUserId);
    if (!cellName) return undefined;
    const response = await relayRuntimeCellNamed(env, cellName).fetch(
      runtimeJsonRequest(RUNTIME_AGENT_CHANNEL_ANCHOR_URL, { instanceId: input.instanceId, channelId: input.channelId }),
    );
    if (!response.ok) return undefined;
    const body = await response.json().catch(() => null);
    if (!isPlainRecord(body) || !isPlainRecord(body.anchor) || !boundedText(body.anchor.blockId, 300)) return undefined;
    return omitUndefined({ blockId: body.anchor.blockId, charOffset: parseBoundedOffset(body.anchor.charOffset) });
  } catch {
    return undefined;
  }
}

function backgroundScheduler(c: Context<{ Bindings: Env }>): ((task: Promise<unknown>) => void) | undefined {
  try {
    const ctx = c.executionCtx;
    if (ctx && typeof ctx.waitUntil === "function") return (task) => ctx.waitUntil(task);
  } catch {
    // No executionCtx in unit test contexts.
  }
  return undefined;
}

export function scheduleAgentRunAttention(
  c: Context<{ Bindings: Env }>,
  run: Pick<AgentRunPrincipal, "ownerUserId" | "instanceId" | "agentName"> | undefined,
  input: {
    containerKind?: AgentAttentionContainerKind;
    containerId?: string;
    channelId?: string;
    blockId: string;
    charOffset?: number;
    charEnd?: number;
    verb: AgentAttentionVerb;
    source?: "explicit_read" | "explicit_write";
    object?: string;
  },
): void {
  const containerId = input.containerId ?? input.channelId ?? "";
  if (!run?.instanceId || !containerId) return;
  notifyAgentBlockAttention(
    c.env,
    omitUndefined({
      ownerUserId: run.ownerUserId,
      instanceId: run.instanceId,
      actorName: run.agentName || undefined,
      containerKind: input.containerKind ?? "channel",
      containerId,
      blockId: input.blockId,
      charOffset: input.charOffset,
      charEnd: input.charEnd,
      verb: input.verb,
      source: input.source ?? (input.verb === "reading" ? "explicit_read" : "explicit_write"),
      object: input.object || undefined,
    }),
    backgroundScheduler(c),
  );
}

export function recordChannelBlockAttention(
  c: Context<{ Bindings: Env }>,
  run: Pick<AgentRunPrincipal, "ownerUserId" | "instanceId" | "agentName"> | undefined,
  channelId: string,
  blockId: string,
  verb: AgentAttentionVerb,
  options?: { readonly charOffset?: number; readonly charEnd?: number },
): void {
  scheduleAgentRunAttention(c, run, omitUndefined({
    channelId, blockId, verb, charOffset: options?.charOffset, charEnd: options?.charEnd,
  }));
}
