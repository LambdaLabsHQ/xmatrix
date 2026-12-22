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
  AgentInstanceCommandMode,
  AppConnectorCompletionDynamicSource,
  AppConnectorCompletionOption,
  CommandCompletionArgumentSchema,
  CommandCompletionDelimiter,
  CommandCompletionSchemaNode,
  InteractionTargetDescriptor,
  MessageInteractionRegistry,
  SerializedAgent,
  SerializedAgentInstance,
  LiveChannel,
  SerializedMachineDaemon,
  SerializedSpace,
  FaceOf,
} from "@xmatrix/protocol";
import {
  agentModelEntry, channelPresenceInstances, presenceInstanceId, harnessParameterValueLabel,
  isAddressableAgentInstance, isLiveAgentStatus, isMentionOpenBoundary,
} from "@xmatrix/protocol";
import {
  agentInteractionTarget,
  connectorInteractionTarget,
  humanInteractionTarget,
  interactionRegistry,
} from "@xmatrix/protocol";
import {
  AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA,
  MENTION_COMMAND_COMPLETION_SCHEMA,
  MENTION_BROADCAST_NAMES,
  canonicalMentionToken,
} from "@xmatrix/protocol";
import {
  spaceMemberForChannelIdentity,
  visibleHumanChannelMemberIds,
} from "./channel-human-members";
import { setBounded } from "../../lib/bounded-collection";

export type MentionAppConnector = {
  id: string;
  name: string;
  status?: "available" | "planned";
  actions?: Array<{
    id: string;
    label: string;
    description?: string;
    completion?: {
      trailingDelimiter?: CommandCompletionDelimiter;
      arguments?: CommandCompletionArgumentSchema;
    };
  }>;
};

export type MentionCandidate = {
  launchTags?: import("@xmatrix/protocol").AutoLaunchTags;
  launchField?: import("@xmatrix/protocol").AutoLaunchField;
  /** Canonical harness id for summonable Agent rows (capability or `@harness/machine` pick). */
  summonHarness?: string;
  id: string;
  name: string;
  kind: "agent" | "user" | "app" | "service" | "launch";
  status: SerializedAgent["status"];
  rest?: SerializedAgentInstance["rest"];
  offlineReason?: SerializedAgentInstance["offlineReason"];
  email?: string;
  /** Whose face the row shows (protocol faces.ts): set on every row that is a person or an Agent, none on a
   *  command, an App or a launch condition. */
  face?: FaceOf;
  agentId?: string;
  /** Existing alternate Human address, retained for compatibility. */
  handle?: string;
  mention?: string;
  local?: boolean;
  action?:
    | "agent-goal-clear"
    | "agent-goal-pause"
    | "agent-goal-replace"
    | "agent-goal-resume"
    | "agent-goal-set"
    | "agent-goal-status"
    | "agent-model-switch"
    | "agent-effort-switch"
    | "handoff-instance"
    | "app-command";
  appId?: string;
  appActionId?: string;
  description?: string;
  /** A capability row with no description yet, which the reader may write. */
  profileInvite?: boolean;
  /** Shown, but not selectable. The text is why, for example "Offline". */
  unavailable?: string;
  completionSuffix?: CommandCompletionDelimiter;
  schemaNodeId?: string;
};

export type MentionCompletionStage =
  | "target"
  | "agent-reference"
  | "handoff-successor"
  | "agent-command"
  | "agent-model"
  | "agent-effort"
  | "agent-goal"
  | "app-action"
  | "app-argument"
  | "argument";

export type MentionDynamicCompletionRequest = {
  cacheKey: string;
  providerId: string;
  source: AppConnectorCompletionDynamicSource;
  parent?: string;
};

export type MentionDynamicCompletionValues = Record<string, AppConnectorCompletionOption[]>;

export type MentionCompletionResult = {
  active: ActiveMention | null;
  candidates: MentionCandidate[];
  stage: MentionCompletionStage;
  stageLabel: string;
  dynamicRequest?: MentionDynamicCompletionRequest;
};

export type MentionCandidateSection = {
  kind: MentionCandidate["kind"] | "instance";
  label: "In this conversation" | "Condition" | "AI service" | "Agent" | "Human" | "App";
  candidates: MentionCandidate[];
  startIndex: number;
  totalCount: number;
  hiddenCount: number;
  expanded: boolean;
};

export type MentionCandidateSectionOptions = {
  limitPerKind?: number;
  /** Kinds the human opened by hand, which show every candidate they have. */
  expandedKinds?: Iterable<MentionCandidateSection["kind"]>;
  /**
   * Kinds that start open at `limitPerKind` rows. Every other kind folds to no
   * rows at all until it is expanded. Omit it and every kind starts open, which
   * is what the non-browsing stages want.
   */
  openKinds?: Iterable<MentionCandidateSection["kind"]>;
};

