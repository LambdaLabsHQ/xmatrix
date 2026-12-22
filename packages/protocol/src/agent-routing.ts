import {
  defaultModelBackfillSource,
  defaultModelCatalogIndex,
  routingClampObservedMs,
  routingQuotaVerdictState,
  routingResolveHeadroomBp,
  routingWindowExpiry,
} from "@xmatrix/core-mbt";
import { parseHarnessParameterValues } from "./harness-parameters.js";
import { machineNetworkObservation } from "./machine-network.js";
import { configurationFields } from "./configuration-fields.js";
import { parseLaunchParameterEvidence, type LaunchParameterEvidence } from "./launch-parameter-evidence.js";
import { AGENT_PRESETS } from "./agent-presets.js";
import { canonicalRegistrationHarness } from "./agent-registration.js";
import { cleanAgentModelCatalog } from "./agent-instance-catalogs.js";
import {
  isExhaustedUnitlessCreditAccount,
  isQuotaBalanceExhausted,
  parseLlmQuotaAccount,
  quotaAccountBalance,
} from "./llm-quota-helpers.js";
import { hasControlCharacter, replaceControlCharacters } from "./field-validation.js";
import { asOpaqueErrorCode, rawErrorCodeForTransport, type OpaqueErrorCode } from "./opaque-error-code.js";

/** Owner declarations describe an environment; they never grant access. */
export interface AgentRoutingDeclaration {
  schemaVersion: 1;
  enabled: boolean;
  models: string[];
  /** Owner-declared canonical model -> harness/provider model identifier. */
  modelAliases?: Record<string, string>;
  description: string;
  /** Owner-selected, registered local directory for tasks without a repository. */
  defaultWorkspace?: string;
  /** Shared provider-account pool. Unknown stays unknown; it never grants Space access. */
  quotaPoolId?: string;
  availability: "interactive" | "unattended" | "unknown";
  availableUntil?: string;
  capabilities: Array<{ key: string; description: string; expiresAt: string }>;
}

export interface RoutingObservation<T> {
  value: T;
  observedAt: string;
  expiresAt: string;
  source: "daemon" | "provider" | "launch-authority";
}

export interface RoutingModelOption {
  model: string;
  description: string;
  efforts: Array<{ value: string; description: string }>;
  /** Effort the runtime assumes when `efforts` lists none explicitly. */
  defaultEffort?: string;
  /** Other names the runtime's catalog gives this model: its selectors (Claude's
   * `opus`) and display names. */
  names?: string[];
  /** The runtime marks this entry as the model a new session starts on. */
  isDefault?: true;
  /** The `scope`s of the provider's scoped quota windows that constrain this
   * model (`routingQuotaObservation`). */
  quotaScopes?: string[];
}

/**
 * Whether a written `model:` value names this catalog entry: the runtime's
 * model, its selector or its display name, ignoring case. The runtime's own
 * catalog is the only vocabulary; nothing here maps one model name to another.
 */
export function routingModelOptionNamed(option: RoutingModelOption, written: string): boolean {
  const wanted = written.trim().toLowerCase();
  return Boolean(wanted) && [option.model, ...option.names ?? []].some(name => name.toLowerCase() === wanted);
}

/**
 * Effort levels available for `currentModel` in a normalized catalog, falling
 * back to the runtime's default model (then first model) and `defaultEffort`.
 * Shared by live `/effort` switches and resting-Instance wake choices.
 */
export function routingModelEffortOptions(
  catalog: readonly RoutingModelOption[],
  currentModel?: string,
): string[] {
  const current = currentModel?.trim();
  const scoped = (current
    ? catalog.find(option => option.model.toLowerCase() === current.toLowerCase()) ??
      catalog.find(option => routingModelOptionNamed(option, current))
    : undefined) ?? catalog.find(option => option.isDefault) ?? catalog[0];
  const seen = new Set<string>();
  for (const entry of scoped?.efforts ?? []) {
    const value = entry.value.trim();
    if (value) seen.add(value);
  }
  if (seen.size === 0 && scoped?.defaultEffort?.trim()) {
    seen.add(scoped.defaultEffort.trim());
  }
  return [...seen];
}

/**
 * What a completion writes after `model:` for a catalog entry. A runtime's
 * model id can be an opaque selector that needs quoting (DeepSeek Harness
 * selects `["deepseek-official","deepseek-flash"]`); the entry's own catalog
 * name (`DeepSeek-V4.1-Flash`) is then written instead, when it names no
 * other entry: a one-word name first, else one that only needs quotes around
 * it (`"DeepSeek V4 Pro"`). Otherwise the id is written as it is.
 */
