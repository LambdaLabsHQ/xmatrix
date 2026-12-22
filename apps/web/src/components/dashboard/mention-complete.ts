import {
  mceFindMentionAgentIndex,
  mceFindUniqueInstanceTargetIndex,
  mceNormalizeCandidateAction,
  mcePlanAgentCommandCompletion,
  mcePlanChannelTargetEntries,
} from "#mbt/component_engines";
import {
  mcAdvertisedInstanceCommands,
  mcAgentInstanceMentionLabel,
  mcAgentSupportsGoalCommand,
  mcAgentSupportsGoalControl,
  mcAppCompletionCacheKey,
  mcBuildActiveMention,
  mcCompleteMention,
  mcConnectorCompletionErrorMessage,
  mcConnectorCompletionRecovery,
  mcFilterMentionCandidates,
  mcGroupedMentionCandidates,
  mcInstanceCommandOptions,
  mcInstanceEffortOptions,
  mcIsComposableAgentMentionName,
  mcIsLocalAgentCandidate,
  mcLastMentionAtIndex,
  mcLocalMentionContextFromDaemon,
  mcMentionToken,
  mcParseAppMentions,
  mcParseMentionQuery,
  mcResolveAppArgumentStep,
  mcSortChannelTargetIndices,
} from "#mbt/dashboard_models";
import type {
  AgentInstanceCommandMode, AppConnectorCompletionDynamicSource, AppConnectorCompletionOption,
  CommandCompletionArgumentSchema, CommandCompletionDelimiter, CommandCompletionSchemaNode,
  FaceOf, InteractionTargetDescriptor, LiveChannel, MessageInteractionRegistry,
  SerializedAgent, SerializedAgentInstance, SerializedMachineDaemon, SerializedSpace,
} from "@xmatrix/protocol";
import {
  AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA, MENTION_BROADCAST_NAMES, MENTION_COMMAND_COMPLETION_SCHEMA,
  agentInteractionTarget, agentModelEntry, canonicalMentionToken, channelPresenceInstances,
  connectorInteractionTarget, harnessParameterValueLabel, humanInteractionTarget, interactionRegistry,
  isAddressableAgentInstance, isLiveAgentStatus, isMentionOpenBoundary, presenceInstanceId,
} from "@xmatrix/protocol";
import { spaceMemberForChannelIdentity, visibleHumanChannelMemberIds } from "./channel-human-members";
import { setBounded } from "../../lib/bounded-collection";

export type MentionAppConnector = {
  id: string; name: string; status?: "available" | "planned";
  actions?: Array<{ id: string; label: string; description?: string; completion?: { trailingDelimiter?: CommandCompletionDelimiter; arguments?: CommandCompletionArgumentSchema } }>;
};

export type MentionCandidate = {
  launchTags?: import("@xmatrix/protocol").AutoLaunchTags;
  launchField?: import("@xmatrix/protocol").AutoLaunchField;
  summonHarness?: string;
  id: string; name: string; kind: "agent" | "user" | "app" | "service" | "launch";
  status: SerializedAgent["status"];
  rest?: SerializedAgentInstance["rest"];
  offlineReason?: SerializedAgentInstance["offlineReason"];
  email?: string; face?: FaceOf; agentId?: string; handle?: string; mention?: string; local?: boolean;
  action?: "agent-goal-clear" | "agent-goal-pause" | "agent-goal-replace" | "agent-goal-resume" | "agent-goal-set" | "agent-goal-status" | "agent-model-switch" | "agent-effort-switch" | "handoff-instance" | "app-command";
  appId?: string; appActionId?: string; description?: string; profileInvite?: boolean; unavailable?: string;
  completionSuffix?: CommandCompletionDelimiter; schemaNodeId?: string;
};

