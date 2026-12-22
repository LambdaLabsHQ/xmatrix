import {
  alcCompleteLaunchFragment,
  alcFilterLaunchCandidateIndices,
  alcHasLeadingHorizontalSpace,
  alcInterleaveFieldIndices,
  alcIsSummonAlreadyLanded,
  alcLaunchFieldCandidateIndices,
  alcLaunchFieldPrefix,
  alcMatchLaunchFieldCandidate,
  alcSelectSummonAtCompletion,
  alcSummonConditionIndices,
  alcSummonStartIndices,
} from "#mbt/memory_selection";
import { registrationMachineName } from "./machine-name-presentation";
import {
  LAUNCH_REUSE_POLICIES,
  encodeMbtSentinelJson,
  formatAutoLaunchMention,
  launchHarnessParameters,
  machineLaunchTagValue,
  machineMentionValue,
  machineTagSelects,
  parseAutoLaunchMentions,
  parseLaunchConditions,
  pendingBlockCommands,
  routingModelOptionNamed,
  routingModelWrittenName,
  type AutoLaunchField,
  type AutoLaunchMention,
  type AutoLaunchTags,
  type AgentRegistrationSummary,
  type RoutingModelOption,
  type SpaceLaunchTargetsResponse,
} from "@xmatrix/protocol";
import type { ActiveMention, MentionCandidate } from "./mention-complete";

/** Matches exactly one trailing horizontal space (never two+ spaces, which signal moving on to prose). */
export const SINGLE_HORIZONTAL_SPACE_END_RE = /(?:^|[^\t\p{Zs}])[\t\p{Zs}]$/u;

function toMbtFilterInputs(candidates: readonly MentionCandidate[], query: string) {
  const sep = query.indexOf(":");
  const queryField = sep >= 0 ? query.slice(0, sep) : "";
  const isParamQuery = queryField.startsWith("param.") || queryField === "fast";
  return candidates.map((candidate) => {
    const tags = candidate.launchTags;
    const tagVal = queryField && tags ? tags[queryField as AutoLaunchField] : undefined;
    return {
      id: candidate.id,
      name: candidate.name,
      description: candidate.description ?? "",
      launchField: candidate.launchField ?? "",
      hasHarnessTag: tags?.harness !== undefined,
      tagValue: tagVal ?? "",
      hasTagValue: tagVal !== undefined,
      paramValuesJson: isParamQuery && tags ? encodeMbtSentinelJson(launchHarnessParameters(tags)) : "",
    };
  });
}

/** Field text is completion syntax only inside an unfinished summon on the same line, never across a newline or in ordinary prose. */
export function findLaunchFieldCompletion(body: string, cursor: number): ActiveMention | null {
  if (cursor < 0) return null;
  const found = alcMatchLaunchFieldCandidate(body, cursor);
  if (!found) return null;
  const prefix = body.slice(0, found.start);
  if (!summonAtCompletion(prefix, found.start)) return null;
  return {
    start: found.start,
    end: found.end,
    tokenEnd: found.tokenEnd,
    query: found.query,
  };
}

/** A word that names a field or may still become one (`rep`, `param.`, `repo:x`), not only a value. */
export function launchFieldPrefix(word: string): boolean {
  return alcLaunchFieldPrefix(word);
}

/**
 * Fields already declared after `afterOffset` on the same summon (before any
 * newline or prose), so editing in the middle of an existing summon never
 * offers duplicate conditions that Hub would reject.
 */
export function trailingSummonFields(body: string, afterOffset: number): ReadonlySet<AutoLaunchField> {
  if (afterOffset < 0 || afterOffset >= body.length) return new Set();
  const tail = body.slice(afterOffset);
  if (!alcHasLeadingHorizontalSpace(tail)) return new Set();
  const parsed = parseLaunchConditions(tail, 0);
  const fields = new Set<AutoLaunchField>();
  for (const condition of parsed.conditions) {
    fields.add(condition.field);
  }
  return fields;
}

/**
 * Candidates for a word typed after a summon. A field name or `field:value`
 * filters by field; a bare value (`Lap`) finds every condition whose value
 * it names, so the second condition needs no more typing than the first.
 */
export function launchFieldCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  const indices = alcLaunchFieldCandidateIndices(toMbtFilterInputs(candidates, query), query);
  return indices.map((idx) => candidates[idx]!);
}

export function filterLaunchCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  const indices = alcFilterLaunchCandidateIndices(toMbtFilterInputs(candidates, query), query);
  return indices.map((idx) => candidates[idx]!);
}