export function routingModelWrittenName(option: RoutingModelOption, catalog: readonly RoutingModelOption[]): string {
  if (!/[\s"]/u.test(option.model)) return option.model;
  const own = (option.names ?? []).filter(name => !name.includes('"') &&
    catalog.filter(other => routingModelOptionNamed(other, name)).length === 1);
  return own.find(name => !/\s/u.test(name)) ?? own[0] ?? option.model;
}

/**
 * Single owning resolver for a registration's runtime-default catalog row,
 * backed by the Z3-proved `default_model_catalog_index` boundary in
 * `@xmatrix/core-mbt`: authoritative `isDefault` ALWAYS beats `parameterModel`
 * regardless of catalog order, and `parameterModel` never leaks when
 * `allowParameterFallback` is false.
 */
export function routingDefaultCatalogRow(
  catalog: readonly RoutingModelOption[] | undefined,
  parameterModel: string | undefined,
  options?: { readonly allowParameterFallback?: boolean },
): RoutingModelOption | undefined {
  const rows = catalog ?? [];
  if (!rows.length) return undefined;
  const explicitDefaultIndex = rows.findIndex(observed => observed.isDefault === true);
  const paramModelIndex = parameterModel
    ? rows.findIndex(observed => routingModelOptionNamed(observed, parameterModel))
    : -1;
  const index = defaultModelCatalogIndex({
    explicitDefaultIndex,
    paramModelIndex,
    catalogLength: rows.length,
    allowParamFallback: options?.allowParameterFallback ?? true,
  });
  return index >= 0 ? rows[index] : undefined;
}

/**
 * Single owning resolver for launch birthplace/preview model backfill, backed
 * by the Z3-proved `default_model_backfill_source` boundary in
 * `@xmatrix/core-mbt`: on a multi-model harness without authoritative
 * `isDefault`, a runtime-default launch NEVER fabricates `model:` from another
 * instance's switched `parameterModel`.
 */
export function routingLaunchBackfillModel(input: {
  readonly hasExplicitTag: boolean;
  readonly useRuntimeDefault: boolean;
  readonly writtenModel?: string;
  readonly supportsNativeModel: boolean;
  readonly catalog?: readonly RoutingModelOption[];
  readonly parameterModel?: string;
}): string | undefined {
  const rows = input.catalog ?? [];
  const authoritativeDefault = routingDefaultCatalogRow(rows, undefined, { allowParameterFallback: false });
  const source = defaultModelBackfillSource({
    hasExplicitTag: input.hasExplicitTag,
    useRuntimeDefault: input.useRuntimeDefault,
    hasWrittenModel: Boolean(input.writtenModel),
    supportsNativeModel: input.supportsNativeModel,
    hasAuthoritativeDefault: authoritativeDefault !== undefined,
    catalogLength: rows.length,
    hasParamModel: Boolean(input.parameterModel),
  });
  if (source === "written") return input.writtenModel;
  if (source === "authoritative_default" && authoritativeDefault) {
    return routingModelWrittenName(authoritativeDefault, rows);
  }
  if (source === "single_model_param") {
    const singleRow = routingDefaultCatalogRow(rows, input.parameterModel, { allowParameterFallback: true });
    return singleRow ? routingModelWrittenName(singleRow, rows) : input.parameterModel;
  }
  return undefined;
}

/**
 * Derive visible routing and switch options from the shared Instance catalog
 * cleaner (`cleanAgentModelCatalog`), preserving every reported model and alias
 * within the presence payload's byte budget.
 */
export function routingModelOptions(value: unknown): RoutingModelOption[] {
  const cleaned = cleanAgentModelCatalog(value) ?? [];
  const plainText = (text: string | undefined) => (text && !hasControlCharacter(text) ? text : "");
  const models: RoutingModelOption[] = [];
  for (const entry of cleaned) {
    if (entry.hidden === true) continue;
    const names = [...new Set([entry.id, entry.displayName, ...entry.aliases ?? []]
      .filter((name): name is string => Boolean(name && name !== entry.model)))];
    const efforts: RoutingModelOption["efforts"] = [];
    for (const effort of entry.supportedReasoningEfforts ?? []) {
      if (!efforts.some(item => item.value === effort.reasoningEffort)) {
        efforts.push({ value: effort.reasoningEffort, description: plainText(effort.description) });
      }
    }
    models.push({
      model: entry.model,
      description: plainText(entry.description),
      efforts,
      ...(entry.defaultReasoningEffort ? { defaultEffort: entry.defaultReasoningEffort } : {}),
      ...(names.length ? { names } : {}),
      ...(entry.isDefault === true ? { isDefault: true as const } : {}),
      ...(entry.quotaScopes?.length ? { quotaScopes: [...entry.quotaScopes] } : {}),
    });
  }
  return models;
}

/** A received catalog is an observation, not permission or a fabricated default. */
export function routingModelCatalogObservation(value: unknown, observedAt: unknown, now: number): RoutingObservation<RoutingModelOption[]> | undefined {
  const at = typeof observedAt === "string" ? Date.parse(observedAt) : NaN;
  if (!Number.isFinite(at) || at > now || now - at >= 86_400_000) return undefined;
  const models = routingModelOptions(value);
  return models.length ? { value: models, observedAt: new Date(at).toISOString(),
    expiresAt: new Date(at + 86_400_000).toISOString(), source: "launch-authority" } : undefined;
}

/** Machine measurements are decision facts, never concurrency limits. */
export interface MachineResourceObservation {
  observedAt: string;
  network?: import("./machine-network.js").MachineNetworkObservation;
  cpuLogicalCount?: number;
  cpuUsagePercent?: number;
  memoryTotalBytes?: number;
  memoryAvailableBytes?: number;
  swapTotalBytes?: number;
  swapFreeBytes?: number;
  /** 1, 5 and 15 minute run-queue averages; absent where the OS has none (Windows). */
  loadAverage?: [number, number, number];
  /** The filesystem holding the daemon user's home directory. */
  diskTotalBytes?: number;
  diskAvailableBytes?: number;
  /** Host abilities the daemon verified on this machine, e.g. `github` when the
   *  daemon user's GitHub CLI is logged in. Evidence, never a credential. */
  hostCapabilities?: string[];
  /** The host runs on a built-in battery: its owner may close it or take it
   *  away at any time. Absent is a machine that stays where it is. */
  formFactor?: "laptop";
}

/** Capabilities a daemon can prove from its host. A dispatch's required
 * capability outside this list stays guidance for the assignee: no machine
 * reports it, so requiring it would only refuse every launch. */
export const HOST_OBSERVED_CAPABILITIES = ["github"] as const;

/** The required capabilities a launch must find in its daemon's host evidence. */
export function hostObservedRequirements(required: readonly string[]): string[] {
  return [...new Set(required.filter(capability =>
    (HOST_OBSERVED_CAPABILITIES as readonly string[]).includes(capability)))].sort();
}

export function machineResourceObservation(value: unknown, now: number): MachineResourceObservation | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const observed = typeof row.observedAt === "string" ? Date.parse(row.observedAt) : NaN;
  // Age is not staleness: the daemon reports a change when one happens, and
  // Authority keeps only the observation of its live connection.
  if (!Number.isFinite(observed) || observed > now) return undefined;
  const result: MachineResourceObservation = { observedAt: new Date(observed).toISOString() };
  const network = machineNetworkObservation(row.network, now);
  if (network) result.network = network;
  for (const key of ["cpuLogicalCount", "memoryTotalBytes", "memoryAvailableBytes",
    "swapTotalBytes", "swapFreeBytes", "diskTotalBytes", "diskAvailableBytes"] as const) {
    const minimum = key === "memoryAvailableBytes" || key === "swapFreeBytes" || key === "diskAvailableBytes" ? 0 : 1;
    if (typeof row[key] === "number" && Number.isSafeInteger(row[key]) && row[key] >= minimum) result[key] = row[key];
  }
  if (typeof row.cpuUsagePercent === "number" && Number.isFinite(row.cpuUsagePercent) && row.cpuUsagePercent >= 0 && row.cpuUsagePercent <= 100) result.cpuUsagePercent = row.cpuUsagePercent;
  const load = row.loadAverage;
  if (Array.isArray(load) && load.length === 3 && load.every(value =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000)) {
    result.loadAverage = [load[0], load[1], load[2]];
  }
  // A free amount larger than its total is not a usable measurement.
  for (const [free, total] of [["memoryAvailableBytes", "memoryTotalBytes"],
    ["swapFreeBytes", "swapTotalBytes"], ["diskAvailableBytes", "diskTotalBytes"]] as const) {
    if (result[free] !== undefined && result[total] !== undefined && result[free] > result[total]) delete result[free];
  }
  if (Array.isArray(row.hostCapabilities) && row.hostCapabilities.length <= 16 &&
      row.hostCapabilities.every(value => typeof value === "string" && /^[a-z][a-z0-9-]{0,31}$/u.test(value))) {
    result.hostCapabilities = [...new Set(row.hostCapabilities as string[])].sort();
  }
  if (row.formFactor === "laptop") result.formFactor = "laptop";
  return Object.keys(result).length > 1 ? result : undefined;
}

export interface AgentRoutingRequirements {
  parameters?: Record<string, string>;
  model: string;
  machineId?: string;
  effort?: string;
  /** Optional capability constraint; never a selected machine or Agent. */
  harness?: string;
  unattended: boolean;
  requiredCapabilities: string[];
  /** Explicit duration requirement; never a model's promised completion time. */
  availableThrough?: string;
}

export const ROUTING_EXCLUSIONS = [
  "disabled", "wrong_space", "model_unsupported", "harness_mismatch", "machine_mismatch",
  "effort_unsupported", "machine_unreachable", "unattended_unavailable",
  "availability_window", "capability_unavailable", "execution_unsupported",
] as const;
export type AgentRoutingExclusion = typeof ROUTING_EXCLUSIONS[number];

/** What a reader can see about one environment in a routing decision. */
export interface RoutingChoiceRow {
  quotaObservation?: { status: "fresh" | "stale" | "unknown"; observedAt?: string; expiresAt?: string; source?: RoutingObservation<number>["source"] };
  harness: string;
  machineId: string;
  label?: string;
  machineLabel?: string;
  ownerLabel?: string;
  remainingQuota?: number;
  quotaAssumed?: boolean;
  activeRuns: number;
  machineActiveRuns?: number;
  machineResources?: MachineResourceObservation;
  lastSpawnFailureAt?: string;
  selected: boolean;
  excluded?: AgentRoutingExclusion[];
}

const EXCLUSION_LABEL: Record<AgentRoutingExclusion, string> = {
  machine_unreachable: "machine daemon unreachable",
  disabled: "turned off",
  wrong_space: "different space",
  model_unsupported: "model not declared",
  harness_mismatch: "different harness",
  machine_mismatch: "different machine",
  effort_unsupported: "effort not supported",
  unattended_unavailable: "needs someone present",
  availability_window: "outside its available hours",
  capability_unavailable: "missing a required capability",
  execution_unsupported: "harness cannot be started",
};

/** Compact routing labels where the routing trace prefers a shorter name than `preset.displayName`. */
const SHORT_ROUTING_LABEL: Partial<Record<string, string>> = {
  grok: "Grok",
  kimi: "Kimi",
  copilot: "Copilot",
  gemini: "Gemini",
  kiro: "Kiro",
  hermes: "Hermes",
  qoder: "Qoder",
  codebuddy: "CodeBuddy",
  droid: "Droid",
  trae: "TraeCode",
  antigravity: "Antigravity",
  autohand: "Autohand",
  deepseek: "DeepSeek",
};

const HARNESS_LABEL: Record<string, string> = (() => {
  const labels: Record<string, string> = {};
  for (const preset of AGENT_PRESETS) {
    const label = SHORT_ROUTING_LABEL[preset.id] ?? preset.displayName;
    labels[preset.id] = label;
    if (preset.agentType) labels[preset.agentType] = label;
    for (const launcher of preset.launcherNames) {
      if (!(launcher in labels)) labels[launcher] = label;
    }
  }
  return labels;
})();

export function boundedRoutingLabel(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = replaceControlCharacters(value, " ").replace(/\s+/gu, " ").trim();
  if (!text) return undefined;
  return text.length > 80 ? text.slice(0, 80) : text;
}

export function routingHarnessLabel(harness: string): string {
  return HARNESS_LABEL[harness] ?? harness.replace(/[_-]+/gu, " ");
}

export function routingExclusionText(reasons: readonly string[]): string {
  return reasons.map(reason => EXCLUSION_LABEL[reason as AgentRoutingExclusion] ?? reason).join(", ");
}

export function routingChoiceIdentity(row: Pick<RoutingChoiceRow, "label" | "harness" | "machineLabel" | "machineId" | "ownerLabel">): string {
  const harness = routingHarnessLabel(row.harness);
  const name = row.label ? `${row.label} · ${harness}` : harness;
  const owner = row.ownerLabel && row.ownerLabel !== row.label ? row.ownerLabel : undefined;
  return [name, row.machineLabel || row.machineId, owner].filter(Boolean).join(" · ");
}

export function routingQuotaText(row: Pick<RoutingChoiceRow, "remainingQuota" | "quotaAssumed">): string {
  return row.remainingQuota === undefined || row.quotaAssumed
    ? "Quota unknown" : `${row.remainingQuota}% left`;
}

/** User-specified identity constraints define the visible decision domain. */
export function visibleRoutingChoiceRows(rows: readonly RoutingChoiceRow[]): RoutingChoiceRow[] {
  return rows.filter(row => !row.excluded?.some(reason =>
    reason === "machine_mismatch" || reason === "harness_mismatch"));
}

export const ROUTING_DECISION_SOURCES = ["deterministic", "jev", "jev-abstained", "jev-unavailable"] as const;
export type RoutingDecisionSource = typeof ROUTING_DECISION_SOURCES[number];

/** The Machine headroom routing bound this launch to. `name` is the owner's name, never a hostname. */
export interface RoutingBoundMachine { id: string; name?: string }

export interface PresentedRoutingDecision {
  parameters?: LaunchParameterEvidence;
  source: RoutingDecisionSource;
  rows: RoutingChoiceRow[];
  evaluatedAt?: string;
  candidateCount?: number;
  fallbackReason?: "jev-abstained" | "jev-unavailable";
  /** Why the selection service failed; a failed decision never renders without its cause. */
  failureCode?: OpaqueErrorCode;
  /** Present once routing has bound a Machine. Absent on decisions recorded before that. */
  machine?: RoutingBoundMachine;
}

export const ROUTING_FAILURE_TEXT = {
  timeout: "xMatrix did not answer within the decision budget.",
  jev_aborted: "xMatrix did not answer within the decision budget.",
  jev_invalid_input: "xMatrix rejected the decision input.",
  jev_customer_verification_required: "The routing model account requires customer verification.",
  jev_auth_failed: "Routing model authentication failed.",
  jev_permission_denied: "xMatrix denied permission for this decision.",
  jev_rate_limited: "xMatrix rate-limited the decision.",
  jev_evaluation_failed: "xMatrix reported an evaluation failure.",
  invalid_answer: "xMatrix returned an answer that did not name a listed environment.",
  evaluator_unconfigured: "No routing model is configured on this Hub.",
  internal_error: "The Hub failed while preparing or reading the decision.",
} as const;

export type RoutingFailureCode = keyof typeof ROUTING_FAILURE_TEXT;

export function isKnownRoutingFailureCode(code: OpaqueErrorCode | string | undefined): code is RoutingFailureCode {
  const raw = code === undefined ? undefined : rawErrorCodeForTransport(code);
  return Boolean(raw && Object.hasOwn(ROUTING_FAILURE_TEXT, raw));
}

export function routingFailureText(code: OpaqueErrorCode | string | undefined): string {
  if (!code) return "Cause: not recorded.";
  const raw = rawErrorCodeForTransport(code);
  return `Cause: ${isKnownRoutingFailureCode(raw) ? ROUTING_FAILURE_TEXT[raw] : "The environment selection service returned an unexpected error."}`;
}

export function parseRoutingFailureCode(value: unknown): OpaqueErrorCode | undefined {
  return typeof value === "string" && /^[a-z_]{1,64}$/u.test(value) ? asOpaqueErrorCode(value) : undefined;
}

export function routingDecisionCopy(decision: { source: string; rows?: readonly RoutingChoiceRow[]; failureCode?: OpaqueErrorCode | string }): { verdict: string; rule: string } {
  const rows = visibleRoutingChoiceRows(decision.rows ?? []);
  const selected = rows.find(row => row.selected);
  const rule = decision.source === "jev"
    ? "xMatrix chose what suits the work; the matching environment with the most measured headroom runs it. Process startup is confirmed separately in the timeline. Only environments matching the explicit identity constraints are shown."
    : "This snapshot records candidates and constraint checks. Selection and process startup are recorded separately. Only environments matching the explicit identity constraints are shown.";
  if (selected) {
    const quota = selected.remainingQuota !== undefined && !selected.quotaAssumed
      ? `${selected.remainingQuota}% of its provider quota was left.`
      : "Provider quota was not measured.";
    const who = routingChoiceIdentity(selected);
    return { rule, verdict: decision.source === "jev"
      ? `xMatrix chose ${who}. ${quota}`
      : `Recorded selection: ${who}. ${quota}` };
  }
  const checked = `${rows.length} environment${rows.length === 1 ? " was" : "s were"} checked.`;
  return { rule, verdict: decision.source === "jev-unavailable"
    ? `The environment selection service failed. No Agent was started. ${routingFailureText(decision.failureCode)} ${checked}`
    : decision.source === "jev-abstained"
      ? `xMatrix did not return a usable choice. No Agent was started. ${checked}`
      : `No eligible environment matched this summon. No Agent was started. ${checked}` };
}

const presentedTimestamp = (value: unknown) => typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value)) ? value : undefined;