export type MentionCompletionStage = "target" | "agent-reference" | "handoff-successor" | "agent-command" | "agent-model" | "agent-effort" | "agent-goal" | "app-action" | "app-argument" | "argument";
export type MentionDynamicCompletionRequest = { cacheKey: string; providerId: string; source: AppConnectorCompletionDynamicSource; parent?: string };
export type MentionDynamicCompletionValues = Record<string, AppConnectorCompletionOption[]>;
export type MentionCompletionResult = { active: ActiveMention | null; candidates: MentionCandidate[]; stage: MentionCompletionStage; stageLabel: string; dynamicRequest?: MentionDynamicCompletionRequest };
export type MentionCandidateSection = {
  kind: MentionCandidate["kind"] | "instance";
  label: "In this conversation" | "Condition" | "AI service" | "Agent" | "Human" | "App";
  candidates: MentionCandidate[]; startIndex: number; totalCount: number; hiddenCount: number; expanded: boolean;
};
export type MentionCandidateSectionOptions = { limitPerKind?: number; expandedKinds?: Iterable<MentionCandidateSection["kind"]>; openKinds?: Iterable<MentionCandidateSection["kind"]> };
export type ActiveMention = { start: number; end: number; tokenEnd: number; query: string };
export type ParsedAppMention = { token: string; appId: string; appName: string; status: "available" | "planned"; actionId?: string; actionLabel?: string };
export type MentionLocalContext = { machineId?: string | null; hostId?: string | null; hostName?: string | null };
export type MentionDesktopContext = { machineId?: string | null; hostId?: string | null; hostName?: string | null };
export type ConnectorCompletionRecovery = "configure" | "retry" | null;
export type MentionInstanceTargetScope = "channel" | "none";
export type InstanceCommandOption = { id: string; token: string; label: string; description?: string; action?: MentionCandidate["action"]; schemaNodeId: string };

type MentionSpace = Pick<SerializedSpace, "id" | "members">;
type TargetEntry = { descriptor: InteractionTargetDescriptor; candidate: MentionCandidate };
type AdvertisedInstanceCommand = { token: string; label: string; description?: string; mode?: AgentInstanceCommandMode; argumentSource?: "agent-models" | "agent-efforts"; freeform?: boolean };

const AGENT_IDENTITY_NEUTRAL_STATUS: SerializedAgent["status"] = "offline";
const REGISTRIES_KEPT = 16;
const registries = new Map<string, { registry: MessageInteractionRegistry; accepted: ReadonlySet<string> }>();
export const DEFAULT_OPEN_MENTION_KINDS: ReadonlyArray<MentionCandidateSection["kind"]> = ["instance", "agent", "user"];
export const DEFAULT_OPEN_MENTION_ROWS = 6;
export const CONDITION_LISTING_ROWS = 12;

const agentFace = (agent: SerializedAgent, instanceId = agent.instanceId): FaceOf => ({ kind: "agent", name: agent.name, harness: agent.type || null, id: instanceId ?? null });
const metadataString = (metadata: Record<string, unknown> | undefined, key: string) => (typeof metadata?.[key] === "string" ? (metadata[key] as string) : "");
const mentionCandidateAction = (action: string | undefined): MentionCandidate["action"] => (mceNormalizeCandidateAction(action ?? "") || undefined) as MentionCandidate["action"];

export function connectorCompletionErrorMessage(message: string): string { return mcConnectorCompletionErrorMessage(message); }
export function connectorCompletionRecovery(message: string): ConnectorCompletionRecovery {
  const res = mcConnectorCompletionRecovery(message);
  return res === "configure" || res === "retry" ? res : null;
}

export function channelAgents(channel: LiveChannel): SerializedAgent[] {
  return channelPresenceInstances(channel.presence).map((instance) => ({
    id: instance.id, instanceId: instance.id, userId: instance.registration.ownerUserId,
    name: instance.agentName, type: instance.registration.harness, lifetime: "short",
    email: instance.email || "", metadata: { machineId: instance.registration.machineId },
    connectedAt: instance.connectedAt, lastSeenAt: instance.lastSeenAt, status: instance.status, instances: [instance],
  }));
}

export function localMentionContextFromDaemon(daemons: SerializedMachineDaemon[], desktopContext: MentionDesktopContext | null): MentionLocalContext | null {
  const res = mcLocalMentionContextFromDaemon(
    daemons.map((d) => ({
      status: d.status, machineId: d.machineId ?? "", hostId: d.hostId ?? "", hostName: d.hostName ?? "",
      metaMachineId: metadataString(d.metadata, "machineId"), metaHostId: metadataString(d.metadata, "hostId"),
      metaHostName: metadataString(d.metadata, "hostName") || metadataString(d.metadata, "hostname"),
    })),
    Boolean(desktopContext), desktopContext?.machineId ?? "", desktopContext?.hostId ?? "", desktopContext?.hostName ?? "",
  );
  return res ? { machineId: res.machineId, hostId: res.hostId, hostName: res.hostName } : null;
}

