import { launchPreviewIntentMode, launchWorkspaceOverrideMode } from "@xmatrix/core-mbt";
import {
  agentPresetForLauncher,
  formatAutoLaunchMention,
  hasRetiredAgentLaunchMention,
  machineLaunchTagValue,
  machineMentionValue,
  machineTagSelects,
  parseConnectorInvocation,
  parseMessageInteraction,
  routingModelOptionNamed,
  routingModelWrittenName,
  type AgentRegistrationSummary,
  type AutoLaunchTags,
  type RoutingModelOption,
  type SpaceLaunchPreviewResponse,
  type SpaceLaunchPreviewSelection,
  type SpaceLaunchTargetsResponse,
} from "@xmatrix/protocol";
import { registrationMachineName } from "./machine-name-presentation";

export type ComposerLaunchMode = "new-conversation" | "explicit-summon";

export interface ComposerLaunchIntent {
  mode: ComposerLaunchMode;
  body: string;
  askToStart: boolean;
  writtenTags: AutoLaunchTags;
  summonSpan?: { start: number; end: number; text: string };
}

/**
 * Author-pinned overrides made in the composer launch bar.
 * - `undefined`: let Jev (or the written summon tag) decide.
 * - `model: ""`: author explicitly pinned the runtime's default model.
 * - `disabled: true`: author explicitly chose "Don't start" for a new conversation.
 */
export interface ComposerLaunchOverrides {
  disabled?: boolean;
  harness?: string;
  model?: string;
  effort?: string;
  machine?: string;
  repo?: string;
  pwd?: string;
}

export interface ComposerLaunchHarnessOption {
  harness: string;
  displayName: string;
  online: boolean;
}

export interface ComposerLaunchMachineOption {
  value: string;
  label: string;
  machineId: string;
  online: boolean;
}

export interface ComposerLaunchModelOption {
  value: string;
  label: string;
  isDefault?: boolean;
}

export interface ComposerLaunchEffortOption {
  value: string;
  description?: string;
}

export interface ComposerLaunchWorkspaceOption {
  kind: "repo" | "pwd";
  value: string;
  label: string;
  machine?: string;
}

export interface ComposerLaunchOptions {
  harnesses: ComposerLaunchHarnessOption[];
  machines: ComposerLaunchMachineOption[];
  models: ComposerLaunchModelOption[];
  offersRuntimeDefaultModel: boolean;
  runtimeDefaultModelLabel?: string;
  efforts: ComposerLaunchEffortOption[];
  workspaces: ComposerLaunchWorkspaceOption[];
}

function hasIncompleteTrailingMention(draft: string): boolean {
  return /(?:^|\s)[@＠][^\s]*$/u.test(draft);
}

/**
 * Decide whether the current composer draft should run live Jev launch preview:
 * - A single operational launch summon (`@auto`, `@claude`, `@machine:…`) in any
 *   conversation, once it has prose or existing channel context.
 * - A new conversation draft (or an empty auto-named / discussion conversation)
 *   with no `@`, slash command, or connector command.
 */
export function resolveComposerLaunchIntent(input: {
  draft: string;
  startsConversation: boolean;
  isEmptyAutoConversation?: boolean;
  hasChannelHistory?: boolean;
}): ComposerLaunchIntent | null {
  const draft = input.draft;
  const trimmed = draft.trim();
  if (!trimmed) return null;
  const quickBlocked = trimmed.startsWith("/") || Boolean(parseConnectorInvocation(draft)) || hasRetiredAgentLaunchMention(draft);
  const plan = quickBlocked ? null : parseMessageInteraction(draft);
  const summon = plan?.launches.length === 1 ? plan.launches[0] : undefined;
  const hasProseBeforeSummon = Boolean(summon && draft.slice(0, summon.start).trim().length > 0);
  const mode = launchPreviewIntentMode({
    blockedSyntax: quickBlocked || Boolean(plan && (
      plan.refused ||
      plan.stop ||
      plan.interrupt ||
      plan.blockRevision ||
      plan.controls.length > 0 ||
      plan.collaborators.blocks.length > 0 ||
      plan.reborn.length > 0 ||
      plan.handoff.length > 0
    )),
    launchCount: plan?.launches.length ?? 0,
    summonHasError: Boolean(summon?.error),
    summonIncompleteNoHistory: Boolean(
      summon && summon.end === draft.length && !/\s$/u.test(draft) && !input.hasChannelHistory && !hasProseBeforeSummon,
    ),
    mentionCount: plan?.mentions.length ?? 0,
    startsOrEmpty: Boolean(input.startsConversation || input.isEmptyAutoConversation),
    trimmedLen: trimmed.length,
    hasTrailingMention: hasIncompleteTrailingMention(draft),
    hasPlainAt: /(?:^|\s)[@＠]\S/u.test(draft),
  });
  if (mode === "explicit_summon" && summon) {
    return {
      mode: "explicit-summon",
      body: draft,
      askToStart: false,
      writtenTags: { ...summon.tags },
      summonSpan: { start: summon.start, end: summon.end, text: summon.text },
    };
  }
  if (mode === "new_conversation") {
    return { mode: "new-conversation", body: draft, askToStart: true, writtenTags: {} };
  }
  return null;
}

