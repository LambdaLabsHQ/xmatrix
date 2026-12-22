import {
  quotaFutureSkewSec,
  quotaPreserveWindow,
  quotaRefusalAttributionMode,
  quotaResetMatches,
} from "@xmatrix/core-mbt";
import { utf8ByteLength } from "./hex.js";
import { clampRoutingQuotaObservedTime, ROUTING_QUOTA_MAX_AGE_MS, routingQuotaObservation, routingQuotaResetTime,
  routingScopedQuotaExpiry, type RoutingObservation } from "./agent-routing.js";
import type { LlmQuotaAccount } from "./authority-runtime.js";
import { isExhaustedUnitlessCreditAccount, parseLlmQuotaAccount, quotaAccountBalance } from "./llm-quota-helpers.js";

/** A bounded read of already registered environments, never a launch or an access grant.
 * `targetId` names the harness to read (`registration:<harness>`). */
export interface RoutingQuotaProbeTarget {
  targetId: string;
  /** Server-frozen configuration digest; changing configuration invalidates the response. */
  configurationDigest: string;
}

export interface RoutingQuotaProbeRequest {
  requestId: string;
  connectionEpoch: number;
  targets: RoutingQuotaProbeTarget[];
  /** Asks the daemon to name each window (`5h`, `1w`). A daemon that predates
   * it ignores the field and answers unnamed windows, which stay valid; a
   * named window is accepted only when the probe asked for names. */
  windowLabels?: true;
  /** Asks the daemon for the provider's verdict on the account (`allowed`,
   * credits). A daemon that predates it ignores the field; a result carrying
   * it is accepted only when the probe asked. */
  quotaAccount?: true;
  /** Asks the daemon to read the provider now rather than answer from its
   * own recent reading: the probe checks a refusal, so only a reading newer
   * than the one that refused can change anything. A daemon that predates it
   * ignores the field and may answer from its cache. */
  fresh?: true;
  /** Accepts an observed result with no windows: a prepaid account, read as
   * its balance and currency alone. Only with `quotaAccount`. A daemon that
   * predates it ignores the field and reports such a harness unsupported. */
  accountBalance?: true;
  /** A plan transition can return an explicit positive verdict before its windows. */
  accountVerdictOnly?: true;
  /** Asks for the windows that constrain only some models (`scopedQuotaUsages`,
   * each with its `scope`), which may then be a result's only windows. A
   * daemon that predates it ignores the field and answers account windows. */
  scopedQuotaUsages?: true;
  /** Accepts the reason `not_granted`: a harness read only under its owner's
   * grant on that machine (Cursor) has none. A daemon that predates it ignores
   * the field and reports `configuration_unavailable`. */
  accessGrants?: true;
  /** Accepts `quotaAccount.resetCredits` (earned reset credits count and
   * earliest expiry). Only with `quotaAccount`. A daemon that predates it
   * ignores the field. */
  resetCredits?: true;
}

export interface RoutingQuotaProbeWindow {
  percent: number;
  resetAt?: string;
  /** The provider's name for the window, only when the probe asked for it. */
  label?: string;
  /** What a scoped window constrains (`Fable`, `Auto`); scoped windows only. */
  scope?: string;
}

/** One provider window as it is shown: share used and when it resets. */
export interface RoutingQuotaWindow {
  label?: string;
  usedPercent: number;
  /** ISO-8601 instant the window resets. */
  resetAt?: string;
  /** A scoped window's scope; an account window has none. */
  scope?: string;
}

/** Only the Hub's refusal attribution may set this storage-only marker. */
type StoredQuotaWindow = RoutingQuotaWindow & { refused?: true };

export const ROUTING_QUOTA_MAX_WINDOWS = 8;
/** The longest scope a scoped window may name, in UTF-8 bytes. */
export const ROUTING_QUOTA_MAX_SCOPE_BYTES = 64;
/** `account`: a usage limit used up an account window. */
export const ACCOUNT_QUOTA_SCOPE = "account";
/** The refusal could not be attributed to one window. */
export const UNRESOLVED_QUOTA_SCOPE = "unresolved";

