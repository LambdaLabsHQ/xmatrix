/**
 * How many Channel coordinator passes may use one PostgreSQL shard at once.
 */
import {
  admissionRetryDelayMs as mbtAdmissionRetryDelayMs,
  admissionStripe as mbtAdmissionStripe,
  backgroundAdmissionAcquire,
  backgroundAdmissionBudget as mbtBackgroundAdmissionBudget,
  type MbtBackgroundPermitHolder,
} from "#mbt/runtime_policies";

export type BackgroundLane = "interactive" | "maintenance";

export type BackgroundAdmissionDecision =
  | { granted: true }
  | { granted: false; retryAfterMs: number };

export type BackgroundAdmissionBudget = {
  /** Stripes per shard. */
  stripes: number;
  /** Concurrent passes one stripe admits in either lane. */
  stripeLimit: number;
  /** Of those, how many may be maintenance passes. */
  stripeMaintenanceLimit: number;
};

/** A permit outlives a pass's 25 s deadline, and lapses if its holder is lost. */
export const BACKGROUND_PERMIT_LEASE_MS = 30_000;
/** Shortest pause before a refused Channel asks its stripe again. */
export const BACKGROUND_ADMISSION_MIN_RETRY_MS = 500;
/** Upper bound on a stripe's initial retry hint. */
/** @testonly */
export const BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS = 500;
/** @testonly */
export const BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS = 2_000;

export function admissionRetryDelayMs(
  retryAfterMs: number,
  consecutiveRefusals: number,
  random = Math.random(),
): number {
  return mbtAdmissionRetryDelayMs(retryAfterMs, consecutiveRefusals, random);
}

export function backgroundAdmissionBudget(env: {
  POSTGRES_BACKGROUND_PASS_LIMIT?: string;
  POSTGRES_BACKGROUND_ADMISSION_STRIPES?: string;
}): BackgroundAdmissionBudget {
  const res = mbtBackgroundAdmissionBudget(
    env.POSTGRES_BACKGROUND_PASS_LIMIT,
    env.POSTGRES_BACKGROUND_ADMISSION_STRIPES,
  );
  return {
    stripes: res.stripes,
    stripeLimit: res.stripeLimit,
    stripeMaintenanceLimit: res.stripeMaintenanceLimit,
  };
}

/** The stripe a Channel always asks: a stable hash of its id. */
export function admissionStripe(channelId: string, stripes: number): number {
  return mbtAdmissionStripe(channelId, stripes);
}

export class BackgroundAdmission {
  private holders: MbtBackgroundPermitHolder[] = [];

  constructor(
    private readonly limit: number,
    private readonly maintenanceLimit: number,
    private readonly leaseMs = BACKGROUND_PERMIT_LEASE_MS,
  ) {}

  acquire(holder: string, lane: BackgroundLane, now = Date.now()): BackgroundAdmissionDecision {
    const res = backgroundAdmissionAcquire(
      this.holders,
      this.limit,
      this.maintenanceLimit,
      this.leaseMs,
      holder,
      lane,
      now,
    );
    this.holders = res.holders;
    return res.granted
      ? { granted: true }
      : { granted: false, retryAfterMs: res.retryAfterMs };
  }

  release(holder: string): void {
    this.holders = this.holders.filter((entry) => entry.holder !== holder);
  }
}