export function hasManualLaunchOverride(overrides: ComposerLaunchOverrides): boolean {
  return Boolean(
    overrides.disabled ||
    overrides.harness !== undefined ||
    overrides.model !== undefined ||
    overrides.effort !== undefined ||
    overrides.machine !== undefined ||
    overrides.repo !== undefined ||
    overrides.pwd !== undefined,
  );
}

/** Merge summon-written tags with user overrides from the launch bar for the preview request. */
export function effectivePreviewTags(
  writtenTags: AutoLaunchTags,
  overrides: ComposerLaunchOverrides,
): AutoLaunchTags {
  const tags: AutoLaunchTags = { ...writtenTags };
  if (overrides.harness !== undefined) tags.harness = overrides.harness;
  if (overrides.machine !== undefined) tags.machine = overrides.machine;
  if (overrides.model !== undefined) {
    if (overrides.model) tags.model = overrides.model;
    else delete tags.model;
  }
  if (overrides.effort !== undefined) tags.effort = overrides.effort;
  const wsMode = launchWorkspaceOverrideMode(overrides.repo !== undefined, overrides.pwd !== undefined);
  if (wsMode === "use_repo_clear_pwd") {
    tags.repo = overrides.repo;
    delete tags.pwd;
  } else if (wsMode === "use_pwd_clear_repo") {
    tags.pwd = overrides.pwd;
    delete tags.repo;
  }
  return tags;
}

function routableRegistrations(registrations: readonly AgentRegistrationSummary[]): AgentRegistrationSummary[] {
  return registrations.filter(reg => reg.state === "enabled" && reg.routingReady);
}

function registrationModels(registration: AgentRegistrationSummary): {
  models: ComposerLaunchModelOption[];
  offersRuntimeDefault: boolean;
  defaultLabel?: string;
  observed: RoutingModelOption[];
  native: boolean;
} {
  const allowed = registration.models;
  const native = !allowed.length && registration.nativeModels === true;
  const observed = (registration.modelCatalog ?? []).filter(model =>
    model.model && (allowed.length ? allowed.includes(model.model) : native || model.model === registration.parameterModel));
  const defaultRow = observed.find(model => model.isDefault || (registration.parameterModel && model.model === registration.parameterModel));
  const defaultLabel = defaultRow ? routingModelWrittenName(defaultRow, observed) : registration.parameterModel;
  const names = allowed.length || native
    ? observed.map(model => ({
      value: native ? routingModelWrittenName(model, observed) : model.model,
      label: native ? routingModelWrittenName(model, observed) : model.model,
      ...(model.isDefault ? { isDefault: true } : {}),
    }))
    : [];
  const models: ComposerLaunchModelOption[] = names.length
    ? names
    : allowed.map(model => ({ value: model, label: model }));
  return { models, offersRuntimeDefault: !allowed.length, defaultLabel, observed, native };
}

/**
 * Derive available harnesses, machines, models, efforts, and workspaces from the
 * Space's authoritative registration and target catalogs.
 */