function presentRoutingChoiceRow(value: unknown, evaluatedAt?: string): RoutingChoiceRow | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const harness = boundedRoutingLabel(row.harness);
  const machineId = typeof row.machineId === "string" ? replaceControlCharacters(row.machineId).trim() : "";
  if (!harness || !machineId || machineId.length > 300) return undefined;
  const activeRuns = Number(row.activeRuns);
  if (!Number.isSafeInteger(activeRuns) || activeRuns < 0) return undefined;
  const remaining = typeof row.remainingQuota === "number" && Number.isFinite(row.remainingQuota) &&
    row.remainingQuota >= 0 && row.remainingQuota <= 100 ? row.remainingQuota : undefined;
  const excluded = Array.isArray(row.excluded)
    ? row.excluded.filter((reason): reason is AgentRoutingExclusion =>
      typeof reason === "string" && (ROUTING_EXCLUSIONS as readonly string[]).includes(reason))
    : undefined;
  const machineActiveRuns = typeof row.machineActiveRuns === "number" && Number.isSafeInteger(row.machineActiveRuns) && row.machineActiveRuns >= 0 ? row.machineActiveRuns : undefined;
  const machineResources = evaluatedAt ? machineResourceObservation(row.machineResources, Date.parse(evaluatedAt)) : undefined;
  const observation = row.quotaObservation && typeof row.quotaObservation === "object" ? row.quotaObservation as Record<string, unknown> : {};
  const status = observation.status === "fresh" || observation.status === "stale" || observation.status === "unknown" ? observation.status : undefined;
  const source = observation.source === "daemon" || observation.source === "provider" || observation.source === "launch-authority" ? observation.source : undefined;
  const quotaObservation: RoutingChoiceRow["quotaObservation"] = status ? { status, ...(source ? { source } : {}),
    ...(presentedTimestamp(observation.observedAt) ? { observedAt: presentedTimestamp(observation.observedAt) } : {}),
    ...(presentedTimestamp(observation.expiresAt) ? { expiresAt: presentedTimestamp(observation.expiresAt) } : {}) } : undefined;
  const label = boundedRoutingLabel(row.label);
  const machineLabel = boundedRoutingLabel(row.machineLabel);
  const ownerLabel = boundedRoutingLabel(row.ownerLabel);
  return {
    harness, machineId,
    ...(label ? { label } : {}), ...(machineLabel ? { machineLabel } : {}), ...(ownerLabel ? { ownerLabel } : {}),
    ...(remaining !== undefined ? { remainingQuota: remaining } : {}),
    ...(row.quotaAssumed === true && remaining === 100 ? { quotaAssumed: true } : {}),
    ...(machineActiveRuns !== undefined ? { machineActiveRuns } : {}),
    ...(machineResources ? { machineResources } : {}),
    ...(evaluatedAt && typeof row.lastSpawnFailureAt === "string" &&
      Number.isFinite(Date.parse(row.lastSpawnFailureAt)) && Date.parse(row.lastSpawnFailureAt) <= Date.parse(evaluatedAt)
      ? { lastSpawnFailureAt: new Date(row.lastSpawnFailureAt).toISOString() } : {}),
    ...(quotaObservation ? { quotaObservation } : {}),
    activeRuns, selected: row.selected === true,
    ...(excluded?.length ? { excluded } : {}),
  };
}

