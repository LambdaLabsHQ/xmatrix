import {
  defaultModelBackfillSource,
  defaultModelCatalogIndex,
  routingClampObservedMs,
  routingQuotaVerdictState,
  routingResolveHeadroomBp,
  routingWindowExpiry,
} from "@xmatrix/core-mbt";
import {
  routingChoiceIdentity as mbtRoutingChoiceIdentity,
  routingComputeQuotaExpirySummary,
  routingDecisionCopyJson,
  routingDefaultCatalogIndices,
  routingExclusionText as mbtRoutingExclusionText,
  routingExtractProviderUsageJson,
  routingFailureText as mbtRoutingFailureText,
  routingFailureTextEntries,
  routingHarnessLabel as mbtRoutingHarnessLabel,
  routingHostObservedRequirements,
  routingLookupFailureText,
  routingModelEffortOptions as mbtRoutingModelEffortOptions,
  routingModelOptionNamed as mbtRoutingModelOptionNamed,
  routingModelOptionsJson,
  routingModelWrittenName as mbtRoutingModelWrittenName,
  routingParseDeclarationJson,
  routingParseMachineResourcesJson,
  routingParsePresentedDecisionJson,
  routingParseRequirementsJson,
  routingQuotaResetTimeJson,
  routingQuotaScopeConstrains as mbtRoutingQuotaScopeConstrains,
  routingQuotaText as mbtRoutingQuotaText,
} from "#mbt/collab_routing";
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
import { asOpaqueErrorCode, rawErrorCodeForTransport, type OpaqueErrorCode } from "./opaque-error-code.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export interface AgentRoutingDeclaration {
  schemaVersion: 1;
  enabled: boolean;
  models: string[];
  modelAliases?: Record<string, string>;
  description: string;
  defaultWorkspace?: string;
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
  defaultEffort?: string;
  names?: string[];
  isDefault?: true;
  quotaScopes?: string[];
}

const toMbtModelOption = (option: RoutingModelOption) => ({
  model: option.model,
  description: option.description,
  efforts: option.efforts,
  defaultEffort: option.defaultEffort,
  names: option.names,
  isDefault: option.isDefault === true,
  quotaScopes: option.quotaScopes,
});

export function routingModelOptionNamed(option: RoutingModelOption, written: string): boolean {
  return mbtRoutingModelOptionNamed(option.model, option.names, written);
}

export function routingModelEffortOptions(catalog: readonly RoutingModelOption[], currentModel?: string): string[] {
  return mbtRoutingModelEffortOptions(catalog.map(toMbtModelOption), currentModel);
}

export function routingModelWrittenName(option: RoutingModelOption, catalog: readonly RoutingModelOption[]): string {
  return mbtRoutingModelWrittenName(toMbtModelOption(option), catalog.map(toMbtModelOption));
}

export function routingDefaultCatalogRow(
  catalog: readonly RoutingModelOption[] | undefined,
  parameterModel: string | undefined,
  options?: { readonly allowParameterFallback?: boolean },
): RoutingModelOption | undefined {
  const rows = catalog ?? [];
  if (!rows.length) return undefined;
  const { explicitDefaultIndex, paramModelIndex } = routingDefaultCatalogIndices(rows.map(toMbtModelOption), parameterModel);
  const index = defaultModelCatalogIndex({
    explicitDefaultIndex,
    paramModelIndex,
    catalogLength: rows.length,
    allowParamFallback: options?.allowParameterFallback ?? true,
  });
  return index >= 0 ? rows[index] : undefined;
}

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
  if (source === "authoritative_default" && authoritativeDefault) return routingModelWrittenName(authoritativeDefault, rows);
  if (source === "single_model_param") {
    const singleRow = routingDefaultCatalogRow(rows, input.parameterModel, { allowParameterFallback: true });
    return singleRow ? routingModelWrittenName(singleRow, rows) : input.parameterModel;
  }
  return undefined;
}

export function routingModelOptions(value: unknown): RoutingModelOption[] {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(routingModelOptionsJson(encodeMbtSentinelJson(cleanAgentModelCatalog(value) ?? []))) as RoutingModelOption[],
  );
}

