import {
  free_allowance_snapshot,
  free_usage_attribution_split,
} from "#mbt";
import { nat } from "./primitives.js";

export type FreeAllowanceWarning = "healthy" | "low" | "used";

export interface FreeAllowanceSnapshotResult {
  readonly used: number;
  readonly remaining: number;
  readonly exhausted: boolean;
  readonly warning: FreeAllowanceWarning;
}

export interface FreeUsageAttributionResult {
  readonly thisSpaceUsed: number;
  readonly otherSpacesUsed: number;
}

/** Parses `YYYY-MM` or `YYYY-MM-DD` into compact integer `YYYYMM` (0 if absent/invalid). */
export function freeAllowancePeriodYm(periodStart: string | null | undefined): number {
  if (!periodStart) return 0;
  const match = /^(\d{4})-(\d{2})/u.exec(periodStart.trim());
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || month < 1 || month > 12) return 0;
  return year * 100 + month;
}

const WARNING_LABELS: readonly FreeAllowanceWarning[] = ["healthy", "low", "used"];

export function freeAllowanceSnapshot(input: {
  readonly storedPeriodStart: string | null | undefined;
  readonly currentPeriodStart: string;
  readonly storedUsed: number;
  readonly monthlyLimit: number;
}): FreeAllowanceSnapshotResult {
  const storedYm = freeAllowancePeriodYm(input.storedPeriodStart);
  const currentYm = Math.max(200001, freeAllowancePeriodYm(input.currentPeriodStart));
  const limit = Math.min(100_000_000, Math.max(1, nat(input.monthlyLimit)));
  const raw = free_allowance_snapshot(storedYm, currentYm, nat(input.storedUsed), limit);
  return {
    used: raw.used,
    remaining: raw.remaining,
    exhausted: raw.exhausted,
    warning: WARNING_LABELS[raw.warning_level] ?? "used",
  };
}

export function freeUsageAttributionSplit(input: {
  readonly accountUsed: number;
  readonly spaceItemizedUsed: number;
}): FreeUsageAttributionResult {
  const raw = free_usage_attribution_split(nat(input.accountUsed), nat(input.spaceItemizedUsed));
  return {
    thisSpaceUsed: raw.this_space_used,
    otherSpacesUsed: raw.other_spaces_used,
  };
}