export type RoutingQuotaProbeResult = RoutingQuotaProbeTarget & (
  | { status: "observed"; quotaSource: "provider_api"; quotaObservedAt: string;
      quotaUsages: RoutingQuotaProbeWindow[]; scopedQuotaUsages?: RoutingQuotaProbeWindow[];
      quotaAccount?: LlmQuotaAccount }
  | { status: "unavailable"; reason: "unsupported" | "configuration_unavailable" | "provider_unavailable" | "timeout"
      | "not_granted" }
);

export interface RoutingQuotaProbeResponse {
  requestId: string;
  connectionEpoch: number;
  results: RoutingQuotaProbeResult[];
}

export const ROUTING_QUOTA_PROBE_MAX_TARGETS = 32;

/**
 * One provider reading as it is stored: its account part, renewed by every
 * reading, and its scoped part, renewed only by a complete one (one that
 * states its scoped windows, even as none). Each part keeps the windows that
 * still count and until when the last of them does.
 */
export interface RoutingQuotaRecord {
  observedAt: string;
  /** The account's own headroom (its account windows, or a prepaid balance),
   * absent when none counts. */
  account?: RoutingObservation<number>;
  windows: StoredQuotaWindow[];
  quotaAccount?: LlmQuotaAccount;
  /** Present on a complete reading only. */
  scoped?: { windows: StoredQuotaWindow[]; expiresAt?: string };
}

/** A reading (an Instance's usage, a probe result) as it is stored, or none
 * when it is not a provider read or nothing of it counts at `now`. */
export function routingQuotaRecord(usage: unknown, now: number, harness?: string): RoutingQuotaRecord | undefined {
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return undefined;
  const row = fromPreScopeCursorWire(usage, harness ?? "") as Record<string, unknown>;
  const observed = clampRoutingQuotaObservedTime(
    typeof row.quotaObservedAt === "string" ? Date.parse(row.quotaObservedAt) : NaN, now);
  if (row.quotaSource !== "provider_api" || observed === undefined) return undefined;
  const parsed = parseLlmQuotaAccount(row.quotaAccount);
  // Only an originally windowless provider verdict qualifies. Expiry of the
  // last window or a scoped-only reading cannot manufacture account credit.
  const empty = (value: unknown) => value === undefined || (Array.isArray(value) && !value.length);
  const verdictOnly = parsed?.allowed === true && !quotaAccountBalance(parsed)
    && empty(row.quotaUsages) && empty(row.scopedQuotaUsages);
  const quotaAccount = verdictOnly ? { ...parsed, windowless: true as const } : parsed;
  const account = routingQuotaObservation(verdictOnly ? { ...row, quotaAccount } : row, now);
  const complete = Array.isArray(row.scopedQuotaUsages);
  const scopedExpiresAt = complete ? routingScopedQuotaExpiry(row, now) : undefined;
  if (!account && !scopedExpiresAt) return undefined;
  return { observedAt: new Date(observed).toISOString(), ...(account ? { account } : {}),
    windows: currentRoutingQuotaWindows(usageWindows(row.quotaUsages, false), now),
    ...(quotaAccount ? { quotaAccount } : {}),
    ...(complete ? { scoped: { windows: currentRoutingQuotaWindows(usageWindows(row.scopedQuotaUsages, true), now),
      ...(scopedExpiresAt ? { expiresAt: scopedExpiresAt } : {}) } } : {}) };
}

/**
 * Translates the pre-scope Cursor wire. A daemon from before quota scopes
 * (#1693) reports Cursor's Auto and API pools as account windows labelled
 * `Auto` and `API` beside the `1mo` cycle total, and never sends the
 * `scopedQuotaUsages` field, which a later daemon's complete reading always
 * carries (even empty): its absence marks the old protocol. Under that
 * protocol the pools constrained models by pool and the total gated nothing,
 * so the pools become scoped windows `Auto` and `API` and the total is
 * dropped. Any other reading, and every reading carrying the field, is
 * returned as is. Delete this once no daemon below the #1693 release reports.
 */
