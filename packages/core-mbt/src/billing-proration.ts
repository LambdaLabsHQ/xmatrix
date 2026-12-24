import {
  billing_effective_seat_allowance,
  billing_prorate_seat_change,
} from "#mbt";

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  const rounded = Math.trunc(value);
  return Math.max(min, Math.min(max, rounded));
}

/** Remaining fraction of the UTC calendar month at `nowMs`, in permille (`0..1000`),
 * optionally bounded by a canceling subscription's `periodEndMs`. */
export function utcMonthRemainingPermille(nowMs: number, cancelPeriodEndMs?: number | null): number {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const date = new Date(now);
  const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  const total = Math.max(1, monthEnd - monthStart);
  const effectiveEnd = typeof cancelPeriodEndMs === "number" && Number.isFinite(cancelPeriodEndMs)
    ? Math.min(monthEnd, cancelPeriodEndMs)
    : monthEnd;
  const remaining = Math.max(0, effectiveEnd - now);
  return clampInt(Math.floor((remaining * 1000) / total), 0, 1000);
}

export function effectiveSeatCreditAllowance(input: {
  readonly seats: number;
  readonly creditsPerSeat: number;
  readonly gracePerSeat: number;
  readonly includedWithheld: number;
  readonly graceWithheld: number;
}): { readonly included: number; readonly grace: number } {
  const res = billing_effective_seat_allowance(
    clampInt(input.seats, 1, 99),
    clampInt(input.creditsPerSeat, 1, 20_000),
    clampInt(input.gracePerSeat, 0, 20_000),
    clampInt(input.includedWithheld, 0, 2_000_000),
    clampInt(input.graceWithheld, 0, 2_000_000),
  );
  return { included: res.included, grace: res.grace };
}

export function prorateSeatCreditChange(input: {
  readonly oldSeats: number;
  readonly newSeats: number;
  readonly remainingPermille: number;
  readonly priorIncludedWithheld: number;
  readonly priorGraceWithheld: number;
  readonly creditsPerSeat: number;
  readonly gracePerSeat: number;
}): {
  readonly nextIncludedWithheld: number;
  readonly nextGraceWithheld: number;
  readonly addedIncluded: number;
  readonly addedGrace: number;
} {
  const res = billing_prorate_seat_change(
    clampInt(input.oldSeats, 1, 99),
    clampInt(input.newSeats, 1, 99),
    clampInt(input.remainingPermille, 0, 1000),
    clampInt(input.priorIncludedWithheld, 0, 2_000_000),
    clampInt(input.priorGraceWithheld, 0, 2_000_000),
    clampInt(input.creditsPerSeat, 1, 20_000),
    clampInt(input.gracePerSeat, 0, 20_000),
  );
  return {
    nextIncludedWithheld: res.next_included_withheld,
    nextGraceWithheld: res.next_grace_withheld,
    addedIncluded: res.added_included,
    addedGrace: res.added_grace,
  };
}
