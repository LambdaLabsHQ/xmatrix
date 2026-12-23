import {
  agentMessagePresentationJson, agentModelLabel as mbtAgentModelLabel, agentRuntimePresentationJson,
  compactAgentInstancePresentationForHibernationJson, initialAgentInstancePresentationJson,
  type MbtModelLabelEntry, mergeAgentInstancePresentationJson,
  normalizeAgentInstanceDurablePresentationJson, sanitizeAgentInstancePresentationJson,
} from "#mbt/feed_cards";
import { agentModelEntry } from "./agent-instance-catalogs.js";
import type { AgentInstancePresentation, AgentModelInfo, AgentRuntimeState, SerializedAgent } from "./authority-foundation.js";
import type { AgentInstanceConnectMessage, AgentInstancePresenceUpdateMessage } from "./connections/agent-instance.js";
import { encodeMbtSentinelJson as encodeJson } from "./plain-record.js";

export type { AgentInstancePresentation } from "./authority-foundation.js";
export type AgentInstanceDurableKey = Exclude<keyof AgentInstancePresentation, "activity" | "files" | "intent" | "runtimeState">;
export type AgentInstanceDurablePresentation = { [Key in AgentInstanceDurableKey]: AgentInstancePresentation[Key] };
export type AgentMessagePresentation = Pick<AgentInstancePresentation, "goal" | "gitBranch" | "model" | "effort" | "statusChips">;

const DURABLE_FIELDS = {
  clientVersion: true, hostName: true, workspace: true, workspaceName: true,
  runWorktreeBaseRef: true, gitBranch: true, capabilities: true, goal: true,
  model: true, models: true, modelsObservedAt: true, effort: true,
  pendingModel: true, pendingEffort: true, commands: true,
  parameters: true, parametersObservedAt: true, statusChips: true, usage: true,
} satisfies Record<AgentInstanceDurableKey, true>;
export const AGENT_INSTANCE_DURABLE_KEYS = Object.keys(DURABLE_FIELDS) as AgentInstanceDurableKey[];

const parseOpt = <T>(res: string | undefined): T | undefined => (res ? (JSON.parse(res) as T) : undefined);

export const initialAgentInstancePresentation = (input: {
  message: AgentInstanceConnectMessage; runMetadata: Record<string, unknown>; workspace?: unknown;
}): AgentInstancePresentation | undefined =>
  parseOpt(initialAgentInstancePresentationJson(
    encodeJson(input.message), encodeJson(input.runMetadata),
    input.workspace !== undefined, input.workspace !== undefined ? encodeJson(input.workspace) : "",
  ));

export const mergeAgentInstancePresentation = (
  current: Readonly<AgentInstancePresentation> | undefined,
  update: Readonly<AgentInstancePresenceUpdateMessage>,
): AgentInstancePresentation | undefined =>
  parseOpt(mergeAgentInstancePresentationJson(current ? encodeJson(current) : "", encodeJson(update), new Date().toISOString()));

export function normalizeAgentInstanceDurablePresentation(input: unknown): AgentInstanceDurablePresentation {
  const parsed = JSON.parse(normalizeAgentInstanceDurablePresentationJson(encodeJson(input))) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of AGENT_INSTANCE_DURABLE_KEYS) out[key] = parsed[key];
  return out as unknown as AgentInstanceDurablePresentation;
}

export const definedAgentInstanceDurablePresentation = (input: unknown): Partial<AgentInstanceDurablePresentation> =>
  JSON.parse(normalizeAgentInstanceDurablePresentationJson(encodeJson(input))) as Partial<AgentInstanceDurablePresentation>;

export const sanitizeAgentInstancePresentation = (value: unknown): AgentInstancePresentation | undefined =>
  parseOpt(sanitizeAgentInstancePresentationJson(encodeJson(value)));

export const agentMessagePresentation = (presentation: Readonly<AgentInstancePresentation> | undefined): AgentMessagePresentation | undefined =>
  presentation ? parseOpt(agentMessagePresentationJson(encodeJson(presentation))) : undefined;

export const agentSummaryPresentation = (
  presentation: Readonly<AgentInstancePresentation> | undefined,
): Partial<Pick<SerializedAgent, "activity" | "files" | "intent" | "runtimeState" | "model" | "usage">> => ({
  ...(presentation?.activity ? { activity: presentation.activity } : {}),
  ...(presentation?.files ? { files: presentation.files } : {}),
  ...(presentation?.intent ? { intent: presentation.intent } : {}),
  ...(presentation?.runtimeState ? { runtimeState: presentation.runtimeState } : {}),
  ...(presentation?.model ? { model: presentation.model } : {}),
  ...(presentation?.usage ? { usage: presentation.usage } : {}),
});

export const compactAgentInstancePresentationForHibernation = (
  presentation: Readonly<AgentInstancePresentation> | undefined,
): AgentInstancePresentation | undefined =>
  presentation ? parseOpt(compactAgentInstancePresentationForHibernationJson(encodeJson(presentation))) : undefined;

export const agentModelLabel = (model: string, models?: readonly AgentModelInfo[], existingLabel?: string): string => {
  const canonical = model.trim() ? agentModelEntry(models, model)?.id ?? model : model;
  return mbtAgentModelLabel(canonical, models !== undefined, (models ?? []) as readonly MbtModelLabelEntry[], existingLabel);
};

export const agentRuntimePresentation = (value: unknown): AgentRuntimeState | undefined =>
  parseOpt(agentRuntimePresentationJson(encodeJson(value)));