/** A bound Machine is absent or well-formed. A bad one is dropped; it does not hide the rest of the decision. */
function presentedMachine(value: unknown): RoutingBoundMachine | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const id = typeof (value as { id?: unknown }).id === "string"
    ? replaceControlCharacters((value as { id: string }).id).trim() : "";
  if (!id || id.length > 300) return undefined;
  const name = boundedRoutingLabel((value as { name?: unknown }).name);
  return { id, ...(name ? { name } : {}) };
}

export function parsePresentedRoutingDecision(value: unknown): PresentedRoutingDecision | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const source = (value as { source?: unknown }).source;
  if (typeof source !== "string" || !(ROUTING_DECISION_SOURCES as readonly string[]).includes(source)) return undefined;
  const evidence = value as Record<string, unknown>;
  const machine = presentedMachine(evidence.machine);
  const evaluatedAt = presentedTimestamp(evidence.evaluatedAt);
  const candidateCount = typeof evidence.candidateCount === "number" && Number.isSafeInteger(evidence.candidateCount) && evidence.candidateCount >= 0 && evidence.candidateCount <= 100 ? evidence.candidateCount : undefined;
  const fallbackReason = evidence.fallbackReason === "jev-abstained" || evidence.fallbackReason === "jev-unavailable" ? evidence.fallbackReason : undefined;
  const failureCode = parseRoutingFailureCode(evidence.failureCode);
  const raw = evidence.rows;
  const rows = Array.isArray(raw) ? raw.slice(0, 100).flatMap(item => {
    const row = presentRoutingChoiceRow(item, evaluatedAt);
    return row ? [row] : [];
  }) : [];
  return { source: source as RoutingDecisionSource, rows, evaluatedAt, candidateCount, fallbackReason,
    ...(failureCode ? { failureCode } : {}),
    ...(machine ? { machine } : {}),
    ...(parseLaunchParameterEvidence(evidence.parameters) ? { parameters: parseLaunchParameterEvidence(evidence.parameters) } : {}) };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid routing object");
  return value as Record<string, unknown>;
}