export function fromPreScopeCursorWire(usage: unknown, harness: string): unknown {
  if (harness !== "cursor" || !usage || typeof usage !== "object" || Array.isArray(usage)) return usage;
  const row = usage as Record<string, unknown>;
  if ("scopedQuotaUsages" in row || !Array.isArray(row.quotaUsages)) return usage;
  const pool = (window: unknown) => {
    const label = window && typeof window === "object" ? (window as Record<string, unknown>).label : undefined;
    return label === "Auto" || label === "API" ? label : undefined;
  };
  const pools = row.quotaUsages.filter(pool);
  if (!pools.length) return usage;
  return { ...row, quotaUsages: [],
    scopedQuotaUsages: pools.map(window => ({ ...window as Record<string, unknown>, scope: pool(window) })) };
}

/** Windows of a usage or probe reading (`percent`) in their shown form (`usedPercent`). */
function usageWindows(value: unknown, scoped: boolean): unknown[] {
  return (Array.isArray(value) ? value : []).flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const { label, window, percent, resetAt, reset_at, scope } = item as Record<string, unknown>;
    if (scoped && (typeof scope !== "string" || !scope.trim())) return [];
    return [{ label: label ?? window, usedPercent: percent, resetAt: resetAt ?? reset_at, ...(scoped ? { scope } : {}) }];
  });
}

/** How long an account part with no window counts: a reading saying the
 * account has none (Cursor with Auto and API pools) is still a reading. */
export function routingQuotaAccountPartExpiry(record: RoutingQuotaRecord): string {
  return record.account?.expiresAt ?? new Date(Date.parse(record.observedAt) + ROUTING_QUOTA_MAX_AGE_MS).toISOString();
}

/** Only server-bound targets can become quota facts. Unavailable/expired reads
 * yield no write: they cannot erase a prior exhausted observation or become 0%
 * used. The caller owns authenticated target/pool resolution and persistence. */
export function routingQuotaProbeObservations(value: unknown, expected: RoutingQuotaProbeRequest,
  now: number): Array<RoutingQuotaProbeTarget & { record: RoutingQuotaRecord }> {
  const response = parseRoutingQuotaProbeResponse(value, expected, now);
  return response.results.flatMap(result => {
    if (result.status !== "observed") return [];
    const harness = result.targetId.startsWith("registration:") ? result.targetId.slice("registration:".length) : "";
    const record = routingQuotaRecord(result, now, harness);
    return record ? [{ targetId: result.targetId, configurationDigest: result.configurationDigest, record }] : [];
  });
}

/** The windows of a reading, however it arrived (a probe, a stored row, a
 * catalog response), that still count at `now`: a window whose reset time has
 * passed is gone, and one without a readable reset time is kept without one. */
export function currentRoutingQuotaWindows(value: unknown, now: number): RoutingQuotaWindow[] {
  return readQuotaWindows(value, now, false);
}

function readQuotaWindows(value: unknown, now: number, stored: boolean): StoredQuotaWindow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): StoredQuotaWindow[] => {
    if (!item || typeof item !== "object") return [];
    const { label, usedPercent, resetAt, scope, refused } = item as Record<string, unknown>;
    if (typeof usedPercent !== "number" || !Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100) return [];
    const reset = routingQuotaResetTime(resetAt);
    if (Number.isFinite(reset) && reset <= now) return [];
    return [{ ...(typeof label === "string" && label ? { label } : {}), usedPercent,
      ...(stored && refused === true && usedPercent === 100 ? { refused: true as const } : {}),
      ...(Number.isFinite(reset) ? { resetAt: new Date(reset).toISOString() } : {}),
      ...(typeof scope === "string" && scope ? { scope } : {}) }];
  }).slice(0, ROUTING_QUOTA_MAX_WINDOWS);
}

/** A stored reading's windows back in usage form (`percent`), for `routingQuotaObservation`. */
export function routingQuotaUsageWindows(windows: readonly RoutingQuotaWindow[]) {
  return windows.map(({ usedPercent, refused: _refused, ...window }: StoredQuotaWindow) => ({ ...window, percent: usedPercent }));
}

/** Which window a provider refusal used up, together with the reading that
 * marks that window used up. */
export type RoutingQuotaRefusalAttribution =
  | { usedUp: "account"; record: RoutingQuotaRecord }
  | { usedUp: "scope"; scope: string; record: RoutingQuotaRecord };

