import { isPlainRecord, type PageEditCursorAnchor } from "@xmatrix/protocol";
import type { Context } from "hono";
import type { AgentRunPrincipal } from "../auth";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import type { Env } from "../types";
import { boundedText } from "./live-output-watches";
import { relayRuntimeOwnerCellName } from "./runtime-cell-locator";
import { deliverToAudience, runtimeJsonRequest } from "./runtime-principal-delivery";

/** Internal RelayRuntime route carrying system-level Agent read/write attention signals. */
export const RELAY_RUNTIME_AGENT_ATTENTION_PATH = "/internal/product/agent-attention";
export const RUNTIME_AGENT_ATTENTION_URL = `https://relay-runtime${RELAY_RUNTIME_AGENT_ATTENTION_PATH}`;

/** Internal RelayRuntime route querying an Agent Instance's last attended Channel cursor anchor. */
export const RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH = "/internal/product/agent-channel-anchor";
export const RUNTIME_AGENT_CHANNEL_ANCHOR_URL = `https://relay-runtime${RELAY_RUNTIME_AGENT_CHANNEL_ANCHOR_PATH}`;

export interface AgentChannelAnchorQuery {
  readonly instanceId: string;
  readonly channelId?: string;
}

/** Validates an internal query for an Agent Instance's last Channel cursor anchor. */
export function parseAgentChannelAnchorQuery(value: unknown): AgentChannelAnchorQuery | undefined {
  if (!isPlainRecord(value) || !boundedText(value.instanceId, 200)) return undefined;
  if (value.channelId !== undefined && !boundedText(value.channelId, 180)) return undefined;
  return {
    instanceId: value.instanceId,
    ...(typeof value.channelId === "string" ? { channelId: value.channelId } : {}),
  };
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

const VALID_CONTAINER_KINDS = new Set<string>(["channel", "page"]);
const VALID_HTTP_VERBS = new Set<string>(["reading", "editing", "writing"]);
const VALID_HTTP_SOURCES = new Set<string>(["explicit_read", "explicit_write"]);

/** Strictly validates an internal cross-worker Agent attention delivery payload. */
export function parseAgentAttentionDelivery(value: unknown): AgentAttentionDelivery | undefined {
  if (!isPlainRecord(value)) return undefined;
  const containerKind = value.containerKind === undefined ? "channel" : value.containerKind;
  const containerId = value.containerId ?? value.channelId;
  if (typeof containerKind !== "string" || !VALID_CONTAINER_KINDS.has(containerKind) ||
      !boundedText(containerId, 180) || !boundedText(value.instanceId, 200) ||
      !boundedText(value.blockId, 300)) {
    return undefined;
  }
  if (typeof value.verb !== "string" || !VALID_HTTP_VERBS.has(value.verb)) return undefined;
  if (typeof value.source !== "string" || !VALID_HTTP_SOURCES.has(value.source)) return undefined;
  const actorName = value.actorName !== undefined
    ? (boundedText(value.actorName, 120) ? value.actorName : undefined)
    : undefined;
  if (value.actorName !== undefined && !actorName) return undefined;
  const object = value.object !== undefined
    ? (boundedText(value.object, 160) ? value.object : undefined)
    : undefined;
  if (value.object !== undefined && !object) return undefined;
  let charOffset: number | undefined;
  if (value.charOffset !== undefined) {
    if (typeof value.charOffset !== "number" || !Number.isSafeInteger(value.charOffset) || value.charOffset < 0 || value.charOffset > 10_000_000) {
      return undefined;
    }
    charOffset = value.charOffset;
  }
  let charEnd: number | undefined;
  if (value.charEnd !== undefined) {
    if (typeof value.charEnd !== "number" || !Number.isSafeInteger(value.charEnd) || value.charEnd < 0 || value.charEnd > 10_000_000) {
      return undefined;
    }
    if (charOffset !== undefined && value.charEnd < charOffset) return undefined;
    charEnd = value.charEnd;
  }
  return {
    containerKind: containerKind as AgentAttentionContainerKind,
    containerId,
    instanceId: value.instanceId,
    blockId: value.blockId,
    ...(charOffset !== undefined ? { charOffset } : {}),
    ...(charEnd !== undefined ? { charEnd } : {}),
    verb: value.verb as AgentAttentionVerb,
    source: value.source as "explicit_read" | "explicit_write",
    ...(actorName ? { actorName } : {}),
    ...(object ? { object } : {}),
  };
}

/**
 * Best-effort system-level notification to an Agent Instance's owner cell after an
 * authorized Hub read or write succeeds. Never writes to PostgreSQL, never wakes
 * an Agent, and never blocks or fails the caller's HTTP response.
 */
export function notifyAgentBlockAttention(
  env: Env,
  input: AgentAttentionDelivery & { ownerUserId: string },
  scheduleBackground?: (task: Promise<unknown>) => void,
): void {
  if (!env.RELAY_RUNTIME || !input.ownerUserId.trim() || !input.instanceId.trim() ||
      !input.containerId.trim() || !input.blockId.trim()) {
    return;
  }
  const { ownerUserId, ...payload } = input;
  const task = deliverToAudience({
    env,
    label: "Agent attention",
    audience: { humans: [], instanceOwners: [ownerUserId] },
    request: () => runtimeJsonRequest(RUNTIME_AGENT_ATTENTION_URL, payload),
  }).catch(() => undefined);
  if (scheduleBackground) {
    scheduleBackground(task);
  }
}

/**
 * Best-effort read of an Agent Instance's current Channel cursor anchor (`blockId` + `charOffset`)
 * from its owner's RelayRuntime cell right before committing a Page edit. Never throws or blocks
 * Page edits if the cell is unreachable or has no anchor for `channelId`.
 */
export async function readAgentChannelAnchor(
  env: Env,
  input: { readonly ownerUserId: string; readonly instanceId: string; readonly channelId: string },
): Promise<PageEditCursorAnchor | undefined> {
  if (!env.RELAY_RUNTIME || !input.ownerUserId.trim() || !input.instanceId.trim() || !input.channelId.trim()) {
    return undefined;
  }
  try {
    const cellName = relayRuntimeOwnerCellName(input.ownerUserId);
    if (!cellName) return undefined;
    const response = await relayRuntimeCellNamed(env, cellName).fetch(
      runtimeJsonRequest(RUNTIME_AGENT_CHANNEL_ANCHOR_URL, {
        instanceId: input.instanceId,
        channelId: input.channelId,
      }),
    );
    if (!response.ok) return undefined;
    const body = await response.json().catch(() => null);
    if (!isPlainRecord(body) || !isPlainRecord(body.anchor)) return undefined;
    const raw = body.anchor;
    if (!boundedText(raw.blockId, 300)) return undefined;
    const charOffset =
      typeof raw.charOffset === "number"
      && Number.isSafeInteger(raw.charOffset)
      && raw.charOffset >= 0
      && raw.charOffset <= 10_000_000
        ? raw.charOffset
        : undefined;
    return {
      blockId: raw.blockId,
      ...(charOffset !== undefined ? { charOffset } : {}),
    };
  } catch {
    return undefined;
  }
}

/** Extracts Cloudflare Worker `waitUntil` safely when available (tests often omit `executionCtx`). */
function backgroundScheduler(c: Context<{ Bindings: Env }>): ((task: Promise<unknown>) => void) | undefined {
  try {
    const ctx = c.executionCtx;
    if (ctx && typeof ctx.waitUntil === "function") {
      return (task) => ctx.waitUntil(task);
    }
  } catch {
    // No executionCtx in unit test contexts.
  }
  return undefined;
}

/**
 * Emits a permission-gated system-level cursor update for an authenticated Agent Run
 * after a Channel/Page/Block read or write succeeds.
 */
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
    {
      ownerUserId: run.ownerUserId,
      instanceId: run.instanceId,
      ...(run.agentName ? { actorName: run.agentName } : {}),
      containerKind: input.containerKind ?? "channel",
      containerId,
      blockId: input.blockId,
      ...(input.charOffset !== undefined ? { charOffset: input.charOffset } : {}),
      ...(input.charEnd !== undefined ? { charEnd: input.charEnd } : {}),
      verb: input.verb,
      source: input.source ?? (input.verb === "reading" ? "explicit_read" : "explicit_write"),
      ...(input.object ? { object: input.object } : {}),
    },
    backgroundScheduler(c),
  );
}

/** Shorthand for Channel block read/write routes after permission checks pass. */
export function recordChannelBlockAttention(
  c: Context<{ Bindings: Env }>,
  run: Pick<AgentRunPrincipal, "ownerUserId" | "instanceId" | "agentName"> | undefined,
  channelId: string,
  blockId: string,
  verb: AgentAttentionVerb,
  options?: { readonly charOffset?: number; readonly charEnd?: number },
): void {
  scheduleAgentRunAttention(c, run, {
    channelId,
    blockId,
    verb,
    ...(options?.charOffset !== undefined ? { charOffset: options.charOffset } : {}),
    ...(options?.charEnd !== undefined ? { charEnd: options.charEnd } : {}),
  });
}