export function routingModelCatalogObservation(value: unknown, observedAt: unknown, now: number): RoutingObservation<RoutingModelOption[]> | undefined {
  const at = typeof observedAt === "string" ? Date.parse(observedAt) : NaN;
  if (!Number.isFinite(at) || at > now || now - at >= 86_400_000) return undefined;
  const models = routingModelOptions(value);
  return models.length
    ? { value: models, observedAt: new Date(at).toISOString(), expiresAt: new Date(at + 86_400_000).toISOString(), source: "launch-authority" }
    : undefined;
}

export interface MachineResourceObservation {
  observedAt: string;
  network?: import("./machine-network.js").MachineNetworkObservation;
  cpuLogicalCount?: number;
  cpuUsagePercent?: number;
  memoryTotalBytes?: number;
  memoryAvailableBytes?: number;
  swapTotalBytes?: number;
  swapFreeBytes?: number;
  loadAverage?: [number, number, number];
  diskTotalBytes?: number;
  diskAvailableBytes?: number;
  hostCapabilities?: string[];
  formFactor?: "laptop";
}

export function hostObservedRequirements(required: readonly string[]): string[] {
  return routingHostObservedRequirements(required);
}

export function machineResourceObservation(value: unknown, now: number): MachineResourceObservation | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const network = machineNetworkObservation((value as Record<string, unknown>).network, now);
  const parsedJson = routingParseMachineResourcesJson(encodeMbtSentinelJson(value), now, Boolean(network));
  if (parsedJson === undefined) return undefined;
  const result = JSON.parse(parsedJson) as MachineResourceObservation;
  if (network) result.network = network;
  return result;
}

export interface AgentRoutingRequirements {
  parameters?: Record<string, string>;
  model: string;
  machineId?: string;
  effort?: string;
  harness?: string;
  unattended: boolean;
  requiredCapabilities: string[];
  availableThrough?: string;
}

export const ROUTING_EXCLUSIONS = [
  "disabled", "wrong_space", "model_unsupported", "harness_mismatch", "machine_mismatch",
  "effort_unsupported", "machine_unreachable", "unattended_unavailable",
  "availability_window", "capability_unavailable", "execution_unsupported",
] as const;
export type AgentRoutingExclusion = typeof ROUTING_EXCLUSIONS[number];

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

const SHORT_ROUTING_LABEL: Partial<Record<string, string>> = {
  grok: "Grok", kimi: "Kimi", copilot: "Copilot", gemini: "Gemini", kiro: "Kiro", hermes: "Hermes",
  qoder: "Qoder", codebuddy: "CodeBuddy", droid: "Droid", trae: "TraeCode", antigravity: "Antigravity",
  autohand: "Autohand", deepseek: "DeepSeek",
};

const HARNESS_LABEL_ENTRIES: ReadonlyArray<{ readonly key: string; readonly label: string }> = (() => {
  const labels: Record<string, string> = {};
  for (const preset of AGENT_PRESETS) {
    const label = SHORT_ROUTING_LABEL[preset.id] ?? preset.displayName;
    labels[preset.id] = label;
    if (preset.agentType) labels[preset.agentType] = label;
    for (const launcher of preset.launcherNames) {
      if (!(launcher in labels)) labels[launcher] = label;
    }
  }
  return Object.entries(labels).map(([key, label]) => ({ key, label }));
})();

export function routingHarnessLabel(harness: string): string {
  return mbtRoutingHarnessLabel(harness, HARNESS_LABEL_ENTRIES);
}

export function routingExclusionText(reasons: readonly string[]): string {
  return mbtRoutingExclusionText(reasons);
}

export function routingChoiceIdentity(
  row: Pick<RoutingChoiceRow, "label" | "harness" | "machineLabel" | "machineId" | "ownerLabel">,
): string {
  return mbtRoutingChoiceIdentity(row.label, row.harness, row.machineLabel, row.machineId, row.ownerLabel, HARNESS_LABEL_ENTRIES);
}

export function routingQuotaText(row: Pick<RoutingChoiceRow, "remainingQuota" | "quotaAssumed">): string {
  return mbtRoutingQuotaText(row.remainingQuota !== undefined, row.remainingQuota ?? 0, Boolean(row.quotaAssumed));
}

export function visibleRoutingChoiceRows(rows: readonly RoutingChoiceRow[]): RoutingChoiceRow[] {
  return rows.filter((row) => !row.excluded?.some((reason) =>
    reason === "machine_mismatch" || reason === "harness_mismatch"));
}

