import {
  agentPresetById,
  agentPresetForLauncher,
  failureReasonCopy,
  lifecycleRefusalWords,
  type AgentRegistrationSummary,
  type ProblemLocale,
} from "@xmatrix/protocol";

export interface HandoffActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly code?: string;
  readonly agentName?: string;
  readonly successorInstanceId?: string;
  readonly successorHarness?: string;
  readonly successorMachine?: string;
}

export interface HandoffSuccessorOption {
  readonly agent: string;
  readonly label: string;
  readonly detail?: string;
  readonly harness?: string;
}

export interface HandoffSourceIdentity {
  readonly harness?: string | null;
  readonly machineId?: string | null;
  readonly ownerUserId?: string | null;
}

function canonicalHarness(value: string | null | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  return agentPresetById(trimmed.toLowerCase())?.id
    ?? agentPresetForLauncher(trimmed)?.id
    ?? trimmed.toLowerCase();
}

/** Strips leading `@`/`＠` and any trailing `:ordinal` from an Agent label. */
export function stripInstanceOrdinalSuffix(name: string): string {
  return name.trim().replace(/^[@＠]+/u, "").replace(/:[1-9]\d*$/u, "").trim();
}

/**
 * Builds the declarative Handoff successor list: `Auto` first, followed by
 * enabled Space harnesses that still have at least one eligible registration
 * outside the source's own `(owner, machine, harness)` binding.
 */
export function buildHandoffSuccessorOptions(
  registrations: readonly AgentRegistrationSummary[] | undefined,
  source?: HandoffSourceIdentity,
): HandoffSuccessorOption[] {
  const sourceHarness = canonicalHarness(source?.harness);
  const sourceMachineId = source?.machineId?.trim() || "";
  const sourceOwnerUserId = source?.ownerUserId?.trim() || "";

  const byHarness = new Map<string, { label: string; machines: Set<string>; harness: string }>();

  for (const reg of registrations ?? []) {
    if (reg.state && reg.state !== "enabled") continue;
    const harness = canonicalHarness(reg.key.harness);
    if (!harness) continue;
    const isSameSourceBinding = Boolean(
      sourceHarness
      && sourceMachineId
      && harness === sourceHarness
      && reg.key.machineId === sourceMachineId
      && (!sourceOwnerUserId || reg.key.ownerUserId === sourceOwnerUserId),
    );
    if (isSameSourceBinding) continue;

    const existing = byHarness.get(harness);
    const machineLabel = reg.machineName?.trim() || reg.key.machineId;
    if (existing) {
      if (machineLabel) existing.machines.add(machineLabel);
      continue;
    }
    const preset = agentPresetById(harness) ?? agentPresetForLauncher(harness);
    const label = preset?.displayName || reg.displayName?.trim() || harness;
    const machines = new Set<string>();
    if (machineLabel) machines.add(machineLabel);
    byHarness.set(harness, { label, machines, harness });
  }

  const specific: HandoffSuccessorOption[] = [...byHarness.values()]
    .sort((left, right) => left.harness.localeCompare(right.harness))
    .map(({ harness, label, machines }) => ({
      agent: harness,
      label: `@${harness}`,
      detail: machines.size === 1
        ? [...machines][0]
        : machines.size > 1
          ? `${machines.size} machines`
          : label !== harness
            ? label
            : undefined,
      harness,
    }));

  return [
    { agent: "auto", label: "Auto", detail: "Best available" },
    ...specific,
  ];
}

const KNOWN_HANDOFF_REFUSAL_CODES = new Set([
  "handoff_kept_quota_exhausted",
  "handoff_kept_placement_quota_exhausted",
  "handoff_kept_placement",
  "handoff_kept_unavailable",
  "handoff_source_stop_pending",
  "handoff_source_stop_unavailable",
  "handoff_location_conflict",
  "handoff_source_not_transferable",
  "handoff_same_agent",
  "lifecycle_source_not_found",
]);

/** Translates a declarative Handoff reconcile failure into concise user-facing copy. */
export function formatHandoffError(input: {
  readonly code?: string;
  readonly detail?: string;
  readonly sourceLabel: string;
  readonly successorAgent: string;
  readonly locale?: ProblemLocale;
}): string {
  const locale: ProblemLocale = input.locale ?? "en";
  const code = input.code?.trim() || "";
  const detail = input.detail?.trim() || "";
  const source = input.sourceLabel.startsWith("@") ? input.sourceLabel : `@${input.sourceLabel}`;
  const successor = input.successorAgent.toLowerCase() === "auto"
    ? "Auto"
    : `@${input.successorAgent.replace(/^[@＠]+/u, "")}`;

  const lookupCode = KNOWN_HANDOFF_REFUSAL_CODES.has(code)
    ? code
    : KNOWN_HANDOFF_REFUSAL_CODES.has(detail)
      ? detail
      : "";
  if (lookupCode) {
    if (lookupCode === "handoff_same_agent") {
      return locale === "zh"
        ? `不能将 ${source} 交接给同一个 Agent 实例，请选择其他接手 Agent。`
        : `Choose another Agent to hand off ${source} to.`;
    }
    const words = lifecycleRefusalWords("handoff", lookupCode, locale, {
      source,
      successor,
    });
    return words.title;
  }

  const candidate = code || detail;
  if (candidate) {
    return failureReasonCopy(candidate, locale, {
      en: `Couldn't hand off ${source}. Choose another Agent or try again.`,
      zh: `无法将 ${source} 交接给 ${successor}，请换一个 Agent 或重试。`,
    }).primary;
  }
  return locale === "zh"
    ? `无法将 ${source} 交接给 ${successor}，请重试。`
    : `Couldn't hand off ${source}. Try again.`;
}