/**
 * Attribute a provider refusal resetting at `resetsAt` to one window of
 * `record`, returning the attributed scope and the reading with that window
 * marked used up. A refusal names the window by its reset (within
 * `ROUTING_QUOTA_RESET_MATCH_MS`), whatever share the reading rounds it to.
 * `scope`, when supplied by an older daemon, narrows matching to account
 * windows (`account`) or that scope's windows. When several windows share the
 * reset (an account week and a model week), an already used-up window decides;
 * the account's wins if it is used up too (it stops every model); two
 * different used-up scopes without an account window remain ambiguous.
 */
export function attributeRoutingQuotaRefusal(
  record: RoutingQuotaRecord,
  resetsAt: number,
  now: number,
  scope?: string,
): RoutingQuotaRefusalAttribution | undefined {
  const wantedScope = scope?.trim() || undefined;
  if (!Number.isFinite(resetsAt)) return undefined;
  const resetsWithRefusal = (window: RoutingQuotaWindow) =>
    window.resetAt !== undefined && quotaResetMatches(Date.parse(window.resetAt), resetsAt);
  const scopeMatches = (entryScope: string) =>
    wantedScope === undefined || (wantedScope === ACCOUNT_QUOTA_SCOPE
      ? entryScope === ACCOUNT_QUOTA_SCOPE
      : entryScope !== ACCOUNT_QUOTA_SCOPE && entryScope.toLowerCase() === wantedScope.toLowerCase());
  const candidates: Array<{ scope: string; window: RoutingQuotaWindow }> = [
    ...record.windows
      .filter(window => scopeMatches(ACCOUNT_QUOTA_SCOPE) && resetsWithRefusal(window))
      .map(window => ({ scope: ACCOUNT_QUOTA_SCOPE, window })),
    ...(record.scoped?.windows ?? [])
      .filter(window => typeof window.scope === "string" && window.scope.trim().length > 0
        && scopeMatches(window.scope) && resetsWithRefusal(window))
      .map(window => ({ scope: window.scope!, window })),
  ];
  const usedUp = candidates.filter(candidate => candidate.window.usedPercent >= 100);
  const accountUsedUp = usedUp.find(candidate => candidate.scope === ACCOUNT_QUOTA_SCOPE);
  const mode = quotaRefusalAttributionMode({
    wantedUnresolved: wantedScope === UNRESOLVED_QUOTA_SCOPE,
    candidateCount: candidates.length,
    usedUpCount: usedUp.length,
    hasAccountUsedUp: Boolean(accountUsedUp),
    distinctUsedUpScopes: new Set(usedUp.map(candidate => candidate.scope.toLowerCase())).size,
  });
  const matched =
    mode === "sole_candidate" ? candidates[0] :
    mode === "sole_used_up" || mode === "uniform_scope_used_up" ? usedUp[0] :
    mode === "account_used_up" ? accountUsedUp :
    undefined;
  if (!matched) return undefined;

  const mark = (windows: readonly RoutingQuotaWindow[]) =>
    windows.map(window => window === matched.window ? { ...window, usedPercent: 100, refused: true as const } : window);
  const windows = mark(record.windows);
  const scoped = record.scoped ? mark(record.scoped.windows) : undefined;
  const updated = routingQuotaRecordWithWindows(record, windows, scoped, now);
  if (!updated) return undefined;
  return matched.scope === ACCOUNT_QUOTA_SCOPE
    ? { usedUp: "account", record: updated }
    : { usedUp: "scope", scope: matched.scope, record: updated };
}

/** Recompute both expiries and the account headroom after attribution or
 * merging. The storage-only refusal marker never travels on the usage wire. */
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
  // An account-only observation already carries its own headroom and expiry.
  // Only changed metered windows need to derive them again.
  const account = windows.length ? routingQuotaObservation(usage, now) : record.account;
  const expiresAt = scoped ? routingScopedQuotaExpiry(usage, now) : undefined;
  if (!account && !expiresAt) return undefined;
  return { observedAt: record.observedAt, windows, ...(account ? { account } : {}),
    ...(record.quotaAccount ? { quotaAccount: record.quotaAccount } : {}),
    ...(scoped ? { scoped: { windows: scoped, ...(expiresAt ? { expiresAt } : {}) } } : {}) };
}