export function composerLaunchOptions(
  registrations: readonly AgentRegistrationSummary[],
  targets: SpaceLaunchTargetsResponse | undefined,
  effective: { harness?: string; machine?: string; model?: string },
): ComposerLaunchOptions {
  const enabled = routableRegistrations(registrations);
  const harnessMap = new Map<string, ComposerLaunchHarnessOption>();
  for (const reg of enabled) {
    const id = reg.key.harness;
    const online = reg.live?.machine.online === true;
    const existing = harnessMap.get(id);
    if (existing) {
      if (online) existing.online = true;
      continue;
    }
    const preset = agentPresetForLauncher(id);
    harnessMap.set(id, { harness: id, displayName: preset?.displayName ?? id, online });
  }
  const harnesses = [...harnessMap.values()].sort((a, b) => Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName));

  const forHarness = effective.harness ? enabled.filter(reg => reg.key.harness === effective.harness) : enabled;
  const machineMap = new Map<string, ComposerLaunchMachineOption>();
  for (const reg of forHarness) {
    const spoken = machineMentionValue(reg.key.machineId, reg.machineName);
    const label = spoken === reg.key.machineId ? machineLaunchTagValue(reg.key.machineId) : reg.machineName;
    const online = reg.live?.machine.online === true;
    const existing = machineMap.get(reg.key.machineId);
    if (existing) {
      if (online) existing.online = true;
      continue;
    }
    machineMap.set(reg.key.machineId, { value: spoken, label, machineId: reg.key.machineId, online });
  }
  const machines = [...machineMap.values()].sort((a, b) => Number(b.online) - Number(a.online) || a.label.localeCompare(b.label));

  const matching = forHarness.filter(reg =>
    !effective.machine || machineTagSelects(effective.machine, reg.key.machineId, reg.machineName));
  const modelMap = new Map<string, ComposerLaunchModelOption>();
  let offersRuntimeDefaultModel = false;
  let runtimeDefaultModelLabel: string | undefined;
  const effortMap = new Map<string, ComposerLaunchEffortOption>();
  for (const reg of matching) {
    const info = registrationModels(reg);
    if (info.offersRuntimeDefault) offersRuntimeDefaultModel = true;
    if (!runtimeDefaultModelLabel && info.defaultLabel) runtimeDefaultModelLabel = info.defaultLabel;
    for (const model of info.models) {
      if (!modelMap.has(model.value)) modelMap.set(model.value, model);
    }
    const named = (model: RoutingModelOption) => !effective.model || (info.native
      ? routingModelOptionNamed(model, effective.model) : effective.model === model.model);
    for (const model of info.observed) {
      if (!named(model)) continue;
      if (info.native && !effective.model && reg.parameterModel && model.model !== reg.parameterModel && !model.isDefault) continue;
      for (const effort of model.efforts) {
        if (!effortMap.has(effort.value)) {
          effortMap.set(effort.value, { value: effort.value, ...(effort.description ? { description: effort.description } : {}) });
        }
      }
    }
  }

  const workspaces: ComposerLaunchWorkspaceOption[] = [];
  const seenWorkspaces = new Set<string>();
  for (const repo of targets?.repos ?? []) {
    const key = `repo:${repo.value}`;
    if (seenWorkspaces.has(key)) continue;
    seenWorkspaces.add(key);
    workspaces.push({ kind: "repo", value: repo.value, label: repo.value });
  }
  for (const workspace of targets?.workspaces ?? []) {
    const machineName = registrationMachineName(registrations, workspace.machineId, workspace.ownerUserId) ?? "";
    if (effective.machine && !machineTagSelects(effective.machine, workspace.machineId, machineName)) continue;
    const machine = machineMentionValue(workspace.machineId, machineName);
    const key = `pwd:${workspace.canonicalCwd}:${machine}`;
    if (seenWorkspaces.has(key)) continue;
    seenWorkspaces.add(key);
    workspaces.push({ kind: "pwd", value: workspace.canonicalCwd, label: workspace.canonicalCwd, machine });
  }

  return {
    harnesses,
    machines,
    models: [...modelMap.values()],
    offersRuntimeDefaultModel,
    runtimeDefaultModelLabel,
    efforts: [...effortMap.values()],
    workspaces,
  };
}

/**
 * Apply an author edit from the launch bar while dropping any downstream pins
 * that are no longer compatible with the new choice.
 */