function registryOf(descriptors: readonly InteractionTargetDescriptor[]) {
  const key = JSON.stringify(descriptors);
  let built = registries.get(key);
  if (!built) {
    const registry = interactionRegistry(descriptors);
    built = { registry, accepted: new Set(registry.descriptors().map((d) => d.targetId)) };
  }
  setBounded(registries, key, built, REGISTRIES_KEPT);
  return built;
}

export function channelInteractionTargets(
  channel: LiveChannel | null, localContext?: MentionLocalContext | null, appConnectors: MentionAppConnector[] = [],
  space?: MentionSpace | null, instanceTargetScope: MentionInstanceTargetScope = "channel",
): { registry: MessageInteractionRegistry; candidates: MentionCandidate[] } {
  const entries = channel ? channelTargetEntries(channel, localContext, appConnectors, space, instanceTargetScope) : [];
  const { registry, accepted } = registryOf(entries.map((e) => e.descriptor));
  return { registry, candidates: entries.filter((e) => accepted.has(e.descriptor.targetId)).map((e) => e.candidate) };
}

export function channelMentionCandidates(
  channel: LiveChannel | null, localContext?: MentionLocalContext | null, appConnectors: MentionAppConnector[] = [],
  space?: MentionSpace | null, instanceTargetScope: MentionInstanceTargetScope = "channel",
): MentionCandidate[] {
  return channelInteractionTargets(channel, localContext, appConnectors, space, instanceTargetScope).candidates;
}

function channelTargetEntries(
  channel: LiveChannel, localContext: MentionLocalContext | null | undefined, appConnectors: MentionAppConnector[],
  space: MentionSpace | null | undefined, instanceTargetScope: MentionInstanceTargetScope,
): TargetEntry[] {
  const localMachineKeys = mentionLocalMachineKeys(localContext);
  const memberList = visibleHumanChannelMemberIds(channel, space)
    .map((id) => ({ id, dir: spaceMemberForChannelIdentity(space, id) }))
    .filter((x): x is { id: string; dir: NonNullable<ReturnType<typeof spaceMemberForChannelIdentity>> } => Boolean(x.dir));
  const agents = channelAgents(channel);

  const planned = JSON.parse(mcePlanChannelTargetEntries(JSON.stringify({
    instanceTargetScope, broadcastNames: MENTION_BROADCAST_NAMES,
    humans: memberList.map(({ id, dir }, sourceIndex) => {
      const handle = dir.handle?.trim() ?? "";
      const name = dir.name?.trim() || handle;
      const canonName = canonicalMentionToken(name);
      const mention = MENTION_BROADCAST_NAMES.includes(canonName) || canonName === "auto" ? handle : name;
      return { sourceIndex, id, name, handle, canonicalName: canonName, canonicalMention: canonicalMentionToken(mention) };
    }),
    agents: agents.map((a, sourceIndex) => ({
      sourceIndex, id: a.id, composable: mcIsComposableAgentMentionName(a.name),
      canonicalName: canonicalMentionToken(a.name), nameKey: mcMentionToken(a.name),
    })),
    apps: appConnectors.map((ap, sourceIndex) => ({ sourceIndex, id: ap.id })),
  }))) as Array<{ kind: "user" | "agent" | "app"; sourceIndex: number; id: string; name?: string; mention?: string; handle?: string; description?: string }>;

  const entries: TargetEntry[] = planned.map((p) => {
    if (p.kind === "user") {
      const { id, dir } = memberList[p.sourceIndex]!;
      return {
        candidate: {
          id, name: p.name!, kind: "user", status: channel.presence?.humans.get(id)?.status || "offline",
          email: dir.email, face: { kind: "user", id: dir.userId, name: p.name! },
          ...(p.handle ? { handle: p.handle } : {}), mention: p.mention!, completionSuffix: " ",
        },
        descriptor: humanInteractionTarget(id, [p.mention!, ...(p.handle ? [p.handle] : [])]),
      };
    }
    if (p.kind === "agent") {
      const agent = agents[p.sourceIndex]!;
      return {
        candidate: {
          id: agent.id, name: agent.name, kind: "agent", status: AGENT_IDENTITY_NEUTRAL_STATUS,
          email: agent.email, face: agentFace(agent), mention: agent.name,
          local: isLocalAgentCandidate(localMachineKeys, agent), description: p.description, completionSuffix: ":",
        },
        descriptor: agentInteractionTarget(agent.id, agent.name),
      };
    }
    const app = appConnectors[p.sourceIndex]!;
    const appMention = mcMentionToken(app.id || app.name);
    return {
      candidate: {
        id: `app:${app.id}`, name: app.name, kind: "app", status: app.status === "available" ? "online" : "offline",
        mention: appMention, appId: app.id, ...(app.status === "available" ? {} : { description: "Planned" }), completionSuffix: ":",
      },
      descriptor: connectorInteractionTarget(appMention, (app.actions ?? []).map((a) => a.id)),
    };
  });

  return mcSortChannelTargetIndices(entries.map(({ candidate }, index) => ({
    index, kind: candidate.kind, isLocal: Boolean(candidate.local), statusRank: mentionStatusRank(candidate.status), name: candidate.name,
  }))).map((idx) => entries[idx]!);
}