/** Each part is time-fenced by its owner. Within a cycle the denominator
 * can change. Keep the high-water mark only on ties or while protecting an
 * attributed refusal from passive readings. A newer forced probe can recover. */
export function mergeRoutingQuotaWindows(
  incoming: readonly StoredQuotaWindow[],
  stored: unknown,
  options: { now: number; sameTime: boolean; freshProbe: boolean },
): StoredQuotaWindow[] {
  const previous = readQuotaWindows(stored, options.now, true);
  return incoming.map(window => {
    const reset = Date.parse(window.resetAt ?? "");
    const matches = previous.filter(old => old.label === window.label
      && old.scope?.trim().toLowerCase() === window.scope?.trim().toLowerCase()
      && quotaPreserveWindow(quotaResetMatches(Date.parse(old.resetAt ?? ""), reset),
        options.sameTime, old.refused === true, options.freshProbe && window.usedPercent < 100));
    if (!matches.length) return window;
    return { ...window, usedPercent: Math.max(window.usedPercent, ...matches.map(old => old.usedPercent)),
      ...(matches.some(old => old.refused) ? { refused: true as const } : {}) };
  });
}

const QUOTA_WINDOW_UNIT_MS: Record<string, number> = {
  m: 60_000, h: 3_600_000, d: 86_400_000, w: 7 * 86_400_000, mo: 30 * 86_400_000 };

/** A window's length from its label (`5h`, `1w`, `1mo`), NaN when the label names none. */
function routingQuotaWindowLength(label: string | undefined): number {
  const match = /^(\d+)(mo|m|h|d|w)$/u.exec((label ?? "").trim().toLowerCase());
  return match ? Number(match[1]) * QUOTA_WINDOW_UNIT_MS[match[2]!]! : NaN;
}

/**
 * How fast an account (or a specific model's quota scopes, when `options.scopes`
 * is given) may spend against its provider's pace: each applicable window's
 * remaining share divided by the share of that window still to run before it
 * resets. At 1 the window is spent exactly by its reset; above 1 what is left
 * is lost at the reset unless it is used, so it is the cheaper quota to spend;
 * below 1 it runs out first. Every window caps spending, so the tightest one
 * counts. A window with no known length or reset counts its remaining share
 * alone. Without `options.scopes`, scoped windows constrain single models, not
 * the account, and are ignored; with `options.scopes`, scoped windows matching
 * one of those scopes are paced alongside account windows.
 *
 * `remainingPercent` is the provider's verdict on the whole account (or the
 * targeted model's scoped reading): none left is no pace, and an account
 * served past its windows (credits) keeps that small share instead of the
 * windows' zero.
 */
export function routingQuotaPace(
  quota: { remainingPercent: number; windows?: readonly RoutingQuotaWindow[] },
  now: number,
  options?: { scopes?: readonly string[] },
): number {
  if (!(quota.remainingPercent > 0)) return 0;
  const allowedScopes = options?.scopes?.length
    ? new Set(options.scopes.map(scope => scope.trim().toLowerCase()).filter(Boolean))
    : undefined;
  const paces = currentRoutingQuotaWindows(quota.windows ?? [], now)
    .filter(window => !window.scope || (allowedScopes !== undefined && allowedScopes.has(window.scope.trim().toLowerCase())))
    .map(window => {
      const remaining = (100 - window.usedPercent) / 100;
      const reset = window.resetAt ? Date.parse(window.resetAt) : NaN;
      const length = routingQuotaWindowLength(window.label);
      if (!Number.isFinite(reset) || !Number.isFinite(length)) return remaining;
      return remaining / Math.min(1, (reset - now) / length);
    });
  const windowsPace = paces.length ? Math.min(...paces) : undefined;
  return windowsPace === undefined || windowsPace === 0 ? quota.remainingPercent / 100 : windowsPace;
}

