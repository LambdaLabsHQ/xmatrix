import {
  quota_classify_handoff_precheck,
  quota_detect_harness_account_delta,
  quota_future_skew_sec,
  quota_preserve_window,
  quota_refusal_attribution_mode,
  quota_reset_matches,
  routing_clamp_observed_ms,
  routing_quota_verdict_state,
  routing_resolve_headroom_bp,
  routing_window_expiry,
} from "#mbt";
import { bi64, clampI64, i64, int, INT64_MAX, nat, num } from "./primitives.js";

// --- 2. Quota cache invalidation & handoff precheck algebra ---

const REFUSAL_CODES = [
  "none",
  "handoff_kept_quota_exhausted",
  "handoff_kept_placement_quota_exhausted",
  "handoff_kept_placement",
  "handoff_kept_unavailable",
] as const;

export function quotaClassifyHandoffPrecheck(i: {
  readonly isUsageLimit: boolean;
  readonly isQuotaExhausted: boolean;
  readonly hasExplicitPlacement: boolean;
}): { readonly keepSource: boolean; readonly refusalCode: (typeof REFUSAL_CODES)[number]; readonly verifyQuota: boolean } {
  const raw = quota_classify_handoff_precheck(i.isUsageLimit, i.isQuotaExhausted, i.hasExplicitPlacement) as {
    keep_source: boolean; refusal_code: number; verify_quota: boolean;
  };
  return {
    keepSource: raw.keep_source,
    refusalCode: REFUSAL_CODES[raw.refusal_code] ?? "handoff_kept_unavailable",
    verifyQuota: raw.verify_quota,
  };
}

export function quotaDetectHarnessAccountDelta(i: {
  readonly prevAccount: string | undefined;
  readonly nextAccount: string | undefined;
  readonly prevLogin: string | undefined;
  readonly nextLogin: string | undefined;
  readonly nextInstalled: boolean;
  readonly nextQuotaPermitted: boolean;
}): { readonly changed: boolean; readonly shouldProbe: boolean } {
  const loginCode = (v: string | undefined) => (v === "signed_in" ? 1 : v === "signed_out" ? 2 : 0);
  const prevHas = Boolean(i.prevAccount);
  const nextHas = Boolean(i.nextAccount);
  const raw = quota_detect_harness_account_delta(
    prevHas, nextHas, prevHas && nextHas && i.prevAccount !== i.nextAccount,
    loginCode(i.prevLogin), loginCode(i.nextLogin), i.nextInstalled, i.nextQuotaPermitted,
  ) as { changed: boolean; should_probe: boolean };
  return { changed: raw.changed, shouldProbe: raw.should_probe };
}

// --- 9. Agent routing quota headroom & clock skew ---

export function routingClampObservedMs(observed: number, now: number, maxSkewMs: number): number | undefined {
  if (!Number.isFinite(observed) || !Number.isFinite(now)) return undefined;
  const raw = routing_clamp_observed_ms(i64(observed), i64(now), clampI64(maxSkewMs, 0n, INT64_MAX, 0n)) as {
    valid: boolean; observed_ms: bigint;
  };
  return raw.valid ? num(raw.observed_ms) : undefined;
}

export function routingWindowExpiry(i: {
  readonly observed: number;
  readonly now: number;
  readonly isExhausted: boolean;
  readonly resetMs: number;
  readonly allowed: boolean | undefined;
  readonly normalMaxAgeMs: number;
  readonly exhaustedMaxAgeMs: number;
}): { readonly counts: boolean; readonly expiresMs: number } {
  const hasReset = Number.isFinite(i.resetMs);
  const allowedCode = i.allowed === true ? 1 : i.allowed === false ? 2 : 0;
  const raw = routing_window_expiry(
    i64(i.observed), i64(i.now), i.isExhausted, hasReset, hasReset ? i64(i.resetMs) : bi64(0n),
    allowedCode, clampI64(i.normalMaxAgeMs, 0n, INT64_MAX, 0n), clampI64(i.exhaustedMaxAgeMs, 0n, INT64_MAX, 0n),
  ) as { counts: boolean; expires_ms: bigint };
  return { counts: raw.counts, expiresMs: num(raw.expires_ms) };
}

export function routingResolveHeadroomBp(i: {
  readonly allowed: boolean | undefined;
  readonly hasAccount: boolean;
  readonly accountMinBp: number;
  readonly hasScoped: boolean;
  readonly scopedMinBp: number;
  readonly hasHold: boolean;
  readonly servedFloorBp: number;
}): number {
  const allowedCode = i.allowed === true ? 1 : i.allowed === false ? 2 : 0;
  return routing_resolve_headroom_bp(
    allowedCode, i.hasAccount, Math.min(10000, nat(i.accountMinBp)),
    i.hasScoped, Math.min(10000, nat(i.scopedMinBp)), i.hasHold, Math.max(1, Math.min(10000, int(i.servedFloorBp))),
  );
}

const QUOTA_VERDICTS = ["unknown", "open", "usedUp"] as const;
export const routingQuotaVerdictState = (hasObs: boolean, expiresMs: number, now: number, valuePositive: boolean): (typeof QUOTA_VERDICTS)[number] =>
  QUOTA_VERDICTS[routing_quota_verdict_state(
    hasObs && Number.isFinite(expiresMs), Number.isFinite(expiresMs) ? i64(expiresMs) : bi64(0n),
    i64(now), valuePositive ? 1 : 0,
  )] ?? "unknown";

// --- 15. Routing quota probe attribution, merge & skew ---

const QUOTA_ATTR_MODES = ["none", "sole_candidate", "sole_used_up", "account_used_up", "uniform_scope_used_up"] as const;

export const quotaResetMatches = (windowResetMs: number, refusalResetMs: number): boolean =>
  Number.isFinite(windowResetMs) && Number.isFinite(refusalResetMs) &&
  windowResetMs >= 0 && refusalResetMs >= 0 &&
  quota_reset_matches(i64(windowResetMs), i64(refusalResetMs));

export const quotaPreserveWindow = (sameWindow: boolean, sameTime: boolean, refused: boolean, freshProbe: boolean): boolean =>
  quota_preserve_window(sameWindow, sameTime, refused, freshProbe);

export const quotaRefusalAttributionMode = (i: {
  readonly wantedUnresolved: boolean;
  readonly candidateCount: number;
  readonly usedUpCount: number;
  readonly hasAccountUsedUp: boolean;
  readonly distinctUsedUpScopes: number;
}): (typeof QUOTA_ATTR_MODES)[number] =>
  QUOTA_ATTR_MODES[quota_refusal_attribution_mode(
    i.wantedUnresolved, nat(i.candidateCount), Math.min(nat(i.usedUpCount), nat(i.candidateCount)),
    i.hasAccountUsedUp, nat(i.distinctUsedUpScopes),
  )] ?? "none";

export const quotaFutureSkewSec = (observedMs: number, nowMs: number): number | undefined =>
  Number.isFinite(observedMs) && Number.isFinite(nowMs) && observedMs > nowMs
    ? num(quota_future_skew_sec(i64(Math.max(0, observedMs)), i64(Math.max(0, nowMs))))
    : undefined;