function boundedText(value: unknown, maximum: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > maximum) {
    throw new Error("Invalid routing text");
  }
  return value.trim();
}

function timestamp(value: unknown): string {
  const result = boundedText(value, 40);
  if (!/^\d{4}-\d{2}-\d{2}T.*Z$/u.test(result) || !Number.isFinite(Date.parse(result))) {
    throw new Error("Routing timestamps must be UTC");
  }
  return result;
}

function keys(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Unknown routing field");
}

export function parseAgentRoutingDeclaration(value: unknown): AgentRoutingDeclaration {
  const row = configurationFields(value, ["schemaVersion", "enabled", "models", "description", "availability", "availableUntil",
    "capabilities", "defaultWorkspace", "modelAliases", "quotaPoolId"], "Agent routing declaration");
  if (row.schemaVersion !== 1 || typeof row.enabled !== "boolean" ||
      !["interactive", "unattended", "unknown"].includes(String(row.availability)) ||
      !Array.isArray(row.models) || row.models.length > 32 ||
      !Array.isArray(row.capabilities) || row.capabilities.length > 32) throw new Error("Invalid routing declaration");
  const models = row.models.map(item => boundedText(item, 160));
  const modelAliases = row.modelAliases === undefined ? undefined : Object.fromEntries(
    Object.entries(object(row.modelAliases)).map(([key, value]) => {
      if (!models.includes(key)) throw new Error("Model alias must refer to a declared model");
      return [key, boundedText(value, 160)];
    }));
  const capabilities = row.capabilities.map(item => {
    const capability = object(item);
    keys(capability, ["key", "description", "expiresAt"]);
    const key = boundedText(capability.key, 80);
    if (!/^[a-z0-9][a-z0-9._:-]*$/u.test(key)) throw new Error("Invalid routing capability key");
    return { key, description: boundedText(capability.description, 300), expiresAt: timestamp(capability.expiresAt) };
  });
  if (new Set(models).size !== models.length || new Set(capabilities.map(item => item.key)).size !== capabilities.length) {
    throw new Error("Duplicate routing entry");
  }
  return { schemaVersion: 1, enabled: row.enabled, models,
    ...(modelAliases ? { modelAliases } : {}),
    description: typeof row.description === "string" && row.description.length <= 1_000
      ? row.description.trim() : (() => { throw new Error("Invalid routing description"); })(),
    availability: row.availability as AgentRoutingDeclaration["availability"],
    ...(row.availableUntil === undefined ? {} : { availableUntil: timestamp(row.availableUntil) }),
    ...(row.defaultWorkspace === undefined ? {} : { defaultWorkspace: boundedText(row.defaultWorkspace, 4_000) }),
    ...(row.quotaPoolId === undefined ? {} : { quotaPoolId: boundedText(row.quotaPoolId, 300) }),
    capabilities };
}