type QuotaProbeValidationReason = "issued_request" | "clock" | "response" | "request_id" | "connection_epoch" |
  "result_count" | "result" | "target_id" | "configuration_digest" | "unavailable" | "source" |
  "observation_time" | "observation_in_future" | "window_count" | "window" | "window_percent" |
  "window_reset" | "window_label" | "window_scope" | "account" | "credits";

/** Fixed reasons can be reported across the authority boundary without the probe data. */
export class QuotaProbeValidationError extends Error {
  constructor(
    readonly reason: QuotaProbeValidationReason,
    message: string,
    readonly futureSkewSec?: number,
  ) {
    super(message);
  }
}

function record(value: unknown, allowed: readonly string[], reason: QuotaProbeValidationReason): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new QuotaProbeValidationError(reason, "Invalid quota probe object");
  }
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !allowed.includes(key))) {
    throw new QuotaProbeValidationError(reason, "Unexpected quota probe field");
  }
  return row;
}

function text(value: unknown, maximum: number, reason: QuotaProbeValidationReason): string {
  if (typeof value !== "string" || !value.trim() || value !== value.trim() ||
      utf8ByteLength(value) > maximum) throw new QuotaProbeValidationError(reason, "Invalid quota probe text");
  return value;
}

function target(row: Record<string, unknown>): RoutingQuotaProbeTarget {
  const targetId = text(row.targetId, 300, "target_id");
  if (typeof row.configurationDigest !== "string" || !/^[a-f0-9]{64}$/u.test(row.configurationDigest)) {
    throw new QuotaProbeValidationError("configuration_digest", "Invalid quota probe configuration digest");
  }
  return { targetId, configurationDigest: row.configurationDigest };
}

export function parseRoutingQuotaProbeRequest(value: unknown): RoutingQuotaProbeRequest {
  const row = record(value, ["requestId", "connectionEpoch", "targets", "windowLabels", "quotaAccount", "fresh",
    "accountBalance", "accountVerdictOnly", "scopedQuotaUsages", "accessGrants", "resetCredits"], "issued_request");
  if (row.accountVerdictOnly !== undefined && (row.accountVerdictOnly !== true || row.quotaAccount !== true)) {
    throw new Error("Invalid quota probe verdict request");
  }
  if (row.accountBalance !== undefined && (row.accountBalance !== true || row.quotaAccount !== true)) {
    throw new Error("Invalid quota probe balance request");
  }
  if (row.resetCredits !== undefined && (row.resetCredits !== true || row.quotaAccount !== true)) {
    throw new Error("Invalid quota probe reset credits request");
  }
  if (row.windowLabels !== undefined && row.windowLabels !== true) throw new Error("Invalid quota probe window labels");
  if (row.quotaAccount !== undefined && row.quotaAccount !== true) throw new Error("Invalid quota probe account request");
  if (row.fresh !== undefined && row.fresh !== true) throw new Error("Invalid quota probe freshness");
  if (row.accessGrants !== undefined && row.accessGrants !== true) throw new Error("Invalid quota probe grants request");
  if (row.scopedQuotaUsages !== undefined && row.scopedQuotaUsages !== true) {
    throw new Error("Invalid quota probe scoped windows request");
  }
  const requestId = text(row.requestId, 200, "request_id");
  if (!Number.isSafeInteger(row.connectionEpoch) || Number(row.connectionEpoch) < 1) {
    throw new Error("Invalid quota probe epoch");
  }
  if (!Array.isArray(row.targets) || !row.targets.length || row.targets.length > ROUTING_QUOTA_PROBE_MAX_TARGETS) {
    throw new Error("Invalid quota probe target count");
  }
  const targets = row.targets.map(value => target(record(value, ["targetId", "configurationDigest"], "issued_request")));
  if (new Set(targets.map(item => item.targetId)).size !== targets.length) throw new Error("Duplicate quota probe target");
  return { requestId, connectionEpoch: Number(row.connectionEpoch), targets,
    ...(row.windowLabels === true ? { windowLabels: true as const } : {}),
    ...(row.quotaAccount === true ? { quotaAccount: true as const } : {}),
    ...(row.fresh === true ? { fresh: true as const } : {}),
    ...(row.accountBalance === true ? { accountBalance: true as const } : {}),
    ...(row.accountVerdictOnly === true ? { accountVerdictOnly: true as const } : {}),
    ...(row.scopedQuotaUsages === true ? { scopedQuotaUsages: true as const } : {}),
    ...(row.accessGrants === true ? { accessGrants: true as const } : {}),
    ...(row.resetCredits === true ? { resetCredits: true as const } : {}) };
}