export type ActiveMention = {
  start: number;
  /** The caret, which is where the typed query ends. */
  end: number;
  /** End of the whole mention token. */
  tokenEnd: number;
  query: string;
};

export type ParsedAppMention = {
  token: string;
  appId: string;
  appName: string;
  status: "available" | "planned";
  actionId?: string;
  actionLabel?: string;
};

export type MentionLocalContext = {
  machineId?: string | null;
  hostId?: string | null;
  hostName?: string | null;
};

export type MentionDesktopContext = {
  machineId?: string | null;
  hostId?: string | null;
  hostName?: string | null;
};

type MentionSpace = Pick<SerializedSpace, "id" | "members">;

/** Characters after which completion should not insert a leading space (spaces, brackets, Markdown emphasis). */
export const MENTION_GRAMMAR_OPEN_BEFORE_RE = /[\s([{*（【《「『]/u;

function agentFace(agent: SerializedAgent, instanceId = agent.instanceId): FaceOf {
  return { kind: "agent", name: agent.name, harness: agent.type || null, id: instanceId ?? null };
}

export function connectorCompletionErrorMessage(message: string): string {
  return mcConnectorCompletionErrorMessage(message);
}

export type ConnectorCompletionRecovery = "configure" | "retry" | null;

export function connectorCompletionRecovery(message: string): ConnectorCompletionRecovery {
  const res = mcConnectorCompletionRecovery(message);
  return res === "configure" || res === "retry" ? res : null;
}

export function channelAgents(channel: LiveChannel): SerializedAgent[] {
  const agents: SerializedAgent[] = [];
  for (const instance of channelPresenceInstances(channel.presence)) {
    agents.push({
      id: instance.id, instanceId: instance.id, userId: instance.registration.ownerUserId,
      name: instance.agentName, type: instance.registration.harness, lifetime: "short",
      email: instance.email || "", metadata: { machineId: instance.registration.machineId },
      connectedAt: instance.connectedAt, lastSeenAt: instance.lastSeenAt, status: instance.status,
      instances: [instance],
    });
  }
  return agents;
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

export function localMentionContextFromDaemon(
  daemons: SerializedMachineDaemon[],
  desktopContext: MentionDesktopContext | null
): MentionLocalContext | null {
  const res = mcLocalMentionContextFromDaemon(
    daemons.map((d) => ({
      status: d.status,
      machineId: d.machineId ?? "",
      hostId: d.hostId ?? "",
      hostName: d.hostName ?? "",
      metaMachineId: metadataString(d.metadata, "machineId"),
      metaHostId: metadataString(d.metadata, "hostId"),
      metaHostName: metadataString(d.metadata, "hostName") || metadataString(d.metadata, "hostname"),
    })),
    Boolean(desktopContext),
    desktopContext?.machineId ?? "",
    desktopContext?.hostId ?? "",
    desktopContext?.hostName ?? "",
  );
  if (!res) return null;
  return {
    machineId: res.machineId,
    hostId: res.hostId,
    hostName: res.hostName,
  };
}

const AGENT_IDENTITY_NEUTRAL_STATUS: SerializedAgent["status"] = "offline";

export type MentionInstanceTargetScope = "channel" | "none";

export function channelInteractionTargets(
  channel: LiveChannel | null,
  localContext?: MentionLocalContext | null,
  appConnectors: MentionAppConnector[] = [],
  space?: MentionSpace | null,
  instanceTargetScope: MentionInstanceTargetScope = "channel",
): { registry: MessageInteractionRegistry; candidates: MentionCandidate[] } {
  const entries = channel ? channelTargetEntries(channel, localContext, appConnectors, space, instanceTargetScope) : [];
  const { registry, accepted } = registryOf(entries.map((entry) => entry.descriptor));
  return { registry, candidates: entries.filter((entry) => accepted.has(entry.descriptor.targetId)).map((entry) => entry.candidate) };
}

const REGISTRIES_KEPT = 16;
const registries = new Map<string, { registry: MessageInteractionRegistry; accepted: ReadonlySet<string> }>();

function registryOf(descriptors: readonly InteractionTargetDescriptor[]) {
  const key = JSON.stringify(descriptors);
  let built = registries.get(key);
  if (!built) {
    const registry = interactionRegistry(descriptors);
    built = { registry, accepted: new Set(registry.descriptors().map((descriptor) => descriptor.targetId)) };
  }
  setBounded(registries, key, built, REGISTRIES_KEPT);
  return built;
}

export function channelMentionCandidates(
  channel: LiveChannel | null,
  localContext?: MentionLocalContext | null,
  appConnectors: MentionAppConnector[] = [],
  space?: MentionSpace | null,
  instanceTargetScope: MentionInstanceTargetScope = "channel",
): MentionCandidate[] {
  return channelInteractionTargets(channel, localContext, appConnectors, space, instanceTargetScope).candidates;
}

type TargetEntry = { descriptor: InteractionTargetDescriptor; candidate: MentionCandidate };

function channelTargetEntries(
  channel: LiveChannel,
  localContext: MentionLocalContext | null | undefined,
  appConnectors: MentionAppConnector[],
  space: MentionSpace | null | undefined,
  instanceTargetScope: MentionInstanceTargetScope,
): TargetEntry[] {
  const localMachineKeys = mentionLocalMachineKeys(localContext);
  const seen = new Set<string>();
  const seenAgentNames = new Set<string>();
  const candidates: TargetEntry[] = [];

  const addCandidate = (candidate: MentionCandidate, descriptor: InteractionTargetDescriptor) => {
    if (seen.has(candidate.id)) return;
    seen.add(candidate.id);
    candidates.push({ candidate, descriptor });
  };

  const agentTargetDescription = instanceTargetScope === "none" ? "Agent reference" : "Choose a channel instance";
  for (const memberId of visibleHumanChannelMemberIds(channel, space)) {
    const directoryMember = spaceMemberForChannelIdentity(space, memberId);
    if (!directoryMember) continue;
    const humanPresence = channel.presence?.humans.get(memberId);
    const handle = directoryMember.handle?.trim();
    const name = directoryMember.name?.trim() || handle;
    if (!name) continue;
    const mention = MENTION_BROADCAST_NAMES.includes(canonicalMentionToken(name)) || canonicalMentionToken(name) === "auto"
      ? handle : name;
    if (!mention || canonicalMentionToken(mention) === "auto") continue;
    addCandidate({
      id: memberId,
      name,
      kind: "user",
      status: humanPresence?.status || "offline",
      email: directoryMember.email,
      face: { kind: "user", id: directoryMember.userId, name },
      ...(handle ? { handle } : {}),
      mention,
      completionSuffix: " ",
    }, humanInteractionTarget(memberId, [mention, ...(handle ? [handle] : [])]));
  }

  for (const agent of channelAgents(channel)) {
    if (seen.has(agent.id)) continue;
    const mention = agent.name;
    if (!mcIsComposableAgentMentionName(mention) || canonicalMentionToken(mention) === "auto") continue;
    const nameKey = mcMentionToken(mention);
    if (!nameKey || seenAgentNames.has(nameKey)) continue;
    seenAgentNames.add(nameKey);
    addCandidate({
      id: agent.id,
      name: agent.name,
      kind: "agent",
      status: AGENT_IDENTITY_NEUTRAL_STATUS,
      email: agent.email,
      face: agentFace(agent),
      mention,
      local: isLocalAgentCandidate(localMachineKeys, agent),
      description: agentTargetDescription,
      completionSuffix: ":",
    }, agentInteractionTarget(agent.id, mention));
  }

  for (const app of appConnectors) {
    const appMention = mcMentionToken(app.id || app.name);
    addCandidate({
      id: `app:${app.id}`,
      name: app.name,
      kind: "app",
      status: app.status === "available" ? "online" : "offline",
      mention: appMention,
      appId: app.id,
      ...(app.status === "available" ? {} : { description: "Planned" }),
      completionSuffix: ":",
    }, connectorInteractionTarget(appMention, (app.actions ?? []).map((action) => action.id)));
  }

  const order = mcSortChannelTargetIndices(
    candidates.map(({ candidate }, index) => ({
      index,
      kind: candidate.kind,
      isLocal: Boolean(candidate.local),
      statusRank: mentionStatusRank(candidate.status),
      name: candidate.name,
    })),
  );
  return order.map((idx) => candidates[idx]!);
}

export function resolveMentionCompletion(
  draft: string,
  cursor: number,
  channel: LiveChannel | null,
  localContext?: MentionLocalContext | null,
  appConnectors: MentionAppConnector[] = [],
  space?: MentionSpace | null,
  dynamicValues: MentionDynamicCompletionValues = {},
  instanceTargetScope: MentionInstanceTargetScope = "channel",
  _successorHarnesses: readonly string[] = [],
): MentionCompletionResult {
  const active = findActiveMention(draft, cursor);
  if (!active || !channel) {
    return {
      active,
      candidates: [],
      stage: "target",
      stageLabel: MENTION_COMMAND_COMPLETION_SCHEMA.label,
    };
  }

  const agents = channelAgents(channel);
  const parsed = mcParseMentionQuery(active.query);
  if (parsed.stage === "command") {
    return resolveAgentCommandCompletion(
      active, parsed.targetToken, parsed.tail, channel, agents, localContext, instanceTargetScope,
    );
  }

  if (parsed.stage === "colon") {
    const app = appConnectors.find((c) => mcMentionToken(c.id || c.name) === mcMentionToken(parsed.targetToken));
    if (app) {
      const appMention = mcMentionToken(app.id || app.name);
      if (parsed.hasActionSeparator) {
        const action = (app.actions || []).find((c) => mcMentionToken(c.id) === mcMentionToken(parsed.actionToken));
        const argumentSchema = action?.completion?.arguments;
        if (!action || !argumentSchema) {
          return { active, candidates: [], stage: "argument", stageLabel: `${app.name} arguments` };
        }
        return resolveAppArgumentCompletion(
          active, app, appMention, mcMentionToken(action.id), parsed.argumentTail, argumentSchema, dynamicValues, space?.id, channel.id,
        );
      }
      const { registry } = channelInteractionTargets(channel, localContext, [app], space, instanceTargetScope);
      const declared = (app.actions || []).filter((action) =>
        registry.resolve(appMention, action.id.trim().toLowerCase()).status === "resolved");
      const candidates = declared.map<MentionCandidate>((action) => ({
        id: `app:${app.id}:${action.id}`,
        name: action.label,
        kind: "app",
        status: app.status === "available" ? "online" : "offline",
        mention: `${appMention}:${mcMentionToken(action.id)}`,
        action: "app-command",
        appId: app.id,
        appActionId: action.id,
        description: action.description,
        completionSuffix: action.completion?.trailingDelimiter || " ",
        schemaNodeId: `connector:${app.id}:${action.id}`,
      }));
      return {
        active,
        candidates: filterMentionCandidates(candidates, parsed.tail),
        stage: "app-action",
        stageLabel: `${app.name} actions`,
      };
    }

    const addressedInstance = parsed.ordinal
      ? findAgentInstanceTarget(channel, agents, `${parsed.targetToken}:${parsed.ordinal}`, instanceTargetScope)
      : undefined;
    const agent = addressedInstance?.agent ?? findMentionAgent(agents, parsed.targetToken, localContext);
    if (agent) {
      const candidates = agentReferenceCandidates(channel, agent, agents, localContext, instanceTargetScope, agent.name);
      return {
        active,
        candidates: filterMentionCandidates(candidates, parsed.tail),
        stage: "agent-reference",
        stageLabel: `${agent.name} in this conversation`,
      };
    }
  }

  const rootCandidates = channelMentionCandidates(channel, localContext, appConnectors, space, instanceTargetScope);
  return {
    active,
    candidates: filterMentionCandidates([
      ...agents.flatMap((agent) => agentReferenceCandidates(
        channel, agent, [agent], localContext, instanceTargetScope,
      ).filter((candidate) => candidate.schemaNodeId === "agent-reference:instance" &&
        isAddressableAgentInstance({ status: candidate.status, rest: candidate.rest }))
        .map((candidate) => ({ ...candidate, name: candidate.mention! }))),
      ...rootCandidates,
    ], active.query),
    stage: "target",
    stageLabel: MENTION_COMMAND_COMPLETION_SCHEMA.label,
  };
}

function resolveAppArgumentCompletion(
  active: ActiveMention,
  app: MentionAppConnector,
  appMention: string,
  actionId: string,
  argumentTail: string,
  rootSchema: CommandCompletionArgumentSchema,
  dynamicValues: MentionDynamicCompletionValues,
  spaceId: string | undefined,
  channelId: string,
): MentionCompletionResult {
  const chain: CommandCompletionArgumentSchema[] = [];
  let cursor: CommandCompletionArgumentSchema | undefined = rootSchema;
  while (cursor) {
    chain.push(cursor);
    cursor = cursor.next;
  }
  const step = mcResolveAppArgumentStep(
    argumentTail,
    chain.map((s) => ({
      id: s.id,
      label: s.label,
      source: s.source,
      trailingDelimiter: s.trailingDelimiter,
      hasNext: Boolean(s.next),
    })),
  );
  const schema = chain[step.schemaIndex];
  if (step.kind === "empty" && schema) {
    return { active, candidates: [], stage: "app-argument", stageLabel: schema.label };
  }
  if (step.kind !== "options" || !schema) {
    return { active, candidates: [], stage: "argument", stageLabel: `${app.name} arguments` };
  }
  const cacheKey = appCompletionCacheKey(spaceId, channelId, app.id, schema.source, step.parent);
  const options = dynamicValues[cacheKey] || [];
  const candidates = options.map<MentionCandidate>((option) => ({
    id: `app:${app.id}:${actionId}:${schema.id}:${option.id}`,
    name: option.label,
    kind: "app",
    status: app.status === "available" ? "online" : "offline",
    mention: `${appMention}:${actionId}:${step.prefix}${option.value}`,
    action: "app-command",
    appId: app.id,
    appActionId: actionId,
    description: option.description,
    completionSuffix: schema.trailingDelimiter,
    schemaNodeId: schema.id,
  }));
  return {
    active,
    candidates: filterMentionCandidates(candidates, step.argumentTail),
    stage: "app-argument",
    stageLabel: schema.label,
    dynamicRequest: spaceId
      ? { cacheKey, providerId: app.id, source: schema.source, parent: step.parent }
      : undefined,
  };
}

export function appCompletionCacheKey(
  spaceId: string | undefined,
  channelId: string,
  providerId: string,
  source: AppConnectorCompletionDynamicSource,
  parent?: string
): string {
  return mcAppCompletionCacheKey(spaceId ?? "", channelId, providerId, source, parent ?? "");
}

type AdvertisedInstanceCommand = {
  token: string;
  label: string;
  description?: string;
  mode?: AgentInstanceCommandMode;
  argumentSource?: "agent-models" | "agent-efforts";
  freeform?: boolean;
};

export function advertisedInstanceCommands(
  instance: SerializedAgentInstance
): AdvertisedInstanceCommand[] {
  const params = instance.parameters;
  return mcAdvertisedInstanceCommands(
    (instance.commands || []).map((c) => ({
      token: c.token ?? "",
      label: c.label ?? "",
      description: c.description,
      mode: c.mode,
      argumentSource: c.argumentSource,
      hasFreeform: c.freeform !== undefined,
      freeform: Boolean(c.freeform),
    })),
    params !== undefined,
    params?.length ?? 0,
    Boolean(params?.some((p) => p.id === "fast")),
  ).map((c) => ({
    token: c.token,
    label: c.label,
    description: c.description,
    mode: c.mode as AgentInstanceCommandMode | undefined,
    argumentSource: c.argumentSource === "agent-models" || c.argumentSource === "agent-efforts" ? c.argumentSource : undefined,
    freeform: c.hasFreeform ? c.freeform : undefined,
  }));
}

export type InstanceCommandOption = {
  id: string;
  token: string;
  label: string;
  description?: string;
  action?: MentionCandidate["action"];
  schemaNodeId: string;
};

export function instanceCommandOptions(
  agent: SerializedAgent,
  instance: SerializedAgentInstance
): InstanceCommandOption[] {
  const advertised = advertisedInstanceCommands(instance);
  return mcInstanceCommandOptions(
    agent.type ?? "",
    instance.capabilities ?? [],
    advertised.map((c) => ({
      token: c.token,
      label: c.label,
      description: c.description,
      mode: c.mode,
      argumentSource: c.argumentSource,
      hasFreeform: c.freeform !== undefined,
      freeform: Boolean(c.freeform),
    })),
    AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA.map((node) => ({
      id: node.id,
      token: node.token,
      label: node.label,
      description: node.description,
      action: node.action,
    })),
    (instance.models || []).length > 0,
    instanceEffortOptions(instance).length > 0,
  ).map((o) => ({
    id: o.id,
    token: o.token,
    label: o.label,
    description: o.description,
    action: mentionCandidateAction(o.action),
    schemaNodeId: o.schemaNodeId,
  }));
}

function resolveAgentCommandCompletion(
  active: ActiveMention,
  targetToken: string,
  commandTail: string,
  channel: LiveChannel,
  agents: SerializedAgent[],
  localContext?: MentionLocalContext | null,
  instanceTargetScope: MentionInstanceTargetScope = "channel"
): MentionCompletionResult {
  const target = findAgentInstanceTarget(channel, agents, targetToken, instanceTargetScope);
  if (!target) {
    return { active, candidates: [], stage: "agent-command", stageLabel: "Agent commands" };
  }
  const candidateBase = {
    kind: "agent" as const,
    status: target.instance.status,
    email: target.agent.email,
    local: isLocalAgentCandidate(mentionLocalMachineKeys(localContext), target.agent, target.instance),
  };

  const advertisedCommands = advertisedInstanceCommands(target.instance);
  const argumentIndex = commandTail.indexOf(" ");
  if (argumentIndex < 0) {
    const candidates = instanceCommandOptions(target.agent, target.instance).map((option) => ({
      ...candidateBase,
      id: `${target.agent.id}:${target.instance.id}:command-${option.id}`,
      name: option.label,
      mention: `${target.mention} ${option.token}`,
      description: option.description,
      action: option.action,
      completionSuffix: " " as const,
      schemaNodeId: option.schemaNodeId,
    }));
    return {
      active,
      candidates: filterMentionCandidates(candidates, commandTail),
      stage: "agent-command",
      stageLabel: `@${target.mention} commands`,
    };
  }

  const commandToken = commandTail.slice(0, argumentIndex).toLowerCase();
  const argumentQuery = commandTail.slice(argumentIndex + 1);
  if (commandToken === "config" || commandToken === "fast") {
    const parameters = target.instance.parameters ?? [];
    const split = argumentQuery.indexOf(" ");
    const id = commandToken === "fast" ? "fast" : split < 0 ? undefined : argumentQuery.slice(0, split);
    const query = commandToken === "fast" ? argumentQuery : split < 0 ? argumentQuery : argumentQuery.slice(split + 1);
    const parameter = parameters.find((p) => p.id === id);
    const candidates: MentionCandidate[] = id === undefined
      ? parameters.map((p) => ({
          ...candidateBase, id: `${target.instance.id}:parameter:${p.id}`, name: p.label,
          mention: `${target.mention} /config ${p.id}`,
          description: [p.currentValue && harnessParameterValueLabel(p, p.currentValue), p.notice, p.description]
            .filter(Boolean).join(" · ") || undefined,
          completionSuffix: " " as const,
        }))
      : (parameter?.options ?? []).map((value) => ({
          ...candidateBase, id: `${target.instance.id}:parameter:${id}:${value}`,
          name: parameter ? harnessParameterValueLabel(parameter, value) : value,
          description: [value === parameter?.currentValue ? "Current" : undefined,
            parameter?.choices?.find((choice) => choice.value === value)?.description].filter(Boolean).join(" · ") || undefined,
          mention: commandToken === "fast" ? `${target.mention} /fast ${value}` : `${target.mention} /config ${id} ${value}`,
        }));
    return { active, candidates: filterMentionCandidates(candidates, query), stage: "argument",
      stageLabel: parameter?.label ?? "Harness parameters" };
  }

  const advertised = advertisedCommands.find((c) => c.token.replace(/^\//, "").toLowerCase() === commandToken);
  const schemaNode = AGENT_INSTANCE_COMMAND_COMPLETION_SCHEMA.find((n) => n.token.replace(/^\//, "").toLowerCase() === commandToken);
  const supportsGoal = mcAgentSupportsGoalCommand(target.agent.type ?? "", target.instance.capabilities ?? []);
  const commandNode =
    (schemaNode && (schemaNode.id !== "goal" || advertised || supportsGoal) ? schemaNode : undefined) ||
    (advertised
      ? {
          id: advertised.token.replace(/^\//, ""),
          token: advertised.token,
          label: advertised.label,
          description: advertised.description,
          next: advertised.argumentSource
            ? { delimiter: " " as const, source: advertised.argumentSource }
            : advertised.freeform
              ? { delimiter: " " as const, freeform: true }
              : undefined,
        }
      : undefined);
  if (!commandNode) {
    return { active, candidates: [], stage: "argument", stageLabel: "Command arguments" };
  }

  const argumentSource = advertised?.argumentSource || commandNode.next?.source || undefined;
  if (argumentSource === "agent-models" || argumentSource === "agent-efforts") {
    const isModel = argumentSource === "agent-models";
    if (argumentQuery.includes(" ")) {
      return { active, candidates: [], stage: "argument", stageLabel: isModel ? "Model selected" : "Effort selected" };
    }
    const token = commandNode.token.startsWith("/") ? commandNode.token : `/${commandNode.token}`;
    const candidates: MentionCandidate[] = isModel
      ? (target.instance.models || []).flatMap<MentionCandidate>((model) => {
          const modelName = model.model?.trim();
          if (!modelName) return [];
          const selected =
            modelName.toLowerCase() === target.instance.model?.trim().toLowerCase() ||
            model.id?.trim().toLowerCase() === target.instance.model?.trim().toLowerCase();
          return [{
            ...candidateBase,
            id: `${target.agent.id}:${target.instance.id}:model-${model.id || modelName}`,
            name: model.displayName?.trim() || modelName,
            mention: `${target.mention} ${token} ${modelName}`,
            action: "agent-model-switch",
            description: selected ? "Current model" : `Switch to ${modelName}`,
            completionSuffix: " " as const,
            schemaNodeId: `${commandNode.id}:${model.id || modelName}`,
          }];
        })
      : instanceEffortOptions(target.instance).map<MentionCandidate>((option) => {
          const selected = option.effort.toLowerCase() === target.instance.effort?.trim().toLowerCase();
          return {
            ...candidateBase,
            id: `${target.agent.id}:${target.instance.id}:effort-${option.effort}`,
            name: option.effort,
            mention: `${target.mention} ${token} ${option.effort}`,
            action: "agent-effort-switch",
            description: selected ? "Current effort" : option.description || `Switch to ${option.effort}`,
            completionSuffix: " " as const,
            schemaNodeId: `${commandNode.id}:${option.effort}`,
          };
        });
    return {
      active,
      candidates: filterMentionCandidates(candidates, argumentQuery),
      stage: isModel ? "agent-model" : "agent-effort",
      stageLabel: `@${target.mention} ${isModel ? "models" : "efforts"}`,
    };
  }

  if (commandNode.id === "goal" || commandToken === "goal") {
    if (argumentQuery.includes(" ")) {
      return { active, candidates: [], stage: "argument", stageLabel: "Goal text" };
    }
    const caps = target.instance.capabilities ?? [];
    const candidates = (commandNode.next?.nodes || [])
      .filter((node) => mcAgentSupportsGoalControl(caps, node.id))
      .map((node) => schemaNodeCandidate(node, {
        ...candidateBase,
        id: `${target.agent.id}:${target.instance.id}:goal-${node.id}`,
        mention: `${target.mention} ${commandNode.token} ${node.token}`,
      }));
    return {
      active,
      candidates: filterMentionCandidates(candidates, argumentQuery),
      stage: "agent-goal",
      stageLabel: "Type a new goal, or choose an action below",
    };
  }

  return { active, candidates: [], stage: "argument", stageLabel: "Command arguments" };
}

function schemaNodeCandidate(
  node: CommandCompletionSchemaNode,
  base: Pick<MentionCandidate, "id" | "kind" | "mention" | "status" | "email" | "local">
): MentionCandidate {
  return {
    ...base,
    name: node.label,
    action: mentionCandidateAction(node.action),
    description: node.description,
    completionSuffix: node.next?.delimiter || node.trailingDelimiter || " ",
    schemaNodeId: node.id,
  };
}

function mentionCandidateAction(action: string | undefined): MentionCandidate["action"] {
  if (
    action === "agent-goal-clear" ||
    action === "agent-goal-pause" ||
    action === "agent-goal-replace" ||
    action === "agent-goal-resume" ||
    action === "agent-goal-set" ||
    action === "agent-goal-status" ||
    action === "agent-model-switch" ||
    action === "agent-effort-switch" ||
    action === "handoff-instance" ||
    action === "app-command"
  ) {
    return action;
  }
  return undefined;
}

export function instanceEffortOptions(
  instance: SerializedAgentInstance
): Array<{ effort: string; description?: string }> {
  const models = instance.models || [];
  const scoped = agentModelEntry(models, instance.model) || models.find((item) => item.isDefault) || models[0];
  const sourceModels = scoped ? [scoped] : models;
  return mcInstanceEffortOptions(
    sourceModels.map((model) => ({
      supportedEfforts: (model.supportedReasoningEfforts || []).map((e) => ({
        reasoningEffort: e.reasoningEffort ?? "",
        description: e.description,
      })),
      defaultReasoningEffort: model.defaultReasoningEffort ?? "",
    })),
  ).map((o) => ({ effort: o.effort, description: o.description }));
}

function agentReferenceCandidates(
  channel: LiveChannel,
  agent: SerializedAgent,
  agents: SerializedAgent[],
  localContext?: MentionLocalContext | null,
  instanceTargetScope: MentionInstanceTargetScope = "channel",
  reference = agent.name,
): MentionCandidate[] {
  const localMachineKeys = mentionLocalMachineKeys(localContext);
  const candidates: MentionCandidate[] = [];
  const normalized = mcMentionToken(agent.name);
  for (const member of agents) {
    if (mcMentionToken(member.name) !== normalized) continue;
    for (const instance of channelAgentInstances(channel, member, instanceTargetScope)) {
      const mention = agentInstanceMentionLabel(instance.channelInstanceId ? member.name : reference, instance);
      candidates.push({
        id: `${member.id}:${instance.id}`,
        name: instance.label?.trim() || `Instance ${instance.channelInstanceId || ""}`.trim(),
        kind: "agent",
        status: instance.status,
        ...(instance.rest ? { rest: instance.rest } : {}),
        ...(instance.offlineReason ? { offlineReason: instance.offlineReason } : {}),
        email: member.email,
        face: agentFace(member, instance.id),
        mention,
        local: isLocalAgentCandidate(localMachineKeys, member, instance),
        ...(instance.status === "busy" ? { description: "Interrupts current turn" } : {}),
        completionSuffix: " ",
        schemaNodeId: "agent-reference:instance",
      });
    }
  }
  return candidates;
}

function findMentionAgent(
  agents: SerializedAgent[],
  token: string,
  localContext?: MentionLocalContext | null,
): SerializedAgent | undefined {
  const normalized = mcMentionToken(token);
  const matches = agents.filter((agent) => mcMentionToken(agent.name) === normalized);
  if (matches.length <= 1) return matches[0];
  const localMachineKeys = mentionLocalMachineKeys(localContext);
  return matches.find((agent) => isLocalAgentCandidate(localMachineKeys, agent)) ?? matches[0];
}

export function channelAgentInstances(
  channel: LiveChannel,
  agent: SerializedAgent,
  instanceTargetScope: MentionInstanceTargetScope = "channel"
): SerializedAgentInstance[] {
  if (instanceTargetScope === "none") return [];
  const instance = channel.presence?.instances.get(presenceInstanceId(agent.instanceId || agent.id));
  return instance ? [instance] : [];
}

function findAgentInstanceTarget(
  channel: LiveChannel,
  agents: SerializedAgent[],
  targetToken: string,
  instanceTargetScope: MentionInstanceTargetScope = "channel"
): { agent: SerializedAgent; instance: SerializedAgentInstance; mention: string } | undefined {
  const targetNorm = mcMentionToken(targetToken);
  const matches: Array<{ agent: SerializedAgent; instance: SerializedAgentInstance; mention: string }> = [];
  for (const agent of agents) {
    for (const instance of channelAgentInstances(channel, agent, instanceTargetScope)) {
      const mention = agentInstanceMentionLabel(agent.name, instance);
      if (mcMentionToken(mention) === targetNorm) {
        matches.push({ agent, instance, mention });
      }
    }
  }
  return matches.length === 1 ? matches[0] : undefined;
}

export function findActiveMention(draft: string, cursor: number): ActiveMention | null {
  const at = mcLastMentionAtIndex(draft, cursor);
  if (at < 0) return null;
  if (!isMentionOpenBoundary(draft.slice(0, cursor), at)) return null;
  const active = mcBuildActiveMention(draft, cursor, at);
  return active ? { start: active.start, end: active.end, tokenEnd: active.tokenEnd, query: active.query } : null;
}

export function filterMentionCandidates(
  candidates: MentionCandidate[],
  query: string,
  limit?: number
): MentionCandidate[] {
  const indices = mcFilterMentionCandidates(
    candidates.map((c) => ({
      name: c.name,
      email: c.email ?? "",
      mention: c.mention ?? "",
      action: c.action ?? "",
      kind: c.kind,
      description: c.description ?? "",
      isLocal: Boolean(c.local),
    })),
    query,
    typeof limit === "number",
    typeof limit === "number" ? limit : 0,
  );
  return indices.map((idx) => candidates[idx]!);
}

export const DEFAULT_OPEN_MENTION_KINDS: ReadonlyArray<MentionCandidateSection["kind"]> = ["instance", "agent", "user"];
export const DEFAULT_OPEN_MENTION_ROWS = 6;
export const CONDITION_LISTING_ROWS = 12;

export function groupedMentionCandidates(
  candidates: MentionCandidate[],
  options: number | MentionCandidateSectionOptions = 2
): MentionCandidateSection[] {
  const limitPerKind = typeof options === "number" ? options : options.limitPerKind ?? 2;
  const expandedKinds = typeof options === "number" ? [] : Array.from(options.expandedKinds || []);
  const hasOpenKinds = typeof options !== "number" && Boolean(options.openKinds);
  const openKinds = hasOpenKinds ? Array.from((options as MentionCandidateSectionOptions).openKinds!) : [];
  const plans = mcGroupedMentionCandidates(
    candidates.map((c) => ({
      kind: c.kind,
      isInstance: c.kind === "agent" && c.schemaNodeId === "agent-reference:instance",
    })),
    limitPerKind,
    expandedKinds,
    hasOpenKinds,
    openKinds,
  );
  return plans.map((plan) => ({
    kind: plan.kind as MentionCandidateSection["kind"],
    label: plan.label as MentionCandidateSection["label"],
    candidates: plan.indices.map((idx) => candidates[idx]!),
    startIndex: plan.startIndex,
    totalCount: plan.totalCount,
    hiddenCount: plan.hiddenCount,
    expanded: plan.expanded,
  }));
}

export function completeMention(
  draft: string,
  cursor: number,
  candidate: MentionCandidate
): { value: string; cursor: number; mentionStart?: number } {
  const active = findActiveMention(draft, cursor);
  if (!active) return { value: draft, cursor };
  const result = mcCompleteMention(
    draft,
    active.start,
    active.tokenEnd,
    candidate.mention || candidate.name,
    candidate.completionSuffix ?? " ",
  );
  return {
    value: result.value,
    cursor: result.cursor,
    ...(result.hasMentionStart ? { mentionStart: result.mentionStart } : {}),
  };
}

export function parseAppMentions(
  draft: string,
  appConnectors: MentionAppConnector[]
): ParsedAppMention[] {
  return mcParseAppMentions(
    draft,
    appConnectors.map((app) => ({
      id: app.id,
      name: app.name,
      status: app.status ?? "",
      actions: (app.actions || []).map((a) => ({ id: a.id, label: a.label })),
    })),
  ).map((m) => ({
    token: m.token,
    appId: m.appId,
    appName: m.appName,
    status: m.status === "available" ? "available" : "planned",
    actionId: m.actionId,
    actionLabel: m.actionLabel,
  }));
}

export function mentionStatusRank(status: SerializedAgent["status"]): number {
  return isLiveAgentStatus(status) ? 0 : 1;
}

export function agentInstanceMentionLabel(
  agentName: string,
  instance: { id?: string; channelInstanceId?: string; label?: string }
): string {
  return mcAgentInstanceMentionLabel(agentName, instance.channelInstanceId ?? "", instance.label ?? "");
}

export function isLocalAgentCandidate(
  localMachineKeys: Set<string>,
  agent?: SerializedAgent,
  instance?: { machineId?: string; hostId?: string; hostName?: string }
): boolean {
  return mcIsLocalAgentCandidate(
    [...localMachineKeys],
    Boolean(instance),
    instance?.machineId ?? "",
    Boolean(agent),
    metadataString(agent?.metadata, "machineId"),
  );
}

export function mentionLocalMachineKeys(context?: MentionLocalContext | null): Set<string> {
  const key = typeof context?.machineId === "string" ? context.machineId.trim() : "";
  return key ? new Set([key]) : new Set();
}