export const ROUTING_DECISION_SOURCES = ["deterministic", "jev", "jev-abstained", "jev-unavailable"] as const;
export type RoutingDecisionSource = typeof ROUTING_DECISION_SOURCES[number];
export interface RoutingBoundMachine { id: string; name?: string }

export interface PresentedRoutingDecision {
  parameters?: LaunchParameterEvidence;
  source: RoutingDecisionSource;
  rows: RoutingChoiceRow[];
  evaluatedAt?: string;
  candidateCount?: number;
  fallbackReason?: "jev-abstained" | "jev-unavailable";
  failureCode?: OpaqueErrorCode;
  machine?: RoutingBoundMachine;
}

export type RoutingFailureCode =
  | "timeout" | "jev_aborted" | "jev_invalid_input" | "jev_customer_verification_required"
  | "jev_auth_failed" | "jev_permission_denied" | "jev_rate_limited" | "jev_evaluation_failed"
  | "invalid_answer" | "evaluator_unconfigured" | "internal_error";

/** @testonly */
export const ROUTING_FAILURE_TEXT: Readonly<Record<RoutingFailureCode, string>> = Object.fromEntries(
  routingFailureTextEntries().map((e) => [e.code, e.text]),
) as Readonly<Record<RoutingFailureCode, string>>;

export function isKnownRoutingFailureCode(code: OpaqueErrorCode | string | undefined): code is RoutingFailureCode {
  const raw = code === undefined ? undefined : rawErrorCodeForTransport(code);
  return Boolean(raw && routingLookupFailureText(raw) !== undefined);
}

/** @testonly */
export function routingFailureText(code: OpaqueErrorCode | string | undefined): string {
  return mbtRoutingFailureText(code === undefined ? undefined : rawErrorCodeForTransport(code));
}

export function routingDecisionCopy(decision: {
  source: string;
  rows?: readonly RoutingChoiceRow[];
  failureCode?: OpaqueErrorCode | string;
}): { verdict: string; rule: string } {
  const res = routingDecisionCopyJson(
    decision.source,
    encodeMbtSentinelJson(decision.rows ?? []),
    decision.failureCode === undefined ? undefined : rawErrorCodeForTransport(decision.failureCode),
    HARNESS_LABEL_ENTRIES,
  );
  return { verdict: res.verdict, rule: res.rule };
}

export function parsePresentedRoutingDecision(value: unknown): PresentedRoutingDecision | undefined {
  const parsedJson = routingParsePresentedDecisionJson(encodeMbtSentinelJson(value));
  if (parsedJson === undefined) return undefined;
  const parsed = unshieldLoneSurrogatesInValue(
    JSON.parse(parsedJson) as Omit<PresentedRoutingDecision, "failureCode"> & { failureCode?: string },
  );
  const evidence = value as Record<string, unknown>;
  const evalMs = parsed.evaluatedAt ? Date.parse(parsed.evaluatedAt) : NaN;
  if (Number.isFinite(evalMs) && Array.isArray(evidence.rows)) {
    // Re-attach network observations when machineResources carries one.
    const rawRows = evidence.rows.slice(0, 100);
    let idx = 0;
    for (const rawItem of rawRows) {
      if (idx >= parsed.rows.length) break;
      const net = rawItem && typeof rawItem === "object"
        ? machineNetworkObservation((rawItem as { machineResources?: { network?: unknown } }).machineResources?.network, evalMs)
        : undefined;
      if (net) {
        const fullMr = machineResourceObservation((rawItem as { machineResources?: unknown }).machineResources, evalMs);
        if (fullMr) parsed.rows[idx]!.machineResources = fullMr;
      }
      if (rawItem && typeof rawItem === "object" && typeof (rawItem as { harness?: unknown }).harness === "string") {
        idx += 1;
      }
    }
  }
  const params = parseLaunchParameterEvidence(evidence.parameters);
  return {
    source: parsed.source,
    rows: parsed.rows,
    evaluatedAt: parsed.evaluatedAt,
    candidateCount: parsed.candidateCount,
    fallbackReason: parsed.fallbackReason,
    ...(parsed.failureCode ? { failureCode: asOpaqueErrorCode(parsed.failureCode) } : {}),
    ...(parsed.machine ? { machine: parsed.machine } : {}),
    ...(params ? { parameters: params } : {}),
  };
}

