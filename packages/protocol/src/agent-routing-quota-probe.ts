import {
  quotaFutureSkewSec,
  quotaPreserveWindow,
  quotaRefusalAttributionMode,
  quotaResetMatches,
} from "@xmatrix/core-mbt";
import {
  quotaProbeAnalyzeRefusalCandidates,
  quotaProbeFromPreScopeCursorJson,
  quotaProbeMergeWindowHighWater,
  quotaProbePaceJson,
  quotaProbeParseRequestJson,
  quotaProbeParseResponseJson,
  quotaProbeReadWindowsJson,
  quotaProbeWindowMatchSameBucket,
} from "#mbt/collab_routing";
import {
  clampRoutingQuotaObservedTime,
  ROUTING_QUOTA_MAX_AGE_MS,
  routingQuotaObservation,
  routingScopedQuotaExpiry,
  type RoutingObservation,
} from "./agent-routing.js";
import type { LlmQuotaAccount } from "./authority-runtime.js";
import { parseLlmQuotaAccount, quotaAccountBalance } from "./llm-quota-helpers.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export interface RoutingQuotaProbeTarget {
  targetId: string;
  configurationDigest: string;
}

export interface RoutingQuotaProbeRequest {
  requestId: string;
  connectionEpoch: number;
  targets: RoutingQuotaProbeTarget[];
  windowLabels?: true;
  quotaAccount?: true;
  fresh?: true;
  accountBalance?: true;
  accountVerdictOnly?: true;
  scopedQuotaUsages?: true;
  accessGrants?: true;
  resetCredits?: true;
}

export interface RoutingQuotaProbeWindow {
  percent: number;
  resetAt?: string;
  label?: string;
  scope?: string;
}

export interface RoutingQuotaWindow {
  label?: string;
  usedPercent: number;
  resetAt?: string;
  scope?: string;
}

type StoredQuotaWindow = RoutingQuotaWindow & { refused?: true };

export const ACCOUNT_QUOTA_SCOPE = "account";
export const UNRESOLVED_QUOTA_SCOPE = "unresolved";

export type RoutingQuotaProbeResult = RoutingQuotaProbeTarget & (
  | {
      status: "observed";
      quotaSource: "provider_api";
      quotaObservedAt: string;
      quotaUsages: RoutingQuotaProbeWindow[];
      scopedQuotaUsages?: RoutingQuotaProbeWindow[];
      quotaAccount?: LlmQuotaAccount;
    }
  | {
      status: "unavailable";
      reason: "unsupported" | "configuration_unavailable" | "provider_unavailable" | "timeout" | "not_granted";
    }
);

export interface RoutingQuotaProbeResponse {
  requestId: string;
  connectionEpoch: number;
  results: RoutingQuotaProbeResult[];
}

export interface RoutingQuotaRecord {
  observedAt: string;
  account?: RoutingObservation<number>;
  windows: StoredQuotaWindow[];
  quotaAccount?: LlmQuotaAccount;
  scoped?: { windows: StoredQuotaWindow[]; expiresAt?: string };
}

export function routingQuotaRecord(usage: unknown, now: number, harness?: string): RoutingQuotaRecord | undefined {
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return undefined;
  const row = fromPreScopeCursorWire(usage, harness ?? "") as Record<string, unknown>;
  const observed = clampRoutingQuotaObservedTime(
    typeof row.quotaObservedAt === "string" ? Date.parse(row.quotaObservedAt) : NaN, now);
  if (row.quotaSource !== "provider_api" || observed === undefined) return undefined;
  const parsed = parseLlmQuotaAccount(row.quotaAccount);
  const empty = (value: unknown) => value === undefined || (Array.isArray(value) && !value.length);
  const verdictOnly = parsed?.allowed === true && !quotaAccountBalance(parsed)
    && empty(row.quotaUsages) && empty(row.scopedQuotaUsages);
  const quotaAccount = verdictOnly ? { ...parsed, windowless: true as const } : parsed;
  const account = routingQuotaObservation(verdictOnly ? { ...row, quotaAccount } : row, now);
  const complete = Array.isArray(row.scopedQuotaUsages);
  const scopedExpiresAt = complete ? routingScopedQuotaExpiry(row, now) : undefined;
  if (!account && !scopedExpiresAt) return undefined;
  return {
    observedAt: new Date(observed).toISOString(),
    ...(account ? { account } : {}),
    windows: currentRoutingQuotaWindows(usageWindows(row.quotaUsages, false), now),
    ...(quotaAccount ? { quotaAccount } : {}),
    ...(complete ? {
      scoped: {
        windows: currentRoutingQuotaWindows(usageWindows(row.scopedQuotaUsages, true), now),
        ...(scopedExpiresAt ? { expiresAt: scopedExpiresAt } : {}),
      },
    } : {}),
  };
}