export function resolveMentionCompletion(
  draft: string, cursor: number, channel: LiveChannel | null, localContext?: MentionLocalContext | null,
  appConnectors: MentionAppConnector[] = [], space?: MentionSpace | null, dynamicValues: MentionDynamicCompletionValues = {},
  instanceTargetScope: MentionInstanceTargetScope = "channel", _successorHarnesses: readonly string[] = [],
): MentionCompletionResult {
  const active = findActiveMention(draft, cursor);
  if (!active || !channel) return { active, candidates: [], stage: "target", stageLabel: MENTION_COMMAND_COMPLETION_SCHEMA.label };
  const agents = channelAgents(channel);
  const parsed = mcParseMentionQuery(active.query);
  if (parsed.stage === "command") {
    return resolveAgentCommandCompletion(active, parsed.targetToken, parsed.tail, channel, agents, localContext, instanceTargetScope);
  }
  if (parsed.stage === "colon") {
    const app = appConnectors.find((c) => mcMentionToken(c.id || c.name) === mcMentionToken(parsed.targetToken));
    if (app) {
      const appMention = mcMentionToken(app.id || app.name);
      if (parsed.hasActionSeparator) {
        const action = (app.actions || []).find((c) => mcMentionToken(c.id) === mcMentionToken(parsed.actionToken));
        const argSchema = action?.completion?.arguments;
        if (!action || !argSchema) return { active, candidates: [], stage: "argument", stageLabel: `${app.name} arguments` };
        return resolveAppArgumentCompletion(active, app, appMention, mcMentionToken(action.id), parsed.argumentTail, argSchema, dynamicValues, space?.id, channel.id);
      }
      const { registry } = channelInteractionTargets(channel, localContext, [app], space, instanceTargetScope);
      const candidates = (app.actions || [])
        .filter((a) => registry.resolve(appMention, a.id.trim().toLowerCase()).status === "resolved")
        .map<MentionCandidate>((a) => ({
          id: `app:${app.id}:${a.id}`, name: a.label, kind: "app", status: app.status === "available" ? "online" : "offline",
          mention: `${appMention}:${mcMentionToken(a.id)}`, action: "app-command", appId: app.id, appActionId: a.id,
          description: a.description, completionSuffix: a.completion?.trailingDelimiter || " ", schemaNodeId: `connector:${app.id}:${a.id}`,
        }));
      return { active, candidates: filterMentionCandidates(candidates, parsed.tail), stage: "app-action", stageLabel: `${app.name} actions` };
    }
    const addressed = parsed.ordinal ? findAgentInstanceTarget(channel, agents, `${parsed.targetToken}:${parsed.ordinal}`, instanceTargetScope) : undefined;
    const agent = addressed?.agent ?? findMentionAgent(agents, parsed.targetToken, localContext);
    if (agent) {
      return {
        active,
        candidates: filterMentionCandidates(agentReferenceCandidates(channel, agent, agents, localContext, instanceTargetScope, agent.name), parsed.tail),
        stage: "agent-reference",
        stageLabel: `${agent.name} in this conversation`,
      };
    }
  }
  const rootCandidates = channelMentionCandidates(channel, localContext, appConnectors, space, instanceTargetScope);
  return {
    active,
    candidates: filterMentionCandidates([
      ...agents.flatMap((agent) => agentReferenceCandidates(channel, agent, [agent], localContext, instanceTargetScope)
        .filter((c) => c.schemaNodeId === "agent-reference:instance" && isAddressableAgentInstance({ status: c.status, rest: c.rest }))
        .map((c) => ({ ...c, name: c.mention! }))),
      ...rootCandidates,
    ], active.query),
    stage: "target", stageLabel: MENTION_COMMAND_COMPLETION_SCHEMA.label,
  };
}