export function parseAgentRoutingRequirements(value: unknown): AgentRoutingRequirements {
  const row = object(value);
  keys(row, ["model", "harness", "machineId", "effort", "parameters", "unattended", "requiredCapabilities", "availableThrough"]);
  if (typeof row.unattended !== "boolean" || !Array.isArray(row.requiredCapabilities) ||
      row.requiredCapabilities.length > 32) throw new Error("Invalid routing requirements");
  return { ...(row.parameters === undefined ? {} : { parameters: parseHarnessParameterValues(row.parameters) }), model: !row.model ? "" : boundedText(row.model, 160), unattended: row.unattended,
    ...(row.machineId === undefined ? {} : { machineId: boundedText(row.machineId, 160) }),
    ...(row.effort === undefined ? {} : { effort: boundedText(row.effort, 80) }),
    ...(row.harness === undefined ? {} : { harness: canonicalRegistrationHarness(row.harness) }),
    requiredCapabilities: [...new Set(row.requiredCapabilities.map(item => boundedText(item, 80)))],
    ...(row.availableThrough === undefined ? {} : { availableThrough: timestamp(row.availableThrough) }) };
}

/**
 * A provider quota reading is a persisted snapshot: it stays readable while no
 * Instance is connected, so an idle environment is not automatically unknown.
 * Positive balances expire after a bounded age. An exhausted window with a
 * provider reset remains a negative signal until that reset (bounded to 31 days).
 * Expiring one window must not erase another window's exhaustion.
 *
 * The provider's own verdict on the account outranks its windows: an account
 * it refuses has no headroom whatever the windows say, and one it still serves
 * past a used-up window (credits) keeps the least headroom that is still some,
 * so it stays eligible but ranks after every account with window headroom.
 *
 * Account windows (`quotaUsages`) constrain every model. A scoped window
 * (`scopedQuotaUsages`: Claude's per-model week, Cursor's Auto and API pools)
 * constrains a model only when its scope is one of the `quotaScopes` of that
 * model's catalog row, compared exactly but for case. That is the only rule:
 * without a catalog row the scope is unknown, and no scoped window applies.
 */
export const ROUTING_QUOTA_MAX_AGE_MS = 15 * 60_000;
const ROUTING_EXHAUSTED_MAX_AGE_MS = 31 * 24 * 60 * 60_000;
const ROUTING_SERVED_PAST_LIMIT_REMAINING = 1;

/** Maximum reporter-ahead clock skew accepted on provider quota readings.
 * Host clocks (especially Windows/WSL or laptops between NTP syncs) can run
 * tens of seconds to a few minutes ahead of Hub UTC; bounded skew up to 5 min
 * is clamped to `now`, while larger future timestamps are still rejected. */
export const ROUTING_QUOTA_MAX_CLOCK_SKEW_MS = 5 * 60_000;

/** Accept a finite observation time up to `ROUTING_QUOTA_MAX_CLOCK_SKEW_MS`
 * ahead of `now`, clamping any ahead skew to `now`. */
export function clampRoutingQuotaObservedTime(observed: number, now: number): number | undefined {
  return routingClampObservedMs(observed, now, ROUTING_QUOTA_MAX_CLOCK_SKEW_MS);
}

/** A provider reset as epoch milliseconds, NaN when it is not a time.
 * Zero/negative epoch (e.g. proto3 zero Timestamp `1970-01-01T00:00:00Z` on
 * an untouched Antigravity pool) means no reset is scheduled, not expired. */
export function routingQuotaResetTime(value: unknown): number {
  if (typeof value !== "string" && typeof value !== "number") return NaN;
  const numeric = Number(value);
  if (String(value).trim() && Number.isFinite(numeric)) {
    // LlmQuotaUsage.resetAt uses provider Unix seconds; accept ISO timestamps
    // too, as supplied by other provider adapters.
    return numeric > 0 ? numeric * 1000 : NaN;
  }
  const parsed = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : NaN;
}