export function fromPreScopeCursorWire(usage: unknown, harness: string): unknown {
  if (harness !== "cursor" || !usage || typeof usage !== "object" || Array.isArray(usage)) return usage;
  const rewritten = quotaProbeFromPreScopeCursorJson(encodeMbtSentinelJson(usage), harness);
  return rewritten === undefined ? usage : unshieldLoneSurrogatesInValue(JSON.parse(rewritten));
}

function usageWindows(value: unknown, scoped: boolean): unknown[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { label, window, percent, resetAt, reset_at, scope } = item as Record<string, unknown>;
    if (scoped && (typeof scope !== "string" || !scope.trim())) return [];
    return [{ label: label ?? window, usedPercent: percent, resetAt: resetAt ?? reset_at, ...(scoped ? { scope } : {}) }];
  });
}

export function routingQuotaAccountPartExpiry(record: RoutingQuotaRecord): string {
  return record.account?.expiresAt ?? new Date(Date.parse(record.observedAt) + ROUTING_QUOTA_MAX_AGE_MS).toISOString();
}

export function routingQuotaProbeObservations(
  value: unknown,
  expected: RoutingQuotaProbeRequest,
  now: number,
): Array<RoutingQuotaProbeTarget & { record: RoutingQuotaRecord }> {
  const response = parseRoutingQuotaProbeResponse(value, expected, now);
  return response.results.flatMap((result) => {
    if (result.status !== "observed") return [];
    const harness = result.targetId.startsWith("registration:") ? result.targetId.slice("registration:".length) : "";
    const record = routingQuotaRecord(result, now, harness);
    return record ? [{ targetId: result.targetId, configurationDigest: result.configurationDigest, record }] : [];
  });
}

export function currentRoutingQuotaWindows(value: unknown, now: number): RoutingQuotaWindow[] {
  return readQuotaWindows(value, now, false);
}

function readQuotaWindows(value: unknown, now: number, stored: boolean): StoredQuotaWindow[] {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(quotaProbeReadWindowsJson(encodeMbtSentinelJson(value), now, stored)) as StoredQuotaWindow[],
  );
}

export function routingQuotaUsageWindows(windows: readonly RoutingQuotaWindow[]) {
  return windows.map(({ usedPercent, refused: _refused, ...window }: StoredQuotaWindow) => ({ ...window, percent: usedPercent }));
}

export type RoutingQuotaRefusalAttribution =
  | { usedUp: "account"; record: RoutingQuotaRecord }
  | { usedUp: "scope"; scope: string; record: RoutingQuotaRecord };

export function attributeRoutingQuotaRefusal(
  record: RoutingQuotaRecord,
  resetsAt: number,
  now: number,
  scope?: string,
): RoutingQuotaRefusalAttribution | undefined {
  if (!Number.isFinite(resetsAt)) return undefined;
  const candidateInputs = [
    ...record.windows.map((window, index) => ({
      isAccount: true,
      index,
      scope: ACCOUNT_QUOTA_SCOPE,
      usedPercent: window.usedPercent,
      resetMatches: window.resetAt !== undefined && quotaResetMatches(Date.parse(window.resetAt), resetsAt),
    })),
    ...(record.scoped?.windows ?? []).map((window, index) => ({
      isAccount: false,
      index,
      scope: typeof window.scope === "string" ? window.scope : "",
      usedPercent: window.usedPercent,
      resetMatches: window.resetAt !== undefined && quotaResetMatches(Date.parse(window.resetAt), resetsAt),
    })),
  ];
  const summary = quotaProbeAnalyzeRefusalCandidates(candidateInputs, scope);
  const mode = quotaRefusalAttributionMode({
    wantedUnresolved: summary.wantedUnresolved,
    candidateCount: summary.candidateCount,
    usedUpCount: summary.usedUpCount,
    hasAccountUsedUp: summary.hasAccountUsedUp,
    distinctUsedUpScopes: summary.distinctUsedUpScopes,
  });
  let targetIsAccount = false;
  let targetIndex = -1;
  let targetScope = "";
  if (mode === "sole_candidate") {
    targetIsAccount = summary.soleCandidateIsAccount;
    targetIndex = summary.soleCandidateIndex;
    targetScope = summary.soleCandidateScope;
  } else if (mode === "sole_used_up" || mode === "uniform_scope_used_up") {
    targetIsAccount = summary.firstUsedUpIsAccount;
    targetIndex = summary.firstUsedUpIndex;
    targetScope = summary.firstUsedUpScope;
  } else if (mode === "account_used_up") {
    targetIsAccount = true;
    targetIndex = summary.accountUsedUpIndex;
    targetScope = ACCOUNT_QUOTA_SCOPE;
  } else {
    return undefined;
  }
  if (targetIndex < 0) return undefined;
  const windows = record.windows.map((window, idx) =>
    targetIsAccount && idx === targetIndex ? { ...window, usedPercent: 100, refused: true as const } : window,
  );
  const scoped = record.scoped
    ? record.scoped.windows.map((window, idx) =>
        !targetIsAccount && idx === targetIndex ? { ...window, usedPercent: 100, refused: true as const } : window,
      )
    : undefined;
  const updated = routingQuotaRecordWithWindows(record, windows, scoped, now);
  if (!updated) return undefined;
  return targetIsAccount ? { usedUp: "account", record: updated } : { usedUp: "scope", scope: targetScope, record: updated };
}