export function reconcileComposerOverrides(
  current: ComposerLaunchOverrides,
  patch: Partial<ComposerLaunchOverrides>,
  registrations: readonly AgentRegistrationSummary[],
): ComposerLaunchOverrides {
  const next: ComposerLaunchOverrides = { ...current, ...patch };
  if (patch.disabled === true) {
    return { disabled: true };
  }
  if (patch.disabled === false || patch.harness !== undefined || patch.machine !== undefined ||
      patch.model !== undefined || patch.effort !== undefined || patch.repo !== undefined || patch.pwd !== undefined) {
    delete next.disabled;
  }
  if ("repo" in patch && patch.repo !== undefined) delete next.pwd;
  if ("pwd" in patch && patch.pwd !== undefined) delete next.repo;

  const enabled = routableRegistrations(registrations);
  if (next.harness && next.machine) {
    const compatible = enabled.some(reg =>
      reg.key.harness === next.harness && machineTagSelects(next.machine!, reg.key.machineId, reg.machineName));
    if (!compatible) {
      if ("harness" in patch) delete next.machine;
      else if ("machine" in patch) delete next.harness;
    }
  }
  if ("harness" in patch || "machine" in patch) {
    const options = composerLaunchOptions(registrations, undefined, { harness: next.harness, machine: next.machine });
    if (next.model && !options.models.some(model => model.value === next.model)) delete next.model;
    if (next.model === "" && !options.offersRuntimeDefaultModel) delete next.model;
  }
  if ("harness" in patch || "machine" in patch || "model" in patch) {
    const effortOptions = composerLaunchOptions(registrations, undefined, {
      harness: next.harness, machine: next.machine, model: next.model || undefined,
    });
    if (next.effort && !effortOptions.efforts.some(effort => effort.value === next.effort)) delete next.effort;
  }
  return next;
}

/** Whether the selected registration supports naming its default model via `model:` so Send skips Jev. */
function canPinDefaultModelOnSend(
  selection: SpaceLaunchPreviewSelection,
  registrations: readonly AgentRegistrationSummary[],
): boolean {
  if (!selection.defaultModel) return false;
  return routableRegistrations(registrations).some(reg =>
    reg.key.harness === selection.harness &&
    reg.key.machineId === selection.machineId &&
    reg.nativeModels === true &&
    (reg.modelCatalog ?? []).some(model => routingModelOptionNamed(model, selection.defaultModel!)));
}

function joinSummonAndBody(mention: string, body: string): string {
  if (/^\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/u.test(body) || body.includes("\n")) {
    return `${mention}\n${body}`;
  }
  return `${mention} ${body}`;
}

function resolveSummonSpanInBody(
  body: string,
  fallbackSpan?: { start: number; end: number; text: string },
): { start: number; end: number; text: string } | null {
  if (fallbackSpan && body.slice(fallbackSpan.start, fallbackSpan.end) === fallbackSpan.text) {
    return fallbackSpan;
  }
  const plan = parseMessageInteraction(body);
  if (plan.refused || plan.launches.length !== 1) return null;
  const summon = plan.launches[0]!;
  if (summon.error) return null;
  return { start: summon.start, end: summon.end, text: summon.text };
}

function hasExplicitSummonProse(text: string): boolean {
  const span = resolveSummonSpanInBody(text);
  if (!span) return false;
  const remainder = `${text.slice(0, span.start)}${text.slice(span.end)}`.trim();
  return remainder.length > 0;
}

/**
 * Whether an in-flight preview for an explicit mid-channel summon (`@claude …`,
 * `@auto …`) can be handed over to the outgoing message instead of aborted:
 * - Always when the in-flight request already evaluated the exact sent body.
 * - When tags are unchanged and either the harness is already fixed (e.g.
 *   `@claude …`) or the in-flight `@auto` request already carried prose.
 */
export function canHandOverExplicitPreview(input: {
  activeBody: string;
  activeTagsKey: string;
  body: string;
  tagsKey: string;
  hasFixedHarness: boolean;
}): boolean {
  if (input.activeBody === input.body) return true;
  if (input.activeTagsKey !== input.tagsKey) return false;
  return input.hasFixedHarness || hasExplicitSummonProse(input.activeBody);
}