/** Whether a scoped window constrains the model of this catalog row. */
export function routingQuotaScopeConstrains(scope: unknown,
  model: Pick<RoutingModelOption, "quotaScopes"> | undefined): boolean {
  const wanted = typeof scope === "string" ? scope.trim().toLowerCase() : "";
  return Boolean(wanted) && (model?.quotaScopes ?? []).some(item => item.trim().toLowerCase() === wanted);
}

/** A payment refusal recorded beside a provider reading. It is not a quota
 * window: it has its own expiry, and a named summon ignores it. */
export type RoutingBillingHolds = {
  /** Whole-account refusal. Every model is used up until this time. */
  accountUntil?: string;
  /** One quota scope (Cursor's `API` pool). Only models whose catalog row
   * lists that scope are used up, until this time. */
  scopes?: ReadonlyArray<{ scope: string; until: string }>;
};

export type RoutingQuotaObservationOptions = {
  /** The catalog row of the model to launch; its `quotaScopes` select the
   * scoped windows that apply. Without it only account windows count. */
  model?: Pick<RoutingModelOption, "quotaScopes">;
  /** A named summon asks the provider reading alone. Billing holds stay. */
  ignoreBillingHolds?: boolean;
  /** Who is asking. A named summon ignores billing holds; automatic does not.
   * Only `routingQuotaVerdict` reads this. */
  summon?: "automatic" | "named";
};

type QuotaWindowReading = { remaining: number; expires: number };

/** Each window of one part of a reading that still counts at `now`, with the
 * headroom it leaves and when it stops counting. */
function quotaWindowReadings(windows: unknown, observed: number, now: number, allowed: boolean | undefined,
  applies: (window: Record<string, unknown>) => boolean): QuotaWindowReading[] {
  if (!Array.isArray(windows) || !Number.isFinite(observed) || observed > now) return [];
  return windows.flatMap((value): QuotaWindowReading[] => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const window = value as Record<string, unknown>;
    // percent is the provider's 0..100 usage; remaining is not an inferred balance.
    if (typeof window.percent !== "number" || !Number.isFinite(window.percent) ||
        window.percent < 0 || window.percent > 100 || !applies(window)) return [];
    const reset = routingQuotaResetTime(window.resetAt ?? window.reset_at);
    const { counts, expiresMs } = routingWindowExpiry({
      observed,
      now,
      isExhausted: window.percent === 100,
      resetMs: reset,
      allowed,
      normalMaxAgeMs: ROUTING_QUOTA_MAX_AGE_MS,
      exhaustedMaxAgeMs: ROUTING_EXHAUSTED_MAX_AGE_MS,
    });
    return counts ? [{ remaining: 100 - window.percent, expires: expiresMs }] : [];
  });
}

/** The account verdict as it bears on a scoped window: a refusal of the
 * account refuses every model; being served says nothing of one model's own limit. */
function scopedVerdict(allowed: boolean | undefined): boolean | undefined {
  return allowed === false ? false : undefined;
}

/** A provider read (`provider_api`) with its read time; local session estimates never qualify. */
function providerQuotaReading(usage: unknown, now: number):
  { row: Record<string, unknown>; observed: number; scopedObserved: number; allowed?: boolean } | undefined {
  if (!usage || typeof usage !== "object" || Array.isArray(usage) || !Number.isFinite(now)) return undefined;
  const row = usage as Record<string, unknown>;
  if (row.quotaSource !== "provider_api") return undefined;
  const rawObserved = typeof row.quotaObservedAt === "string" ? Date.parse(row.quotaObservedAt) : NaN;
  const observed = clampRoutingQuotaObservedTime(rawObserved, now);
  if (observed === undefined) return undefined;
  // A stored reading keeps its scoped windows' own read time: a partial read
  // (a rate-limit verdict) renews only the account windows.
  const scopedObserved = typeof row.scopedQuotaObservedAt === "string"
    ? (clampRoutingQuotaObservedTime(Date.parse(row.scopedQuotaObservedAt), now) ?? NaN)
    : observed;
  return { row, observed, scopedObserved, allowed: parseLlmQuotaAccount(row.quotaAccount)?.allowed };
}

/** Payment holds carried on a registration reading. Absent when it has none. */
function billingHoldsOf(row: Record<string, unknown>): RoutingBillingHolds | undefined {
  const raw = row.billingHolds;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const holds = raw as Record<string, unknown>;
  const accountUntil = typeof holds.accountUntil === "string" && Number.isFinite(Date.parse(holds.accountUntil))
    ? holds.accountUntil : undefined;
  const scopes = Array.isArray(holds.scopes) ? holds.scopes.flatMap((item): Array<{ scope: string; until: string }> => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const scope = (item as Record<string, unknown>).scope;
    const until = (item as Record<string, unknown>).until;
    return typeof scope === "string" && scope.trim() && typeof until === "string" && Number.isFinite(Date.parse(until))
      ? [{ scope: scope.trim(), until }] : [];
  }) : [];
  return accountUntil || scopes.length ? { ...(accountUntil ? { accountUntil } : {}), ...(scopes.length ? { scopes } : {}) } : undefined;
}

/** Holds as exhausted windows that last until their own expiry. A quota
 * window's max age does not apply: a payment refusal has no provider reset. */
function billingHoldReadings(row: Record<string, unknown>, now: number,
  model: RoutingQuotaObservationOptions["model"]): QuotaWindowReading[] {
  const holds = billingHoldsOf(row);
  if (!holds) return [];
  const readings: QuotaWindowReading[] = [];
  const accountUntil = holds.accountUntil ? Date.parse(holds.accountUntil) : NaN;
  if (accountUntil > now) readings.push({ remaining: 0, expires: accountUntil });
  if (model) {
    for (const scope of holds.scopes ?? []) {
      const until = Date.parse(scope.until);
      if (until > now && routingQuotaScopeConstrains(scope.scope, model)) readings.push({ remaining: 0, expires: until });
    }
  }
  return readings;
}