export function routingQuotaRecordWithWindows(
  record: RoutingQuotaRecord,
  windows: StoredQuotaWindow[],
  scoped: StoredQuotaWindow[] | undefined,
  now: number,
): RoutingQuotaRecord | undefined {
  const usage = {
    quotaSource: "provider_api",
    quotaObservedAt: record.observedAt,
    quotaUsages: routingQuotaUsageWindows(windows),
    ...(scoped ? { scopedQuotaUsages: routingQuotaUsageWindows(scoped) } : {}),
    ...(record.quotaAccount ? { quotaAccount: record.quotaAccount } : {}),
  };
  const account = windows.length ? routingQuotaObservation(usage, now) : record.account;
  const expiresAt = scoped ? routingScopedQuotaExpiry(usage, now) : undefined;
  if (!account && !expiresAt) return undefined;
  return {
    observedAt: record.observedAt,
    windows,
    ...(account ? { account } : {}),
    ...(record.quotaAccount ? { quotaAccount: record.quotaAccount } : {}),
    ...(scoped ? { scoped: { windows: scoped, ...(expiresAt ? { expiresAt } : {}) } } : {}),
  };
}

export function mergeRoutingQuotaWindows(
  incoming: readonly StoredQuotaWindow[],
  stored: unknown,
  options: { now: number; sameTime: boolean; freshProbe: boolean },
): StoredQuotaWindow[] {
  const previous = readQuotaWindows(stored, options.now, true);
  return incoming.map((window) => {
    const reset = Date.parse(window.resetAt ?? "");
    const entries = previous.map((old) => ({
      usedPercent: old.usedPercent,
      refused: old.refused === true,
      preserve: quotaProbeWindowMatchSameBucket(old.label, window.label, old.scope, window.scope) &&
        quotaPreserveWindow(
          quotaResetMatches(Date.parse(old.resetAt ?? ""), reset),
          options.sameTime,
          old.refused === true,
          options.freshProbe && window.usedPercent < 100,
        ),
    }));
    const merged = quotaProbeMergeWindowHighWater(window.usedPercent, window.refused === true, entries);
    if (merged.usedPercent === window.usedPercent && merged.refused === (window.refused === true)) return window;
    const { refused: _oldRefused, ...base } = window;
    return { ...base, usedPercent: merged.usedPercent, ...(merged.refused ? { refused: true as const } : {}) };
  });
}

export function routingQuotaPace(
  quota: { remainingPercent: number; windows?: readonly RoutingQuotaWindow[] },
  now: number,
  options?: { scopes?: readonly string[] },
): number {
  return quotaProbePaceJson(
    quota.remainingPercent,
    encodeMbtSentinelJson(quota.windows ?? []),
    now,
    Boolean(options?.scopes?.length),
    options?.scopes ?? [],
  );
}

type QuotaProbeValidationReason = "issued_request" | "clock" | "response" | "request_id" | "connection_epoch" |
  "result_count" | "result" | "target_id" | "configuration_digest" | "unavailable" | "source" |
  "observation_time" | "observation_in_future" | "window_count" | "window" | "window_percent" |
  "window_reset" | "window_label" | "window_scope" | "account" | "credits";

export class QuotaProbeValidationError extends Error {
  constructor(
    readonly reason: QuotaProbeValidationReason,
    message: string,
    readonly futureSkewSec?: number,
  ) {
    super(message);
  }
}

export function parseRoutingQuotaProbeRequest(value: unknown): RoutingQuotaProbeRequest {
  const res = quotaProbeParseRequestJson(encodeMbtSentinelJson(value));
  if (!res.ok) {
    if (res.isValidationError) throw new QuotaProbeValidationError(res.errorReason as QuotaProbeValidationReason, res.errorMessage);
    throw new Error(res.errorMessage);
  }
  return unshieldLoneSurrogatesInValue(JSON.parse(res.valueJson) as RoutingQuotaProbeRequest);
}

export function parseRoutingQuotaProbeResponse(
  value: unknown,
  expected: RoutingQuotaProbeRequest,
  now: number,
): RoutingQuotaProbeResponse {
  const res = quotaProbeParseResponseJson(encodeMbtSentinelJson(value), encodeMbtSentinelJson(expected), now);
  if (!res.ok) {
    if (res.isValidationError) {
      const skew = res.errorReason === "observation_in_future" || res.errorReason === "observation_time"
        ? quotaFutureSkewSec(res.hasFutureObservedMs ? res.futureObservedMs : NaN, now)
        : undefined;
      throw new QuotaProbeValidationError(res.errorReason as QuotaProbeValidationReason, res.errorMessage, skew);
    }
    throw new Error(res.errorMessage);
  }
  return unshieldLoneSurrogatesInValue(JSON.parse(res.valueJson) as RoutingQuotaProbeResponse);
}