function resolveAppArgumentCompletion(
  active: ActiveMention, app: MentionAppConnector, appMention: string, actionId: string, argumentTail: string,
  rootSchema: CommandCompletionArgumentSchema, dynamicValues: MentionDynamicCompletionValues, spaceId: string | undefined, channelId: string,
): MentionCompletionResult {
  const chain: CommandCompletionArgumentSchema[] = [];
  for (let cur: CommandCompletionArgumentSchema | undefined = rootSchema; cur; cur = cur.next) chain.push(cur);
  const step = mcResolveAppArgumentStep(argumentTail, chain.map((s) => ({ id: s.id, label: s.label, source: s.source, trailingDelimiter: s.trailingDelimiter, hasNext: Boolean(s.next) })));
  const schema = chain[step.schemaIndex];
  if (step.kind === "empty" && schema) return { active, candidates: [], stage: "app-argument", stageLabel: schema.label };
  if (step.kind !== "options" || !schema) return { active, candidates: [], stage: "argument", stageLabel: `${app.name} arguments` };
  const cacheKey = appCompletionCacheKey(spaceId, channelId, app.id, schema.source, step.parent);
  const candidates = (dynamicValues[cacheKey] || []).map<MentionCandidate>((opt) => ({
    id: `app:${app.id}:${actionId}:${schema.id}:${opt.id}`, name: opt.label, kind: "app",
    status: app.status === "available" ? "online" : "offline", mention: `${appMention}:${actionId}:${step.prefix}${opt.value}`,
    action: "app-command", appId: app.id, appActionId: actionId, description: opt.description,
    completionSuffix: schema.trailingDelimiter, schemaNodeId: schema.id,
  }));
  return {
    active, candidates: filterMentionCandidates(candidates, step.argumentTail), stage: "app-argument", stageLabel: schema.label,
    dynamicRequest: spaceId ? { cacheKey, providerId: app.id, source: schema.source, parent: step.parent } : undefined,
  };
}

export function appCompletionCacheKey(spaceId: string | undefined, channelId: string, providerId: string, source: AppConnectorCompletionDynamicSource, parent?: string): string {
  return mcAppCompletionCacheKey(spaceId ?? "", channelId, providerId, source, parent ?? "");
}

export function advertisedInstanceCommands(instance: SerializedAgentInstance): AdvertisedInstanceCommand[] {
  const params = instance.parameters;
  return mcAdvertisedInstanceCommands(
    (instance.commands || []).map((c) => ({ token: c.token ?? "", label: c.label ?? "", description: c.description, mode: c.mode, argumentSource: c.argumentSource, hasFreeform: c.freeform !== undefined, freeform: Boolean(c.freeform) })),
    params !== undefined, params?.length ?? 0, Boolean(params?.some((p) => p.id === "fast")),
  ).map((c) => ({
    token: c.token, label: c.label, description: c.description, mode: c.mode as AgentInstanceCommandMode | undefined,
    argumentSource: c.argumentSource === "agent-models" || c.argumentSource === "agent-efforts" ? c.argumentSource : undefined,
    freeform: c.hasFreeform ? c.freeform : undefined,
  }));
}