export function parseAgentRoutingDeclaration(value: unknown): AgentRoutingDeclaration {
  const row = configurationFields(value, ["schemaVersion", "enabled", "models", "description", "availability", "availableUntil",
    "capabilities", "defaultWorkspace", "modelAliases", "quotaPoolId"], "Agent routing declaration");
  const res = routingParseDeclarationJson(encodeMbtSentinelJson(row));
  if (!res.ok) throw new Error(res.errorMessage);
  return unshieldLoneSurrogatesInValue(JSON.parse(res.valueJson) as AgentRoutingDeclaration);
}

export function parseAgentRoutingRequirements(value: unknown): AgentRoutingRequirements {
  const res = routingParseRequirementsJson(encodeMbtSentinelJson(value));
  if (!res.ok) throw new Error(res.errorMessage);
  const row = value as Record<string, unknown>;
  const parsed = unshieldLoneSurrogatesInValue(JSON.parse(res.valueJson) as AgentRoutingRequirements);
  const parameters = row.parameters === undefined ? undefined : parseHarnessParameterValues(row.parameters);
  const harness = row.harness === undefined ? undefined : canonicalRegistrationHarness(row.harness);
  return {
    ...(parameters !== undefined ? { parameters } : {}),
    ...parsed,
    ...(harness !== undefined ? { harness } : {}),
  };
}

export const ROUTING_QUOTA_MAX_AGE_MS = 15 * 60_000;
const ROUTING_EXHAUSTED_MAX_AGE_MS = 31 * 24 * 60 * 60_000;
const ROUTING_SERVED_PAST_LIMIT_REMAINING = 1;
export const ROUTING_QUOTA_MAX_CLOCK_SKEW_MS = 5 * 60_000;

export function clampRoutingQuotaObservedTime(observed: number, now: number): number | undefined {
  return routingClampObservedMs(observed, now, ROUTING_QUOTA_MAX_CLOCK_SKEW_MS);
}

/** @testonly */
export function routingQuotaResetTime(value: unknown): number {
  return routingQuotaResetTimeJson(encodeMbtSentinelJson(value));
}

export function routingQuotaScopeConstrains(
  scope: unknown,
  model: Pick<RoutingModelOption, "quotaScopes"> | undefined,
): boolean {
  return mbtRoutingQuotaScopeConstrains(typeof scope === "string" ? scope : undefined, model?.quotaScopes);
}

export type RoutingBillingHolds = {
  accountUntil?: string;
  scopes?: ReadonlyArray<{ scope: string; until: string }>;
};

export type RoutingQuotaObservationOptions = {
  model?: Pick<RoutingModelOption, "quotaScopes">;
  ignoreBillingHolds?: boolean;
  summon?: "automatic" | "named";
};

function evaluateRawWindows(
  windows: ReadonlyArray<{ readonly percent: number; readonly hasResetMs: boolean; readonly resetMs: number }>,
  observed: number,
  now: number,
  allowed: boolean | undefined,
): Array<{ remaining: number; expires: number }> {
  if (!Number.isFinite(observed) || observed > now) return [];
  const out: Array<{ remaining: number; expires: number }> = [];
  for (const w of windows) {
    const { counts, expiresMs } = routingWindowExpiry({
      observed,
      now,
      isExhausted: w.percent === 100,
      resetMs: w.hasResetMs ? w.resetMs : NaN,
      allowed,
      normalMaxAgeMs: ROUTING_QUOTA_MAX_AGE_MS,
      exhaustedMaxAgeMs: ROUTING_EXHAUSTED_MAX_AGE_MS,
    });
    if (counts) out.push({ remaining: 100 - w.percent, expires: expiresMs });
  }
  return out;
}

function extractObservedProviderUsage(
  usage: unknown,
  now: number,
  hasModel: boolean,
  quotaScopes: readonly string[],
  ignoreBillingHolds: boolean,
) {
  const extracted = routingExtractProviderUsageJson(
    encodeMbtSentinelJson(usage),
    now,
    hasModel,
    quotaScopes,
    ignoreBillingHolds,
  );
  if (!extracted.ok) return undefined;
  const observed = clampRoutingQuotaObservedTime(extracted.hasRawObserved ? extracted.rawObservedMs : NaN, now);
  if (observed === undefined) return undefined;
  const scopedObserved = extracted.hasScopedObserved
    ? (clampRoutingQuotaObservedTime(extracted.rawScopedObservedMs, now) ?? NaN)
    : observed;
  return { extracted, observed, scopedObserved };
}