/** Windows of one probe result: account windows, or (`scoped`) windows that
 * each name their scope. */
function probeWindows(value: unknown, labels: boolean, scoped: boolean): RoutingQuotaProbeWindow[] {
  if (!Array.isArray(value) || value.length > ROUTING_QUOTA_MAX_WINDOWS) {
    throw new QuotaProbeValidationError("window_count", "Invalid quota probe window count");
  }
  return value.map((item): RoutingQuotaProbeWindow => {
    const window = record(item, ["percent", "resetAt", ...(labels || scoped ? ["label"] : []), ...(scoped ? ["scope"] : [])], "window");
    if (typeof window.percent !== "number" || !Number.isFinite(window.percent) ||
        window.percent < 0 || window.percent > 100) {
      throw new QuotaProbeValidationError("window_percent", "Invalid quota probe percentage");
    }
    return { percent: window.percent,
      ...(window.resetAt === undefined ? {} : { resetAt: text(window.resetAt, 40, "window_reset") }),
      ...(window.label === undefined ? {} : { label: text(window.label, 24, "window_label") }),
      ...(scoped ? { scope: text(window.scope, ROUTING_QUOTA_MAX_SCOPE_BYTES, "window_scope") } : {}) };
  });
}

/** Validate at the authenticated daemon boundary; no caller-supplied owner or account identity is accepted. */
export function parseRoutingQuotaProbeResponse(value: unknown, expected: RoutingQuotaProbeRequest,
  now: number): RoutingQuotaProbeResponse {
  const request = parseRoutingQuotaProbeRequest(expected);
  if (!Number.isFinite(now)) throw new QuotaProbeValidationError("clock", "Invalid quota probe clock");
  const row = record(value, ["requestId", "connectionEpoch", "results"], "response");
  if (row.requestId !== request.requestId) {
    throw new QuotaProbeValidationError("request_id", "Quota probe request or epoch mismatch");
  }
  if (row.connectionEpoch !== request.connectionEpoch) {
    throw new QuotaProbeValidationError("connection_epoch", "Quota probe request or epoch mismatch");
  }
  if (!Array.isArray(row.results) || row.results.length !== request.targets.length) {
    throw new QuotaProbeValidationError("result_count", "Incomplete quota probe response");
  }
  const unseen = new Map(request.targets.map(item => [item.targetId, item.configurationDigest]));
  const results = row.results.map((value): RoutingQuotaProbeResult => {
    const result = record(value, ["targetId", "configurationDigest", "status", "reason",
      "quotaSource", "quotaObservedAt", "quotaUsages", ...(request.quotaAccount ? ["quotaAccount"] : []),
      ...(request.scopedQuotaUsages ? ["scopedQuotaUsages"] : [])], "result");
    const identity = target(result);
    const expectedDigest = unseen.get(identity.targetId);
    if (expectedDigest === undefined) throw new QuotaProbeValidationError("target_id", "Quota probe target mismatch");
    if (expectedDigest !== identity.configurationDigest) {
      throw new QuotaProbeValidationError("configuration_digest", "Quota probe target mismatch");
    }
    unseen.delete(identity.targetId);
    if (result.status === "unavailable") {
      if (!["unsupported", "configuration_unavailable", "provider_unavailable", "timeout",
        ...(request.accessGrants ? ["not_granted"] : [])].includes(String(result.reason)) ||
          "quotaSource" in result || "quotaObservedAt" in result || "quotaUsages" in result || "quotaAccount" in result ||
          "scopedQuotaUsages" in result) {
        throw new QuotaProbeValidationError("unavailable", "Invalid unavailable quota probe result");
      }
      return { ...identity, status: "unavailable", reason: result.reason as Extract<RoutingQuotaProbeResult,
        { status: "unavailable" }>["reason"] };
    }
    if (result.status !== "observed" || result.quotaSource !== "provider_api" || "reason" in result) {
      throw new QuotaProbeValidationError("source", "Invalid quota probe source");
    }
    const rawQuotaObservedAt = text(result.quotaObservedAt, 40, "observation_time");
    const parsedObserved = Date.parse(rawQuotaObservedAt);
    const observed = clampRoutingQuotaObservedTime(parsedObserved, now);
    if (observed === undefined) {
      throw new QuotaProbeValidationError(
        Number.isFinite(parsedObserved) ? "observation_in_future" : "observation_time",
        "Invalid quota probe observation time",
        quotaFutureSkewSec(parsedObserved, now),
      );
    }
    const quotaObservedAt = observed < parsedObserved ? new Date(observed).toISOString() : rawQuotaObservedAt;
    const quotaAccount = result.quotaAccount === undefined ? undefined
      : quotaProbeAccount(result.quotaAccount, request.accountBalance === true, request.resetCredits === true);
    const quotaUsages = result.quotaUsages === undefined ? []
      : probeWindows(result.quotaUsages, request.windowLabels === true, false);
    const scopedQuotaUsages = result.scopedQuotaUsages === undefined ? undefined
      : probeWindows(result.scopedQuotaUsages, true, true);
    // Credit units and reset credits alone cannot clear a refusal, except an
    // explicit unit-less exhausted credit balance (`allowed: false, balance: 0`)
    // that reports observed exhaustion rather than dropping to unavailable.
    const verdictOnly = request.accountVerdictOnly && (
      quotaAccount?.allowed === true || isExhaustedUnitlessCreditAccount(quotaAccount)
    );
    if (result.quotaUsages !== undefined ? !quotaUsages.length
      : !scopedQuotaUsages?.length && !quotaAccountBalance(quotaAccount) && !verdictOnly) {
      throw new QuotaProbeValidationError("window_count", "Invalid quota probe window count");
    }
    // Preserve original observation time, including cached/expired readings.
    // Routing freshness policy, not transport receipt time, decides eligibility.
    return { ...identity, status: "observed", quotaSource: "provider_api", quotaObservedAt, quotaUsages,
      ...(scopedQuotaUsages ? { scopedQuotaUsages } : {}), ...(quotaAccount ? { quotaAccount } : {}) };
  });
  return { requestId: request.requestId, connectionEpoch: request.connectionEpoch, results };
}