export function instanceCommandOptions(agent: SerializedAgent, instance: SerializedAgentInstance): InstanceCommandOption[] {
  const advertised = advertisedInstanceCommands(instance);
  return mcInstanceCommandOptions(
    agent.type ?? "", instance.capabilities ?? [],
    advertised.map((c) => ({ token: c.token, label: c.label, description: c.description, mode: c.mode, argumentSource: c.argumentSource, hasFreeform: c.freeform !== undefined, freeform: Boolean(c.freeform) })),
    AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA.map((n) => ({ id: n.id, token: n.token, label: n.label, description: n.description, action: n.action })),
    (instance.models || []).length > 0, instanceEffortOptions(instance).length > 0,
  ).map((o) => ({ id: o.id, token: o.token, label: o.label, description: o.description, action: mentionCandidateAction(o.action), schemaNodeId: o.schemaNodeId }));
}

function resolveAgentCommandCompletion(
  active: ActiveMention, targetToken: string, commandTail: string, channel: LiveChannel,
  agents: SerializedAgent[], localContext?: MentionLocalContext | null, instanceTargetScope: MentionInstanceTargetScope = "channel",
): MentionCompletionResult {
  const target = findAgentInstanceTarget(channel, agents, targetToken, instanceTargetScope);
  if (!target) return { active, candidates: [], stage: "agent-command", stageLabel: "Agent commands" };
  const base = { kind: "agent" as const, status: target.instance.status, email: target.agent.email, local: isLocalAgentCandidate(mentionLocalMachineKeys(localContext), target.agent, target.instance) };
  const advertised = advertisedInstanceCommands(target.instance);
  const plan = JSON.parse(mcePlanAgentCommandCompletion(JSON.stringify({
    mention: target.mention, agentId: target.agent.id, instanceId: target.instance.id, commandTail,
    supportsGoal: mcAgentSupportsGoalCommand(target.agent.type ?? "", target.instance.capabilities ?? []),
    currentModel: target.instance.model ?? "", currentEffort: target.instance.effort ?? "",
    advertised: advertised.map((c) => ({ token: c.token, argumentSource: c.argumentSource ?? "" })),
    schemaNodes: AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA.map((n) => ({ id: n.id, token: n.token, nextSource: n.next?.source ?? "" })),
    parameters: (target.instance.parameters ?? []).map((p) => ({
      id: p.id, label: p.label,
      summaryDesc: [p.currentValue && harnessParameterValueLabel(p, p.currentValue), p.notice, p.description].filter(Boolean).join(" · "),
      options: (p.options ?? []).map((val) => ({
        value: val, label: harnessParameterValueLabel(p, val),
        description: [val === p.currentValue ? "Current" : undefined, p.choices?.find((ch) => ch.value === val)?.description].filter(Boolean).join(" · "),
      })),
    })),
    models: (target.instance.models || []).map((m) => ({ id: m.id ?? "", model: m.model ?? "", displayName: m.displayName ?? "" })),
    efforts: instanceEffortOptions(target.instance).map((e) => ({ effort: e.effort, description: e.description ?? "" })),
  }))) as { mode: "command_list" | "candidates" | "goal_nodes" | "empty"; query?: string; nodeToken?: string; stage: MentionCompletionStage; stageLabel: string; candidates?: Array<Partial<MentionCandidate> & { id: string; name: string; mention: string }> };

  if (plan.mode === "command_list") {
    const candidates = instanceCommandOptions(target.agent, target.instance).map<MentionCandidate>((opt) => ({
      ...base, id: `${target.agent.id}:${target.instance.id}:command-${opt.id}`, name: opt.label, mention: `${target.mention} ${opt.token}`,
      description: opt.description, action: opt.action, completionSuffix: " ", schemaNodeId: opt.schemaNodeId,
    }));
    return { active, candidates: filterMentionCandidates(candidates, plan.query ?? ""), stage: plan.stage, stageLabel: plan.stageLabel };
  }
  if (plan.mode === "candidates") {
    const candidates = (plan.candidates ?? []).map<MentionCandidate>((c) => ({ ...base, ...c, action: mentionCandidateAction(c.action) }));
    return { active, candidates: filterMentionCandidates(candidates, plan.query ?? ""), stage: plan.stage, stageLabel: plan.stageLabel };
  }
  if (plan.mode === "goal_nodes") {
    const goalNode = AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA.find((n) => n.id === "goal");
    const caps = target.instance.capabilities ?? [];
    const candidates = (goalNode?.next?.nodes || []).filter((n) => mcAgentSupportsGoalControl(caps, n.id)).map<MentionCandidate>((n: CommandCompletionSchemaNode) => ({
      ...base, id: `${target.agent.id}:${target.instance.id}:goal-${n.id}`, mention: `${target.mention} ${plan.nodeToken!} ${n.token}`,
      name: n.label, action: mentionCandidateAction(n.action), description: n.description,
      completionSuffix: n.next?.delimiter || n.trailingDelimiter || " ", schemaNodeId: n.id,
    }));
    return { active, candidates: filterMentionCandidates(candidates, plan.query ?? ""), stage: plan.stage, stageLabel: plan.stageLabel };
  }
  return { active, candidates: [], stage: plan.stage, stageLabel: plan.stageLabel };
}

