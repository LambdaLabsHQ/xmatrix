import {
  ai_dual_pool_finalize_plan,
  ai_dual_pool_reserve_plan,
  ai_dual_pool_snapshot,
} from "#mbt";
import { freeAllowancePeriodYm } from "./free-allowance.js";
import { nat } from "./primitives.js";

export type AiCreditPool = "trial" | "standard" | "select" | "space_shared";
export type AiCreditRejectCode = "ai_business_required" | "ai_trial_exhausted" | "ai_credits_exhausted";
export type AiCreditOutcome = "completed" | "failed_refundable" | "aborted_ambiguous";

export interface AiDualPoolSnapshotResult {
  readonly standardIncluded: number;
  readonly standardUsed: number;
  readonly standardRemaining: number;
  readonly selectIncluded: number;
  readonly selectUsed: number;
  readonly selectRemaining: number;
  readonly monthlyPackBalance: number;
  readonly monthlyPackUsed: number;
  readonly permanentPackBalance: number;
  readonly permanentPackUsed: number;
  readonly trialLimit: number;
  readonly trialUsed: number;
  readonly trialRemaining: number;
}

export interface AiReservePlanResult {
  readonly allowed: boolean;
  readonly rejectCode?: AiCreditRejectCode;
  readonly pool: AiCreditPool;
  readonly fromTrial: number;
  readonly fromIncluded: number;
  readonly fromMonthlyPack: number;
  readonly fromPermanentPack: number;
  readonly remainingAfter: number;
}

export interface AiFinalizePlanResult {
  readonly settledCredits: number;
  readonly refundedCredits: number;
  readonly refundToPermanent: number;
  readonly refundToMonthlyPack: number;
  readonly refundToIncluded: number;
  readonly refundToTrial: number;
  readonly expiredForfeitedRefund: number;
}

const REJECT_CODES: readonly (AiCreditRejectCode | undefined)[] = [
  undefined,
  "ai_business_required",
  "ai_trial_exhausted",
  "ai_credits_exhausted",
];

const POOL_CODES: readonly AiCreditPool[] = ["trial", "standard", "select", "space_shared"];

function clamp(value: number, min: number, max: number): number {
  const n = nat(value);
  return Math.max(min, Math.min(max, n));
}

export function aiDualPoolSnapshot(input: {
  readonly isBusiness: boolean;
  readonly seats: number;
  readonly standardPerSeat: number;
  readonly selectPerSeat: number;
  readonly storedPeriodStart: string | null | undefined;
  readonly currentPeriodStart: string;
  readonly storedStandardUsed: number;
  readonly storedSelectUsed: number;
  readonly storedMonthlyPackBalance: number;
  readonly storedMonthlyPackUsed: number;
  readonly permanentPackBalance: number;
  readonly storedPermanentPackUsed: number;
  readonly trialLimit: number;
  readonly trialUsed: number;
}): AiDualPoolSnapshotResult {
  const raw = ai_dual_pool_snapshot(
    input.isBusiness,
    clamp(input.seats, 1, 99),
    clamp(input.standardPerSeat, 0, 100_000),
    clamp(input.selectPerSeat, 0, 100_000),
    freeAllowancePeriodYm(input.storedPeriodStart),
    Math.max(200001, freeAllowancePeriodYm(input.currentPeriodStart)),
    clamp(input.storedStandardUsed, 0, 100_000_000),
    clamp(input.storedSelectUsed, 0, 100_000_000),
    clamp(input.storedMonthlyPackBalance, 0, 100_000_000),
    clamp(input.storedMonthlyPackUsed, 0, 100_000_000),
    clamp(input.permanentPackBalance, 0, 100_000_000),
    clamp(input.storedPermanentPackUsed, 0, 100_000_000),
    clamp(input.trialLimit, 0, 100_000),
    clamp(input.trialUsed, 0, 100_000_000),
  );
  return {
    standardIncluded: raw.standard_included,
    standardUsed: raw.standard_used,
    standardRemaining: raw.standard_remaining,
    selectIncluded: raw.select_included,
    selectUsed: raw.select_used,
    selectRemaining: raw.select_remaining,
    monthlyPackBalance: raw.monthly_pack_balance,
    monthlyPackUsed: raw.monthly_pack_used,
    permanentPackBalance: raw.permanent_pack_balance,
    permanentPackUsed: raw.permanent_pack_used,
    trialLimit: raw.trial_limit,
    trialUsed: raw.trial_used,
    trialRemaining: raw.trial_remaining,
  };
}

export function planAiDualPoolReserve(input: {
  readonly isBusiness: boolean;
  readonly tier: "auto" | "select";
  readonly reserveCredits: number;
  readonly maxTaskCap: number;
  readonly trialRemaining: number;
  readonly includedRemaining: number;
  readonly monthlyPackRemaining: number;
  readonly permanentPackRemaining: number;
}): AiReservePlanResult {
  const cap = clamp(input.maxTaskCap, 1, 1_000_000);
  const reserve = clamp(input.reserveCredits, 1, cap);
  const raw = ai_dual_pool_reserve_plan(
    input.isBusiness,
    input.tier === "select",
    reserve,
    cap,
    clamp(input.trialRemaining, 0, 100_000_000),
    clamp(input.includedRemaining, 0, 100_000_000),
    clamp(input.monthlyPackRemaining, 0, 100_000_000),
    clamp(input.permanentPackRemaining, 0, 100_000_000),
  );
  return {
    allowed: raw.allowed,
    ...(REJECT_CODES[raw.reject_code] ? { rejectCode: REJECT_CODES[raw.reject_code] } : {}),
    pool: POOL_CODES[raw.pool_code] ?? "standard",
    fromTrial: raw.from_trial,
    fromIncluded: raw.from_included,
    fromMonthlyPack: raw.from_monthly_pack,
    fromPermanentPack: raw.from_permanent_pack,
    remainingAfter: raw.remaining_after,
  };
}

export function planAiDualPoolFinalize(input: {
  readonly fromTrial: number;
  readonly fromIncluded: number;
  readonly fromMonthlyPack: number;
  readonly fromPermanentPack: number;
  readonly actualCreditsCharged: number;
  readonly outcome: AiCreditOutcome;
  readonly sameUtcMonth: boolean;
}): AiFinalizePlanResult {
  const outcomeCode = input.outcome === "failed_refundable" ? 1 : input.outcome === "aborted_ambiguous" ? 2 : 0;
  const raw = ai_dual_pool_finalize_plan(
    clamp(input.fromTrial, 0, 1_000_000),
    clamp(input.fromIncluded, 0, 1_000_000),
    clamp(input.fromMonthlyPack, 0, 1_000_000),
    clamp(input.fromPermanentPack, 0, 1_000_000),
    clamp(input.actualCreditsCharged, 0, 100_000_000),
    outcomeCode,
    input.sameUtcMonth,
  );
  return {
    settledCredits: raw.settled_credits,
    refundedCredits: raw.refunded_credits,
    refundToPermanent: raw.refund_to_permanent,
    refundToMonthlyPack: raw.refund_to_monthly_pack,
    refundToIncluded: raw.refund_to_included,
    refundToTrial: raw.refund_to_trial,
    expiredForfeitedRefund: raw.expired_forfeited_refund,
  };
}
