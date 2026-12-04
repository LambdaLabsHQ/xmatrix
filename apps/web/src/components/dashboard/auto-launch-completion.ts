import { registrationMachineName } from "./machine-name-presentation";
import {
  AUTO_LAUNCH_FIELDS,
  agentPresetForLauncher,
  formatAutoLaunchMention,
  formatHandoffMention,
  isAutoHandoffSuccessor,
  launchHarnessParameters,
  machineLaunchTagValue,
  machineMentionValue,
  machineTagSelects,
  parseAutoLaunchMentions,
  parseHandoffInstanceMentions,
  parseLaunchConditions,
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

const HORIZONTAL_SPACE_RE = /[\t\p{Zs}]/u;
const NON_HORIZONTAL_SPACE_RE = /[^\t\p{Zs}]/u;
/** Matches exactly one trailing horizontal space (never two+ spaces, which signal moving on to prose). */
export const SINGLE_HORIZONTAL_SPACE_END_RE = /(?:^|[^\t\p{Zs}])[\t\p{Zs}]$/u;

/** Field text is completion syntax only inside an unfinished summon on the same line, never across a newline or in ordinary prose. */
export function findLaunchFieldCompletion(body: string, cursor: number): ActiveMention | null {
  if (cursor < 0) return null;
  const before = body.slice(0, cursor);
  const match = /(?:^|[\t\p{Zs}])([a-zA-Z][a-zA-Z0-9_.-]*)(?::("(?:[^"]|"")*"?|[^\s]*))?$/u.exec(before) ??
    // A bare value (`Laptop`, `/work/app`, `高`) also continues a summon: the
    // field is implied by whichever condition the value names.
    /(?:^|[\t\p{Zs}])([^\s@＠:"]+)$/u.exec(before);
  if (!match) return null;
  const field = match[1]!;
  const hasColon = match[0].includes(":");
  if (hasColon && !field.startsWith("param.") && field !== "param" && field !== "fast" &&
      !AUTO_LAUNCH_FIELDS.some(key => key !== "parameters" && key === field)) return null;
  const start = match.index + (HORIZONTAL_SPACE_RE.test(match[0][0]!) ? 1 : 0);
  const prefix = body.slice(0, start);
  if (!summonAtCompletion(prefix, start)) return null;
  let tokenEnd = cursor;
  // Replace the whole field when editing in its middle, including quoted paths.
  let quoted = false;
  for (let index = start; index < body.length; index++) {
    const char = body[index];
    if (char === '"') {
      if (quoted && body[index + 1] === '"') { index++; continue; }
      quoted = !quoted;
    }
    if (!quoted && /\s/u.test(char!)) { tokenEnd = Math.max(cursor, index); break; }
    tokenEnd = index + 1;
  }
  return { start, end: cursor, tokenEnd, query: before.slice(start) };
}

/** A word that names a field or may still become one (`rep`, `param.`, `repo:x`), not only a value. */
export function launchFieldPrefix(word: string): boolean {
  if (word.includes(":")) return true;
  const typed = word.toLowerCase();
  return typed.startsWith("param.") || "param".startsWith(typed) || "fast".startsWith(typed) ||
    AUTO_LAUNCH_FIELDS.some(key => key !== "parameters" && key.startsWith(typed));
}

/** Does a condition row's value (or Agent name) begin with, or have a word beginning with, `typed`? */
function launchValueMatches(candidate: MentionCandidate, typed: string): boolean {
  const name = candidate.name.replace(/^[@＠]/u, "");
  const separator = name.indexOf(":");
  const value = (separator >= 0 ? name.slice(separator + 1) : name).toLowerCase();
  return value.startsWith(typed) || value.split(/[^\p{L}\p{N}]+/u).some(word => word && word.startsWith(typed));
}

/**
 * Fields already declared after `afterOffset` on the same summon (before any
 * newline or prose), so editing in the middle of an existing summon never
 * offers duplicate conditions that Hub would reject.
 */
export function trailingSummonFields(body: string, afterOffset: number): ReadonlySet<AutoLaunchField> {
  if (afterOffset < 0 || afterOffset >= body.length) return new Set();
  const tail = body.slice(afterOffset);
  if (!/^[\t\p{Zs}]+/u.test(tail)) return new Set();
  const parsed = parseLaunchConditions(tail, 0);
  const fields = new Set<AutoLaunchField>();
  for (const condition of parsed.conditions) {
    fields.add(condition.field);
  }
  return fields;
}

/** Whether a candidate's own launch field key (or `param.<id>` key) starts with `typed`. */
function launchFieldKeyMatches(candidate: MentionCandidate, typed: string): boolean {
  const field = candidate.launchField;
  if (!field) return false;
  if (field !== "parameters") return field.startsWith(typed);
  const colon = candidate.name.indexOf(":");
  const key = (colon >= 0 ? candidate.name.slice(0, colon) : candidate.name).toLowerCase();
  const paramId = key.startsWith("param.") ? key.slice(6) : key;
  return key.startsWith(typed) || paramId.startsWith(typed);
}

/**
 * Candidates for a word typed after a summon. A field name or `field:value`
 * filters by field; a bare value (`Lap`) finds every condition whose value
 * it names, so the second condition needs no more typing than the first.
 * When `query` is a field prefix (e.g. `m`, `mo`, `ma`, `ef`), matching
 * launch-field keys rank ahead of `param.*` and value-prefix matches instead
 * of falling back to arbitrary substring matches across `repo:`/`pwd:` names.
 */
export function launchFieldCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  if (!query || query.includes(":")) return filterLaunchCandidates(candidates, query);
  const typed = query.toLowerCase();
  const byValue = candidates.filter(candidate => candidate.id !== "launch:auto" && launchValueMatches(candidate, typed));
  if (!launchFieldPrefix(query)) return byValue;
  const byPrimaryField = candidates.filter(
    candidate => candidate.launchField && candidate.launchField !== "parameters" && candidate.launchField.startsWith(typed),
  );
  const byParamField = candidates.filter(
    candidate => candidate.launchField === "parameters" && launchFieldKeyMatches(candidate, typed),
  );
  const ordered: MentionCandidate[] = [];
  const seen = new Set<MentionCandidate>();
  for (const group of [byPrimaryField, byParamField, byValue]) {
    for (const candidate of group) {
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      ordered.push(candidate);
    }
  }
  return ordered;
}

export function filterLaunchCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  const separator = query.indexOf(":");
  const field = query.slice(0, separator);
  if (separator >= 0 && (field.startsWith("param.") || field === "fast")) {
    const id = field === "fast" ? "fast" : field.slice(6);
    const value = query.slice(separator + 1).replace(/^"|"$/gu, "").replaceAll('""', '"').toLowerCase();
    return candidates.filter(candidate => {
      const selected = candidate.launchTags && launchHarnessParameters(candidate.launchTags)[id];
      return selected !== undefined && selected.toLowerCase().includes(value);
    });
  }
  if (separator >= 0 && AUTO_LAUNCH_FIELDS.some(key => key === field)) {
    const value = query.slice(separator + 1).replace(/^"|"$/gu, "").replaceAll('""', '"').toLowerCase();
    return candidates.filter(candidate => {
      const tags = candidate.launchTags;
      const tag = tags?.[field as AutoLaunchField];
      return candidate.launchField === field && tag !== undefined && `${tag} ${candidate.name}`.toLowerCase().includes(value);
    });
  }
  return candidates.filter(candidate => `${candidate.name} ${candidate.description}`.toLowerCase().includes(query.toLowerCase()));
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
};

/** Suggestions use visible catalog facts. Selecting a label never grants access. */
export function autoLaunchCandidates(targets: SpaceLaunchTargetsResponse | undefined,
  selected: AutoLaunchTags = {}, registrations: readonly AgentRegistrationSummary[] = [],
  autoDescription = "Picks an Agent by what each is good at"): MentionCandidate[] {
  // Named as it is typed, like every Agent beside it.
  const result: MentionCandidate[] = [{ id: "launch:auto", name: "auto", kind: "launch", status: "offline",
    description: autoDescription, launchTags: {} }];
  const seen = new Set<string>();
  const onlineMachines = new Set<string>();
  const offlineMachines = new Set<string>();
  for (const registration of registrations) {
    const online = registration.live?.machine.online;
    if (online === true) onlineMachines.add(registration.key.machineId);
    else if (online === false) offlineMachines.add(registration.key.machineId);
  }
  for (const machineId of onlineMachines) offlineMachines.delete(machineId);
  const add = (field: keyof AutoLaunchTags, value: string, label = value, extra: AutoLaunchTags = {}, unavailable?: string) => {
    // One value per condition: once a field is set, that field offers no more
    // options. The human removes it from the message to choose another.
    if (selected[field] !== undefined) return;
    // A repository and a directory are one choice of where to work; a summon
    // that names either can no longer take the other.
    if ((field === "repo" || field === "pwd") && (selected.repo !== undefined || selected.pwd !== undefined)) return;
    const id = `launch:${field}:${value}:${extra.machine ?? ""}`;
    if (seen.has(id)) return;
    seen.add(id);
    result.push({ id, name: field === "harness" ? `@${label}` : `${field}:${label}`, kind: "launch", status: "offline",
      description: unavailable ?? AUTO_LAUNCH_FIELD_LABEL[field], ...(unavailable ? { unavailable } : {}),
      launchField: field, launchTags: { [field]: value, ...extra } });
  };
  for (const repo of targets?.repos ?? []) add("repo", repo.value);
  // A directory names its Machine as the owner did; a hostname never selects one.
  for (const workspace of targets?.workspaces ?? []) {
    const machineName = registrationMachineName(registrations, workspace.machineId, workspace.ownerUserId) ?? "";
    if (!selected.machine || machineTagSelects(selected.machine, workspace.machineId, machineName)) {
      const machine = machineMentionValue(workspace.machineId, machineName);
      add("pwd", workspace.canonicalCwd, `${workspace.canonicalCwd} · ${machine === workspace.machineId
        ? machineLaunchTagValue(workspace.machineId) : machine}`, { machine },
        offlineMachines.has(workspace.machineId) ? "Offline" : undefined);
    }
  }
  for (const registration of registrations) {
    const { machineId, harness } = registration.key;
    if (registration.state !== "enabled" || !registration.routingReady ||
        selected.machine && !machineTagSelects(selected.machine, machineId, registration.machineName) ||
        selected.harness && selected.harness !== harness) continue;
    // Allowed models are the complete list. An empty list runs the runtime
    // default, so only that model's efforts are offered, unless its daemon
    // switches the runtime to a model from the runtime's own catalog.
    const allowed = registration.models;
    const native = !allowed.length && registration.nativeModels === true;
    const named = (model: RoutingModelOption) => !selected.model || (native
      ? routingModelOptionNamed(model, selected.model) : selected.model === model.model);
    const observed = (registration.modelCatalog ?? []).filter(model => model.model && (allowed.length
      ? allowed.includes(model.model) : native || model.model === registration.parameterModel));
    // A native catalog is addressed by any name it gives a model, so an opaque
    // selector is written as that model's name. A declared list is matched exactly.
    const reported = allowed.length || native
      ? observed.map(model => native ? routingModelWrittenName(model, observed) : model.model) : [];
    const selectedModel = native && selected.model ? observed.find(named)?.model ?? selected.model : selected.model;
    if (selected.model && (native ? !observed.some(named) : !allowed.includes(selected.model))) continue;
    const spoken = machineMentionValue(machineId, registration.machineName);
    add("machine", spoken, spoken === machineId ? machineLaunchTagValue(machineId) : registration.machineName,
      {}, offlineMachines.has(machineId) ? "Offline" : undefined);
    add("harness", harness);
    const selectedParameters = launchHarnessParameters(selected);
    for (const parameter of registration.parameters ?? []) {
      if (selectedParameters[parameter.id] !== undefined || ["model", "models", "effort", "reasoning_effort"].includes(parameter.id) ||
          selectedModel && registration.parameterModel && selectedModel !== registration.parameterModel) continue;
      for (const value of parameter.options) {
        const id = `launch:parameter:${parameter.id}:${value}`;
        if (seen.has(id)) continue;
        seen.add(id);
        result.push({ id, name: `param.${parameter.id}:${value}`, kind: "launch", status: "offline", description: parameter.label,
          launchField: "parameters", launchTags: { parameters: JSON.stringify({ [parameter.id]: value }) } });
      }
    }
    for (const model of reported.length ? reported : allowed) add("model", model);
    for (const model of observed) {
      if (!named(model) || native && !selected.model && model.model !== registration.parameterModel) continue;
      for (const effort of model.efforts) add("effort", effort.value);
    }
  }
  const listed = interleaveLaunchFields(result);
  // `@auto` chooses among Agents that can take work. With none registered,
  // the row only writes a summon that cannot start.
  if (listed.some(candidate => candidate.launchTags?.harness !== undefined)) return listed;
  return listed.filter(candidate => candidate.id !== "launch:auto");
}

/**
 * A folded listing shows only its first rows, so one long field (a Space's
 * hundred repositories) must not hide every other kind of condition. Rows take
 * turns by field — one repository, one machine, one effort, … — keeping each
 * field's own order, so the first screen names every kind a summon can take.
 */
function interleaveLaunchFields(candidates: MentionCandidate[]): MentionCandidate[] {
  const groups = new Map<string, MentionCandidate[]>();
  for (const candidate of candidates) {
    const key = candidate.launchField ?? candidate.id;
    groups.set(key, [...groups.get(key) ?? [], candidate]);
  }
  const lists = [...groups.values()];
  const result: MentionCandidate[] = [];
  for (let round = 0; result.length < candidates.length; round++) {
    for (const list of lists) if (list[round]) result.push(list[round]!);
  }
  return result;
}

/**
 * A fresh `@` names who to summon, so it offers only runtimes, plus `@auto`
 * when one of them can take work. Repository, directory, machine, model and effort are
 * conditions on a summon: they are offered once the summon exists, typed after it.
 */
export function summonStartCandidates(candidates: MentionCandidate[]): MentionCandidate[] {
  return candidates.filter(candidate => candidate.id === "launch:auto" || candidate.launchTags?.harness !== undefined)
    .map(candidate => ({ ...candidate, kind: "agent" }));
}

/**
 * A fresh `@` also takes a condition as its first word: `@Lap` offers
 * `@machine:Laptop`, a summon that fixes the machine and lets Jev choose the
 * rest. Matched on the value's words (or the field being typed), not on the
 * field's description, so a short query does not list every condition.
 */
export function summonConditionCandidates(candidates: MentionCandidate[], query: string): MentionCandidate[] {
  if (!query) return [];
  const conditions = candidates.filter(candidate => candidate.launchField && candidate.launchField !== "harness");
  const typed = query.toLowerCase();
  const matched = query.includes(":") ? filterLaunchCandidates(conditions, query) : conditions.filter(candidate => {
    const [field, ...rest] = candidate.name.split(":");
    const value = rest.join(":").toLowerCase();
    return field!.startsWith(typed) || value.startsWith(typed) ||
      value.split(/[^\p{L}\p{N}]+/u).some(word => word.startsWith(typed));
  });
  return matched.map(candidate => ({ ...candidate, name: `@${candidate.name}` }));
}

/**
 * Condition-first candidates for `:handoff:@<query>`, e.g. `:handoff:@Lap` ->
 * `@<source>:<n>:handoff:@machine:Laptop`. Locations (`repo:`, `pwd:`) are
 * excluded because a handoff inherits the source work site.
 */
export function handoffSuccessorConditionCandidates(
  sourceMention: string,
  registrations: readonly AgentRegistrationSummary[] = [],
  query: string,
  autoDescription?: string,
): MentionCandidate[] {
  const all = autoLaunchCandidates(undefined, {}, registrations, autoDescription);
  const matched = query
    ? summonConditionCandidates(all, query)
    : all
        .filter(candidate => candidate.launchField && candidate.launchField !== "harness")
        .map(candidate => ({ ...candidate, name: `@${candidate.name}` }));
  return matched
    .filter(candidate => candidate.launchTags && Object.keys(candidate.launchTags).length > 0)
    .map(candidate => ({
      ...candidate,
      id: `handoff:${sourceMention}:${candidate.id}`,
      mention: formatHandoffMention(sourceMention, candidate.launchTags!, true).slice(1),
      action: "handoff-instance" as const,
      completionSuffix: " " as const,
      launchTags: undefined,
    }));
}

/** Only an explicit completion replaces the active fragment; surrounding text is immutable. */
export function completeLaunchFragment(body: string, active: ActiveMention, picked: AutoLaunchTags) {
  const prefix = body.slice(0, active.start);
  const hasConditions = Object.keys(picked).length > 0;
  const summon = summonAtCompletion(prefix, active.start);
  if (picked.harness) {
    const start = summon?.start ?? active.start;
    const head = summon?.handoffPrefix ?? "";
    const fragment = `${head}${formatAutoLaunchMention({ ...summon?.tags, ...picked }, true)}`;
    const suffix = body.slice(active.tokenEnd);
    const inserted = fragment + (/^\s/u.test(suffix) ? "" : " ");
    return { value: body.slice(0, start) + inserted + suffix, cursor: start + inserted.length };
  }
  const canonical = formatAutoLaunchMention(picked);
  // A condition after a summon is just a field. A fresh condition is itself the
  // summon's first word (`@machine:Laptop`); a fresh Auto inserts `@auto`.
  const fragment = !hasConditions ? canonical
    : `${summon ? "" : "@"}${canonical.slice("@auto ".length)}`;
  const suffix = body.slice(active.tokenEnd);
  const inserted = fragment + (/^\s/u.test(suffix) ? "" : " ");
  return { value: prefix + inserted + suffix, cursor: prefix.length + inserted.length };
}

export type CompletionSummon = AutoLaunchMention & {
  /** Present when continuing a handoff (`@source:n:handoff:`), so picking a harness keeps it. */
  handoffPrefix?: string;
};

/**
 * The summon or handoff a condition typed at `tokenStart` is being added to.
 *
 * A message may summon or hand off several Agents, so a picked condition
 * belongs to the one this word continues rather than to whichever comes first.
 * Only whitespace may separate them: once a word intervenes, the author has
 * moved on and is writing prose or a new one.
 */
export function summonAtCompletion(body: string, tokenStart: number): CompletionSummon | undefined {
  const handoffs: CompletionSummon[] = parseHandoffInstanceMentions(body).map(handoff => {
    const harness = !handoff.conditionFirst && !isAutoHandoffSuccessor(handoff.successorName)
      ? agentPresetForLauncher(handoff.successorName)?.id ?? handoff.successorName
      : handoff.tags.harness;
    return {
      start: handoff.start,
      end: handoff.end,
      text: body.slice(handoff.start, handoff.end),
      tags: { ...handoff.tags, ...(harness ? { harness } : {}) },
      conditions: handoff.conditions,
      ...(handoff.error ? { error: handoff.error } : {}),
      handoffPrefix: body.slice(handoff.start, handoff.successorStart),
    };
  });
  const candidates: CompletionSummon[] = [...parseAutoLaunchMentions(body), ...handoffs]
    .sort((left, right) => left.end - right.end);
  for (let index = candidates.length - 1; index >= 0; index--) {
    const summon = candidates[index]!;
    if (summon.end > tokenStart) continue;
    return summon.error || NON_HORIZONTAL_SPACE_RE.test(body.slice(summon.end, tokenStart)) ? undefined : summon;
  }
  return undefined;
}

/**
 * Inserts `@<source>:handoff:@` at the start of the composer draft so the
 * completion panel opens immediately for targets and launch parameters while
 * preserving any message text the author already typed.
 */
export function insertHandoffIntoDraft(
  draft: string,
  source: string,
): { value: string; cursor: number } {
  const target = source.trim().replace(/^[@＠]/u, "");
  if (!target) return { value: draft, cursor: draft.length };
  const token = `@${target}:handoff:@`;
  const trimmed = draft.trimStart();
  let remainder = trimmed;
  const parsed = parseHandoffInstanceMentions(trimmed);
  if (parsed[0] && parsed[0].start === 0) {
    remainder = trimmed.slice(parsed[0].end).trimStart();
  } else {
    const partial = /^[@＠][^\s:]+:[1-9]\d*:handoff:(?:[@＠][^\s]*)?/u.exec(trimmed);
    if (partial) {
      remainder = trimmed.slice(partial[0].length).trimStart();
    }
  }
  if (!remainder) {
    return { value: token, cursor: token.length };
  }
  return { value: `${token} ${remainder}`, cursor: token.length };
}