/**
 * Materialize the composer's live Jev decision and any user edits into the
 * outgoing message body so the sent message text stays the single source of
 * truth and Hub launches immediately without a post-send Jev round-trip.
 */
export function applyComposerLaunchToSend(input: {
  body: string;
  intent: ComposerLaunchIntent | null;
  preview: SpaceLaunchPreviewResponse | null;
  overrides: ComposerLaunchOverrides;
  registrations: readonly AgentRegistrationSummary[];
}): { body: string; launch: boolean; rewritten: boolean } {
  const { body, intent, preview, overrides, registrations } = input;
  if (!intent) return { body, launch: true, rewritten: false };

  const manual = hasManualLaunchOverride(overrides);
  const selection = preview?.decision === "summon" ? preview.selection : undefined;

  if (intent.mode === "new-conversation") {
    if (overrides.disabled) return { body, launch: false, rewritten: false };
    if (!manual && preview?.decision === "conversation") return { body, launch: false, rewritten: false };
    if (!selection && !manual) return { body, launch: true, rewritten: false };

    const tags: AutoLaunchTags = {};
    const harness = overrides.harness ?? selection?.harness;
    if (harness) tags.harness = harness;
    const machine = overrides.machine ?? (selection ? (selection.machineName || selection.machineId) : undefined);
    if (machine) tags.machine = machine;
    if (overrides.model !== undefined) {
      if (overrides.model) tags.model = overrides.model;
    } else if (selection?.model) {
      tags.model = selection.model;
    } else if (selection && canPinDefaultModelOnSend(selection, registrations)) {
      tags.model = selection.defaultModel;
    }
    const effort = overrides.effort ?? selection?.effort;
    if (effort) tags.effort = effort;
    const repo = overrides.repo ?? (!overrides.pwd ? selection?.repo : undefined);
    const pwd = overrides.pwd ?? (!overrides.repo ? selection?.pwd : undefined);
    if (repo) tags.repo = repo;
    else if (pwd) tags.pwd = pwd;
    if (selection?.parameters && Object.keys(selection.parameters).length) {
      tags.parameters = JSON.stringify(selection.parameters);
    }

    if (Object.keys(tags).length === 0) return { body, launch: true, rewritten: false };
    const mention = formatAutoLaunchMention(tags, true);
    return { body: joinSummonAndBody(mention, body), launch: true, rewritten: true };
  }

  // Explicit summon in the draft (`@auto ...`, `@claude ...`, `@machine:...`).
  const summonSpan = resolveSummonSpanInBody(body, intent.summonSpan);
  if (!summonSpan || (!selection && !manual)) {
    return { body, launch: true, rewritten: false };
  }
  const tags: AutoLaunchTags = { ...intent.writtenTags };
  const harness = overrides.harness ?? tags.harness ?? selection?.harness;
  if (harness) tags.harness = harness;
  const machine = overrides.machine ?? tags.machine ?? (selection ? (selection.machineName || selection.machineId) : undefined);
  if (machine) tags.machine = machine;
  if (overrides.model !== undefined) {
    if (overrides.model) tags.model = overrides.model;
    else delete tags.model;
  } else if (!tags.model) {
    if (selection?.model) tags.model = selection.model;
    else if (selection && canPinDefaultModelOnSend(selection, registrations)) tags.model = selection.defaultModel;
  }
  const effort = overrides.effort ?? tags.effort ?? selection?.effort;
  if (effort) tags.effort = effort;
  if (overrides.repo !== undefined) {
    tags.repo = overrides.repo;
    delete tags.pwd;
  } else if (overrides.pwd !== undefined) {
    tags.pwd = overrides.pwd;
    delete tags.repo;
  } else if (!tags.repo && !tags.pwd) {
    if (selection?.repo) tags.repo = selection.repo;
    else if (selection?.pwd) tags.pwd = selection.pwd;
  }
  if (!tags.parameters && selection?.parameters && Object.keys(selection.parameters).length) {
    tags.parameters = JSON.stringify(selection.parameters);
  }

  const replacement = formatAutoLaunchMention(tags, true);
  if (replacement === summonSpan.text) return { body, launch: true, rewritten: false };
  const nextBody = body.slice(0, summonSpan.start) + replacement + body.slice(summonSpan.end);
  return { body: nextBody, launch: true, rewritten: true };
}