export function instanceEffortOptions(instance: SerializedAgentInstance): Array<{ effort: string; description?: string }> {
  const models = instance.models || [];
  const scoped = agentModelEntry(models, instance.model) || models.find((item) => item.isDefault) || models[0];
  return mcInstanceEffortOptions((scoped ? [scoped] : models).map((m) => ({
    supportedEfforts: (m.supportedReasoningEfforts || []).map((e) => ({ reasoningEffort: e.reasoningEffort ?? "", description: e.description })),
    defaultReasoningEffort: m.defaultReasoningEffort ?? "",
  }))).map((o) => ({ effort: o.effort, description: o.description }));
}

function agentReferenceCandidates(channel: LiveChannel, agent: SerializedAgent, agents: SerializedAgent[], localContext?: MentionLocalContext | null, instanceTargetScope: MentionInstanceTargetScope = "channel", reference = agent.name): MentionCandidate[] {
  const localKeys = mentionLocalMachineKeys(localContext);
  const normalized = mcMentionToken(agent.name);
  const out: MentionCandidate[] = [];
  for (const member of agents) {
    if (mcMentionToken(member.name) !== normalized) continue;
    for (const inst of channelAgentInstances(channel, member, instanceTargetScope)) {
      out.push({
        id: `${member.id}:${inst.id}`, name: inst.label?.trim() || `Instance ${inst.channelInstanceId || ""}`.trim(),
        kind: "agent", status: inst.status, ...(inst.rest ? { rest: inst.rest } : {}), ...(inst.offlineReason ? { offlineReason: inst.offlineReason } : {}),
        email: member.email, face: agentFace(member, inst.id), mention: agentInstanceMentionLabel(inst.channelInstanceId ? member.name : reference, inst),
        local: isLocalAgentCandidate(localKeys, member, inst), ...(inst.status === "busy" ? { description: "Interrupts current turn" } : {}),
        completionSuffix: " ", schemaNodeId: "agent-reference:instance",
      });
    }
  }
  return out;
}

function findMentionAgent(agents: SerializedAgent[], token: string, localContext?: MentionLocalContext | null): SerializedAgent | undefined {
  const localKeys = mentionLocalMachineKeys(localContext);
  const idx = mceFindMentionAgentIndex(agents.map((a) => mcMentionToken(a.name)), agents.map((a) => isLocalAgentCandidate(localKeys, a)), mcMentionToken(token));
  return idx >= 0 ? agents[idx] : undefined;
}

export function channelAgentInstances(channel: LiveChannel, agent: SerializedAgent, instanceTargetScope: MentionInstanceTargetScope = "channel"): SerializedAgentInstance[] {
  if (instanceTargetScope === "none") return [];
  const instance = channel.presence?.instances.get(presenceInstanceId(agent.instanceId || agent.id));
  return instance ? [instance] : [];
}

function findAgentInstanceTarget(channel: LiveChannel, agents: SerializedAgent[], targetToken: string, instanceTargetScope: MentionInstanceTargetScope = "channel") {
  const items: Array<{ agent: SerializedAgent; instance: SerializedAgentInstance; mention: string }> = [];
  for (const agent of agents) {
    for (const instance of channelAgentInstances(channel, agent, instanceTargetScope)) {
      items.push({ agent, instance, mention: agentInstanceMentionLabel(agent.name, instance) });
    }
  }
  const idx = mceFindUniqueInstanceTargetIndex(items.map((x) => mcMentionToken(x.mention)), mcMentionToken(targetToken));
  return idx >= 0 ? items[idx] : undefined;
}