export function routingQuotaObservation(
  usage: unknown,
  now: number,
  options?: RoutingQuotaObservationOptions,
): RoutingObservation<number> | undefined {
  const ctx = extractObservedProviderUsage(
    usage,
    now,
    Boolean(options?.model),
    options?.model?.quotaScopes ?? [],
    Boolean(options?.ignoreBillingHolds),
  );
  if (!ctx) return undefined;
  const { extracted, observed, scopedObserved } = ctx;
  const allowed = extracted.hasAllowed ? extracted.allowed : undefined;
  const account = evaluateRawWindows(extracted.accountWindows, observed, now, allowed);
  const scoped = evaluateRawWindows(extracted.scopedWindows, scopedObserved, now, allowed === false ? false : undefined);
  const holds = extracted.holds;
  if (!account.length && !scoped.length && !holds.length) {
    const accountState = parseLlmQuotaAccount((usage as Record<string, unknown>).quotaAccount);
    const balance = quotaAccountBalance(accountState);
    const expires = observed + ROUTING_QUOTA_MAX_AGE_MS;
    if (extracted.hasQuotaUsagesNonEmpty || expires <= now) return undefined;
    if (!balance) {
      if (isExhaustedUnitlessCreditAccount(accountState)) {
        return { value: 0, observedAt: new Date(observed).toISOString(), expiresAt: new Date(expires).toISOString(), source: "provider" };
      }
      if (!accountState?.windowless || allowed !== true) return undefined;
      return { value: ROUTING_SERVED_PAST_LIMIT_REMAINING, observedAt: new Date(observed).toISOString(), expiresAt: new Date(expires).toISOString(), source: "provider" };
    }
    return {
      value: !isQuotaBalanceExhausted({ amount: balance.amount, allowed }) ? 100 : 0,
      observedAt: new Date(observed).toISOString(),
      expiresAt: new Date(expires).toISOString(),
      source: "provider",
    };
  }
  const summary = routingComputeQuotaExpirySummary(allowed === true, account, scoped, holds);
  const value = routingResolveHeadroomBp({
    allowed,
    hasAccount: summary.hasAccount,
    accountMinBp: summary.accountMinBp,
    hasScoped: summary.hasScoped,
    scopedMinBp: summary.scopedMinBp,
    hasHold: summary.hasHold,
    servedFloorBp: ROUTING_SERVED_PAST_LIMIT_REMAINING * 100,
  }) / 100;
  return { value, observedAt: new Date(observed).toISOString(), expiresAt: new Date(summary.expires).toISOString(), source: "provider" };
}

export type RoutingQuotaVerdict =
  | { state: "open"; observedAt: string; expiresAt: string }
  | { state: "usedUp"; observedAt: string; until: string }
  | { state: "unknown" };

export function routingQuotaVerdict(
  usage: unknown,
  now: number,
  options?: RoutingQuotaObservationOptions,
): RoutingQuotaVerdict {
  const quota = routingQuotaObservation(usage, now, options?.summon === "named"
    ? { ...options, ignoreBillingHolds: true } : options);
  const state = routingQuotaVerdictState(Boolean(quota), quota ? Date.parse(quota.expiresAt) : NaN, now, Boolean(quota && quota.value > 0));
  if (state === "unknown") return { state: "unknown" };
  return state === "open"
    ? { state: "open", observedAt: quota!.observedAt, expiresAt: quota!.expiresAt }
    : { state: "usedUp", observedAt: quota!.observedAt, until: quota!.expiresAt };
}

export function routingScopedQuotaExpiry(usage: unknown, now: number): string | undefined {
  const ctx = extractObservedProviderUsage(usage, now, false, [], true);
  if (!ctx) return undefined;
  const { extracted, scopedObserved } = ctx;
  const allowed = extracted.hasAllowed && !extracted.allowed ? false : undefined;
  const readings = evaluateRawWindows(extracted.allNamedScopedWindows, scopedObserved, now, allowed);
  return readings.length ? new Date(Math.max(...readings.map((item) => item.expires))).toISOString() : undefined;
}