function quotaProbeAccount(value: unknown, money: boolean, resetCredits: boolean): LlmQuotaAccount | undefined {
  const row = record(value, resetCredits ? ["allowed", "credits", "resetCredits"] : ["allowed", "credits"], "account");
  if (row.allowed !== undefined && typeof row.allowed !== "boolean") {
    throw new QuotaProbeValidationError("account", "Invalid quota probe account");
  }
  if (row.credits !== undefined) {
    const credits = record(row.credits, money ? ["balance", "unlimited", "currency"] : ["balance", "unlimited"], "credits");
    if ((credits.currency !== undefined && (typeof credits.currency !== "string" || !/^[A-Z]{3}$/u.test(credits.currency))) ||
        (credits.balance !== undefined && (typeof credits.balance !== "number" || !Number.isFinite(credits.balance) ||
        credits.balance < 0)) || (credits.unlimited !== undefined && typeof credits.unlimited !== "boolean")) {
      throw new QuotaProbeValidationError("credits", "Invalid quota probe credits");
    }
  }
  if (row.resetCredits !== undefined) {
    const reset = record(row.resetCredits, ["availableCount", "nextExpiresAt"], "account");
    if (typeof reset.availableCount !== "number" || !Number.isSafeInteger(reset.availableCount) ||
        reset.availableCount < 0) {
      throw new QuotaProbeValidationError("account", "Invalid quota probe reset credits");
    }
    if (reset.nextExpiresAt !== undefined) {
      const expiresAt = text(reset.nextExpiresAt, 40, "account");
      if (!Number.isFinite(Date.parse(expiresAt))) {
        throw new QuotaProbeValidationError("account", "Invalid quota probe reset credits expiration");
      }
    }
  }
  return parseLlmQuotaAccount(row);
}