export function findActiveMention(draft: string, cursor: number): ActiveMention | null {
  const at = mcLastMentionAtIndex(draft, cursor);
  if (at < 0 || !isMentionOpenBoundary(draft.slice(0, cursor), at)) return null;
  const active = mcBuildActiveMention(draft, cursor, at);
  return active ? { start: active.start, end: active.end, tokenEnd: active.tokenEnd, query: active.query } : null;
}

export function filterMentionCandidates(candidates: MentionCandidate[], query: string, limit?: number): MentionCandidate[] {
  return mcFilterMentionCandidates(
    candidates.map((c) => ({ name: c.name, email: c.email ?? "", mention: c.mention ?? "", action: c.action ?? "", kind: c.kind, description: c.description ?? "", isLocal: Boolean(c.local) })),
    query, typeof limit === "number", typeof limit === "number" ? limit : 0,
  ).map((idx) => candidates[idx]!);
}

export function groupedMentionCandidates(candidates: MentionCandidate[], options: number | MentionCandidateSectionOptions = 2): MentionCandidateSection[] {
  const limitPerKind = typeof options === "number" ? options : options.limitPerKind ?? 2;
  const expandedKinds = typeof options === "number" ? [] : Array.from(options.expandedKinds || []);
  const hasOpenKinds = typeof options !== "number" && Boolean(options.openKinds);
  const openKinds = hasOpenKinds ? Array.from((options as MentionCandidateSectionOptions).openKinds!) : [];
  return mcGroupedMentionCandidates(
    candidates.map((c) => ({ kind: c.kind, isInstance: c.kind === "agent" && c.schemaNodeId === "agent-reference:instance" })),
    limitPerKind, expandedKinds, hasOpenKinds, openKinds,
  ).map((plan) => ({
    kind: plan.kind as MentionCandidateSection["kind"], label: plan.label as MentionCandidateSection["label"],
    candidates: plan.indices.map((idx) => candidates[idx]!), startIndex: plan.startIndex, totalCount: plan.totalCount, hiddenCount: plan.hiddenCount, expanded: plan.expanded,
  }));
}

export function completeMention(draft: string, cursor: number, candidate: MentionCandidate): { value: string; cursor: number; mentionStart?: number } {
  const active = findActiveMention(draft, cursor);
  if (!active) return { value: draft, cursor };
  const res = mcCompleteMention(draft, active.start, active.tokenEnd, candidate.mention || candidate.name, candidate.completionSuffix ?? " ");
  return { value: res.value, cursor: res.cursor, ...(res.hasMentionStart ? { mentionStart: res.mentionStart } : {}) };
}

export function parseAppMentions(draft: string, appConnectors: MentionAppConnector[]): ParsedAppMention[] {
  return mcParseAppMentions(draft, appConnectors.map((a) => ({ id: a.id, name: a.name, status: a.status ?? "", actions: (a.actions || []).map((x) => ({ id: x.id, label: x.label })) })))
    .map((m) => ({ token: m.token, appId: m.appId, appName: m.appName, status: m.status === "available" ? "available" : "planned", actionId: m.actionId, actionLabel: m.actionLabel }));
}

export function mentionStatusRank(status: SerializedAgent["status"]): number { return isLiveAgentStatus(status) ? 0 : 1; }
export function agentInstanceMentionLabel(agentName: string, instance: { id?: string; channelInstanceId?: string; label?: string }): string {
  return mcAgentInstanceMentionLabel(agentName, instance.channelInstanceId ?? "", instance.label ?? "");
}
export function isLocalAgentCandidate(localMachineKeys: Set<string>, agent?: SerializedAgent, instance?: { machineId?: string; hostId?: string; hostName?: string }): boolean {
  return mcIsLocalAgentCandidate([...localMachineKeys], Boolean(instance), instance?.machineId ?? "", Boolean(agent), metadataString(agent?.metadata, "machineId"));
}
export function mentionLocalMachineKeys(context?: MentionLocalContext | null): Set<string> {
  const key = typeof context?.machineId === "string" ? context.machineId.trim() : "";
  return key ? new Set([key]) : new Set();
}