/** One name per launch field. Composer chips and completion rows both read it. */
export const AUTO_LAUNCH_FIELD_LABEL: Record<AutoLaunchField, string> = {
  repo: "Repository",
  pwd: "Directory",
  machine: "Machine",
  model: "Model",
  effort: "Reasoning effort",
  harness: "Agent",
  launch: "Launch",
  parameters: "Harness parameter",
  goal: "Goal",
  reuse: "Reuse existing",
};

/** Suggestions use visible catalog facts. Selecting a label never grants access. */
export function autoLaunchCandidates(
  targets: SpaceLaunchTargetsResponse | undefined,
  selected: AutoLaunchTags = {},
  registrations: readonly AgentRegistrationSummary[] = [],
  autoDescription = "Picks an Agent by what each is good at",
): MentionCandidate[] {
  const result: MentionCandidate[] = [{
    id: "launch:auto",
    name: "auto",
    kind: "launch",
    status: "offline",
    description: autoDescription,
    launchTags: {},
  }];
  const seen = new Set<string>();
  const onlineMachines = new Set<string>();
  const offlineMachines = new Set<string>();
  for (const registration of registrations) {
    const online = registration.live?.machine.online;
    if (online === true) onlineMachines.add(registration.key.machineId);
    else if (online === false) offlineMachines.add(registration.key.machineId);
  }
  for (const machineId of onlineMachines) offlineMachines.delete(machineId);
  const add = (
    field: keyof AutoLaunchTags,
    value: string,
    label = value,
    extra: AutoLaunchTags = {},
    unavailable?: string,
  ) => {
    if (selected[field] !== undefined) return;
    if ((field === "repo" || field === "pwd") && (selected.repo !== undefined || selected.pwd !== undefined)) return;
    const id = `launch:${field}:${value}:${extra.machine ?? ""}`;
    if (seen.has(id)) return;
    seen.add(id);
    result.push({
      id,
      name: field === "harness" ? `@${label}` : `${field}:${label}`,
      kind: "launch",
      status: "offline",
      description: unavailable ?? AUTO_LAUNCH_FIELD_LABEL[field],
      ...(unavailable ? { unavailable } : {}),
      launchField: field,
      launchTags: { [field]: value, ...extra },
    });
  };
  for (const repo of targets?.repos ?? []) add("repo", repo.value);
  for (const workspace of targets?.workspaces ?? []) {
    const machineName = registrationMachineName(registrations, workspace.machineId, workspace.ownerUserId) ?? "";
    if (!selected.machine || machineTagSelects(selected.machine, workspace.machineId, machineName)) {
      const machine = machineMentionValue(workspace.machineId, machineName);
      add(
        "pwd",
        workspace.canonicalCwd,
        `${workspace.canonicalCwd} · ${machine === workspace.machineId ? machineLaunchTagValue(workspace.machineId) : machine}`,
        { machine },
        offlineMachines.has(workspace.machineId) ? "Offline" : undefined,
      );
    }
  }
  for (const registration of registrations) {
    const { machineId, harness } = registration.key;
    if (
      registration.state !== "enabled" ||
      !registration.routingReady ||
      (selected.machine && !machineTagSelects(selected.machine, machineId, registration.machineName)) ||
      (selected.harness && selected.harness !== harness)
    ) {
      continue;
    }
    const allowed = registration.models;
    const native = !allowed.length && registration.nativeModels === true;
    const named = (model: RoutingModelOption) =>
      !selected.model || (native ? routingModelOptionNamed(model, selected.model) : selected.model === model.model);
    const observed = (registration.modelCatalog ?? []).filter(
      (model) => model.model && (allowed.length ? allowed.includes(model.model) : native || model.model === registration.parameterModel),
    );
    const reported = allowed.length || native
      ? observed.map((model) => (native ? routingModelWrittenName(model, observed) : model.model))
      : [];
    const selectedModel = native && selected.model ? observed.find(named)?.model ?? selected.model : selected.model;
    if (selected.model && (native ? !observed.some(named) : !allowed.includes(selected.model))) continue;
    const spoken = machineMentionValue(machineId, registration.machineName);
    add(
      "machine",
      spoken,
      spoken === machineId ? machineLaunchTagValue(machineId) : registration.machineName,
      {},
      offlineMachines.has(machineId) ? "Offline" : undefined,
    );
    add("harness", harness);
    const selectedParameters = launchHarnessParameters(selected);
    for (const parameter of registration.parameters ?? []) {
      if (
        selectedParameters[parameter.id] !== undefined ||
        ["model", "models", "effort", "reasoning_effort"].includes(parameter.id) ||
        (selectedModel && registration.parameterModel && selectedModel !== registration.parameterModel)
      ) {
        continue;
      }
      for (const value of parameter.options) {
        const id = `launch:parameter:${parameter.id}:${value}`;
        if (seen.has(id)) continue;
        seen.add(id);
        result.push({
          id,
          name: `param.${parameter.id}:${value}`,
          kind: "launch",
          status: "offline",
          description: parameter.label,
          launchField: "parameters",
          launchTags: { parameters: JSON.stringify({ [parameter.id]: value }) },
        });
      }
    }
    for (const model of reported.length ? reported : allowed) add("model", model);
    for (const model of observed) {
      if (!named(model) || (native && !selected.model && model.model !== registration.parameterModel)) continue;
      for (const effort of model.efforts) add("effort", effort.value);
    }
  }
  for (const policy of LAUNCH_REUSE_POLICIES) add("reuse", policy);
  const interleavedOrder = alcInterleaveFieldIndices(result.map((c) => c.launchField ?? c.id));
  const listed = interleavedOrder.map((idx) => result[idx]!);
  if (listed.some((candidate) => candidate.launchTags?.harness !== undefined)) return listed;
  return listed.filter((candidate) => candidate.id !== "launch:auto");
}