/** The headroom a reading leaves one model (`options.model`): its account
 * windows, the scoped windows that constrain it, and any billing hold that
 * applies. Without a model, the account's own headroom; a scope hold does
 * not use the account up. */
export function routingQuotaObservation(usage: unknown, now: number,
  options?: RoutingQuotaObservationOptions): RoutingObservation<number> | undefined {
  const reading = providerQuotaReading(usage, now);
  if (!reading) return undefined;
  const { row, observed, allowed } = reading;
  const account = quotaWindowReadings(row.quotaUsages, observed, now, allowed, () => true);
  // A verdict is the provider's answer to one request, on the model that
  // request ran. `allowed` says the account still serves past its own
  // windows; it says nothing of another model's own limit, which the provider
  // goes on refusing (2026-11-17: Opus requests were allowed all evening
  // while every Fable request was refused until Fable's reset).
  const scoped = quotaWindowReadings(row.scopedQuotaUsages, reading.scopedObserved, now, scopedVerdict(allowed),
    window => routingQuotaScopeConstrains(window.scope, options?.model));
  const holds = options?.ignoreBillingHolds ? [] : billingHoldReadings(row, now, options?.model);
  const readings = [...account, ...scoped, ...holds];
  if (!readings.length) {
    // A prepaid account has no window: the provider's verdict on it, else
    // whether any money is left, is all the headroom there is to read.
    const accountState = parseLlmQuotaAccount(row.quotaAccount);
    const balance = quotaAccountBalance(accountState);
    const expires = observed + ROUTING_QUOTA_MAX_AGE_MS;
    if ((Array.isArray(row.quotaUsages) && row.quotaUsages.length) || expires <= now) return undefined;
    if (!balance) {
      if (isExhaustedUnitlessCreditAccount(accountState)) {
        return { value: 0, observedAt: new Date(observed).toISOString(),
          expiresAt: new Date(expires).toISOString(), source: "provider" };
      }
      if (!accountState?.windowless || allowed !== true) return undefined;
      return { value: ROUTING_SERVED_PAST_LIMIT_REMAINING, observedAt: new Date(observed).toISOString(),
        expiresAt: new Date(expires).toISOString(), source: "provider" };
    }
    return { value: !isQuotaBalanceExhausted({ amount: balance.amount, allowed }) ? 100 : 0, observedAt: new Date(observed).toISOString(),
      expiresAt: new Date(expires).toISOString(), source: "provider" };
  }
  // The tightest window counts; an exhausted window holds until its reset.
  // A billing hold is exhausted until its own expiry, even when the provider
  // still serves the account past a used-up window.
  const least = (windows: QuotaWindowReading[]) => Math.min(...windows.map(item => item.remaining));
  const exhausted = [...allowed === true ? [] : account, ...scoped, ...holds].filter(item => item.remaining === 0);
  const expires = exhausted.length ? Math.max(...exhausted.map(item => item.expires))
    : Math.min(...readings.map(item => item.expires));
  const value = routingResolveHeadroomBp({
    allowed,
    hasAccount: account.length > 0,
    accountMinBp: account.length ? Math.round(least(account) * 100) : 10000,
    hasScoped: scoped.length > 0,
    scopedMinBp: scoped.length ? Math.round(least(scoped) * 100) : 10000,
    hasHold: holds.length > 0,
    servedFloorBp: ROUTING_SERVED_PAST_LIMIT_REMAINING * 100,
  }) / 100;
  return { value, observedAt: new Date(observed).toISOString(),
    expiresAt: new Date(expires).toISOString(), source: "provider" };
}

/**
 * Whether a reading leaves one model (`options.model`, else the account) any
 * quota: the one answer to "is it used up" every launch, retry, switch and
 * resume reads. `usedUp` is a measured, never assumed, zero that holds
 * `until` the window that ran out resets, or until a billing hold ends;
 * `open` is headroom left; `unknown` is no current provider reading. A named
 * summon (`options.summon`) ignores billing holds and reads the provider
 * windows alone. Both readings carry when they were made.
 */
export type RoutingQuotaVerdict =
  | { state: "open"; observedAt: string; expiresAt: string }
  | { state: "usedUp"; observedAt: string; until: string }
  | { state: "unknown" };

export function routingQuotaVerdict(usage: unknown, now: number,
  options?: RoutingQuotaObservationOptions): RoutingQuotaVerdict {
  const quota = routingQuotaObservation(usage, now, options?.summon === "named"
    ? { ...options, ignoreBillingHolds: true } : options);
  const state = routingQuotaVerdictState(Boolean(quota), quota ? Date.parse(quota.expiresAt) : NaN, now, Boolean(quota && quota.value > 0));
  if (state === "unknown") return { state: "unknown" };
  return state === "open"
    ? { state: "open", observedAt: quota!.observedAt, expiresAt: quota!.expiresAt }
    : { state: "usedUp", observedAt: quota!.observedAt, until: quota!.expiresAt };
}

/** When the last scoped window of a reading stops counting, whichever model
 * it constrains; undefined when none counts at `now`. */
export function routingScopedQuotaExpiry(usage: unknown, now: number): string | undefined {
  const reading = providerQuotaReading(usage, now);
  if (!reading) return undefined;
  const readings = quotaWindowReadings(reading.row.scopedQuotaUsages, reading.scopedObserved, now, scopedVerdict(reading.allowed),
    window => typeof window.scope === "string" && Boolean(window.scope.trim()));
  return readings.length ? new Date(Math.max(...readings.map(item => item.expires))).toISOString() : undefined;
}