/**
 * A fresh `@` names who to summon, so it offers only runtimes, plus `@auto`
 * when one of them can take work.
 */
export function summonStartCandidates(candidates: MentionCandidate[]): MentionCandidate[] {
  const indices = alcSummonStartIndices(toMbtFilterInputs(candidates, ""));
  return indices.map((idx) => ({ ...candidates[idx]!, kind: "agent" }));
}

/**
 * A fresh `@` also takes a condition as its first word: `@Lap` offers
 * `@machine:Laptop`, a summon that fixes the machine and lets Jev choose the
 * rest.
 */
export function summonConditionCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  const indices = alcSummonConditionIndices(toMbtFilterInputs(candidates, query), query);
  return indices.map((idx) => {
    const candidate = candidates[idx]!;
    return { ...candidate, name: `@${candidate.name}` };
  });
}

/** Only an explicit completion replaces the active fragment; surrounding text is immutable. */
export function completeLaunchFragment(body: string, active: ActiveMention, picked: AutoLaunchTags) {
  const prefix = body.slice(0, active.start);
  const hasConditions = Object.keys(picked).length > 0;
  const isFreshMention = /^[@＠]/u.test(body.slice(active.start));
  const summon = isFreshMention ? undefined : summonAtCompletion(prefix, active.start);
  const formattedCanonical = picked.harness
    ? formatAutoLaunchMention({ ...summon?.tags, ...picked }, true)
    : formatAutoLaunchMention(picked);
  const res = alcCompleteLaunchFragment(
    body,
    active.start,
    active.tokenEnd,
    Boolean(summon),
    summon?.start ?? 0,
    Boolean(picked.harness),
    hasConditions,
    formattedCanonical,
  );
  return { value: res.value, cursor: res.cursor };
}

export type CompletionSummon = AutoLaunchMention;

/**
 * The declarative summon a condition typed at `tokenStart` is being added to.
 */
export function summonAtCompletion(body: string, tokenStart: number): CompletionSummon | undefined {
  const parsed = parseAutoLaunchMentions(body);
  const idx = alcSelectSummonAtCompletion(
    body,
    tokenStart,
    parsed.map((s) => ({ start: s.start, end: s.end, hasError: Boolean(s.error) })),
  );
  return idx >= 0 ? parsed[idx] : undefined;
}

/**
 * True when `summon` is already landed in `landedDraft` (i.e. NOT present in
 * `pendingBlockCommands(landedDraft, draft)`).
 */
export function isSummonAlreadyLanded(
  landedDraft: string | undefined,
  draft: string,
  summon: Pick<CompletionSummon, "start" | "end"> | undefined,
): boolean {
  if (!landedDraft || !summon) return false;
  const pendingSummons = pendingBlockCommands(landedDraft, draft)
    .filter((command) => command.kind === "summon")
    .map((command) => ({ start: command.start, end: command.end }));
  return alcIsSummonAlreadyLanded(summon.start, summon.end, pendingSummons);
}
