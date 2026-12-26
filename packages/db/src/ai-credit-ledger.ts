import type { QueryResultRow } from "pg";
import { spaceBilling, type AiCreditAllowance, type BillingPlan, type SpaceBillingPolicy } from "@xmatrix/billing";
import {
  aiDualPoolSnapshot,
  planAiDualPoolFinalize,
  planAiDualPoolReserve,
  type AiCreditOutcome,
  type AiCreditPool,
  type DocAiLedger,
} from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import {
  BillingControlError,
  billingWritableSpacePlacements,
  commitBillingMutation,
  PERIOD_BOUNDED_PROVIDERS,
  PERIOD_BOUNDED_PROVIDERS_SQL,
} from "./billing-control.js";
import { commandDigest } from "./command-digest.js";
import { commandFields } from "./command-fields.js";
import type { WritableSpacePlacements } from "./placement.js";
import { execQuery, queryOne } from "./space-members.js";

const { text } = commandFields((field) =>
  new BillingControlError("invalid_ai_credit_request", 400, `${field} is invalid`),
);

export type AiCreditTier = "auto" | "select";
export type AiReservationOutcome = AiCreditOutcome;
export type AiCreditPackKind = "monthly" | "permanent";

export interface AiCreditReserveInput {
  readonly requestId: string;
  readonly commandId: string;
  readonly spaceId: string;
  readonly ownerUserId: string;
  readonly actorUserId: string;
  readonly tier: AiCreditTier;
  readonly reserveCredits: number;
  readonly maxTaskCapCredits: number;
  /** A default budget may use the remaining balance under the ledger lock. */
  readonly allowPartial?: boolean;
  readonly now?: string;
}

export interface AiCreditReserveResult {
  readonly reservationId: string;
  /** A replay cannot authorize another inference or tool run. */
  readonly replayed?: true;
  readonly plan: BillingPlan;
  readonly tier: AiCreditTier;
  readonly pool: AiCreditPool;
  readonly reservedCredits: number;
  readonly remainingCredits: number;
}

export interface AiCreditFinalizeInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly reservationId: string;
  readonly actualCreditsCharged: number;
  readonly outcome: AiReservationOutcome;
  readonly now?: string;
}

export interface AiCreditFinalizeResult {
  readonly settledCredits: number;
  readonly refundedCredits: number;
  readonly remainingCredits: number;
  readonly replayed: boolean;
}

/** Shared Track B <-> Track C contract for dual-pool AI credit reservations and settlement. */
export type { DocAiLedger };

export interface SpaceAiCreditsSummary {
  readonly periodStart: string;
  readonly resetsOn: string;
  readonly plan: BillingPlan;
  readonly defaultTaskCapCredits: number;
  readonly standard: {
    readonly included: number;
    readonly used: number;
    readonly remaining: number;
  };
  readonly select: {
    readonly included: number;
    readonly used: number;
    readonly remaining: number;
  };
  readonly sharedPacks: {
    readonly monthlyBalance: number;
    readonly monthlyUsed: number;
    readonly permanentBalance: number;
    readonly permanentUsed: number;
    readonly monthlyPackCredits: number;
    readonly monthlyPackPriceCents: number;
    readonly permanentPackCredits: number;
    readonly permanentPackPriceCents: number;
  };
  readonly trial: {
    readonly limit: number;
    readonly used: number;
    readonly remaining: number;
    readonly scope: "account_lifetime";
  };
}

export interface AiCreditPackPayment {
  readonly purchaseId: string;
  readonly spaceId: string;
  readonly ownerUserId: string;
  readonly sessionId: string;
  readonly packKind: AiCreditPackKind;
  readonly amountCents: number;
  readonly currency: string;
}

const DEFAULT_AI_ALLOWANCE: AiCreditAllowance = {
  businessStandardPerSeat: 1_500,
  businessSelectPerSeat: 500,
  trialLifetimeCredits: 50,
  monthlyPackCredits: 1_000,
  monthlyPackPriceCents: 1_000,
  permanentPackCredits: 1_000,
  permanentPackPriceCents: 1_300,
  defaultTaskCapCredits: 250,
};

function utcMonthWindow(nowMs: number): { periodStart: string; resetsOn: string } {
  const date = new Date(nowMs);
  const periodStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const resetsOn = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return { periodStart, resetsOn };
}

function parseNowIso(now?: string): { iso: string; ms: number } {
  if (now !== undefined) {
    const ms = Date.parse(now);
    if (!Number.isFinite(ms)) {
      throw new BillingControlError("invalid_ai_credit_request", 400, "now is invalid");
    }
    return { iso: new Date(ms).toISOString(), ms };
  }
  const ms = Date.now();
  return { iso: new Date(ms).toISOString(), ms };
}

function resolveEntitledPlan(
  subscription: QueryResultRow | undefined,
  nowMs: number,
): { plan: BillingPlan; seats: number; graceReadOnly: boolean } {
  if (!subscription) return { plan: "free", seats: 1, graceReadOnly: false };
  const periodBounded = PERIOD_BOUNDED_PROVIDERS.includes(String(subscription.billing_provider));
  const periodEndMs = subscription.current_period_end
    ? new Date(subscription.current_period_end as string | Date).getTime()
    : 0;
  if (periodBounded && (!subscription.current_period_end || periodEndMs <= nowMs)) {
    return { plan: "free", seats: 1, graceReadOnly: false };
  }
  const graceUntilMs = subscription.grace_until
    ? new Date(subscription.grace_until as string | Date).getTime()
    : 0;
  const graceReadOnly = subscription.status === "past_due" && graceUntilMs > nowMs;
  const entitled = subscription.status === "active" || subscription.status === "trialing" || graceReadOnly;
  if (!entitled) return { plan: "free", seats: 1, graceReadOnly: false };
  const plan: BillingPlan = subscription.plan === "business" ? "business" : "pro";
  return {
    plan,
    seats: Math.max(1, Math.min(99, Number(subscription.seat_quantity ?? 1))),
    graceReadOnly,
  };
}

/** Read the current dual-pool AI Credits summary inside an existing billing transaction. */
export async function readSpaceAiCreditsSummary(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly ownerUserId: string;
    readonly plan: BillingPlan;
    readonly seatQuantity: number;
    readonly nowMs: number;
    readonly allowance?: AiCreditAllowance;
  },
): Promise<SpaceAiCreditsSummary> {
  const allowance = input.allowance ?? spaceBilling.aiCredits ?? DEFAULT_AI_ALLOWANCE;
  const { periodStart, resetsOn } = utcMonthWindow(input.nowMs);
  const [spaceRow, trialRow] = await Promise.all([
    queryOne(tx, "ai_credits_space_state_read_v1",
      `SELECT period_start::text AS period_start,standard_used,select_used,
          monthly_pack_balance,monthly_pack_used,permanent_pack_balance,permanent_pack_used
        FROM data.space_ai_credit_state WHERE space_id = $1 LIMIT 1`,
      [input.spaceId]),
    queryOne(tx, "ai_credits_trial_state_read_v1",
      `SELECT trial_limit,credits_used FROM data.account_ai_trial_state
        WHERE owner_user_id = $1 LIMIT 1`,
      [input.ownerUserId]),
  ]);
  const snap = aiDualPoolSnapshot({
    isBusiness: input.plan === "business",
    seats: Math.max(1, input.seatQuantity),
    standardPerSeat: allowance.businessStandardPerSeat,
    selectPerSeat: allowance.businessSelectPerSeat,
    storedPeriodStart: spaceRow?.period_start ? String(spaceRow.period_start) : null,
    currentPeriodStart: periodStart,
    storedStandardUsed: Number(spaceRow?.standard_used ?? 0),
    storedSelectUsed: Number(spaceRow?.select_used ?? 0),
    storedMonthlyPackBalance: Number(spaceRow?.monthly_pack_balance ?? 0),
    storedMonthlyPackUsed: Number(spaceRow?.monthly_pack_used ?? 0),
    permanentPackBalance: Number(spaceRow?.permanent_pack_balance ?? 0),
    storedPermanentPackUsed: Number(spaceRow?.permanent_pack_used ?? 0),
    trialLimit: trialRow ? Number(trialRow.trial_limit) : allowance.trialLifetimeCredits,
    trialUsed: Number(trialRow?.credits_used ?? 0),
  });
  return {
    periodStart,
    resetsOn,
    plan: input.plan,
    defaultTaskCapCredits: allowance.defaultTaskCapCredits,
    standard: {
      included: snap.standardIncluded,
      used: snap.standardUsed,
      remaining: snap.standardRemaining,
    },
    select: {
      included: snap.selectIncluded,
      used: snap.selectUsed,
      remaining: snap.selectRemaining,
    },
    sharedPacks: {
      monthlyBalance: snap.monthlyPackBalance,
      monthlyUsed: snap.monthlyPackUsed,
      permanentBalance: snap.permanentPackBalance,
      permanentUsed: snap.permanentPackUsed,
      monthlyPackCredits: allowance.monthlyPackCredits,
      monthlyPackPriceCents: allowance.monthlyPackPriceCents,
      permanentPackCredits: allowance.permanentPackCredits,
      permanentPackPriceCents: allowance.permanentPackPriceCents,
    },
    trial: {
      limit: snap.trialLimit,
      used: snap.trialUsed,
      remaining: snap.trialRemaining,
      scope: "account_lifetime",
    },
  };
}

function computeAvailableForTier(summary: SpaceAiCreditsSummary, tier: AiCreditTier): number {
  if (summary.plan !== "business") {
    return tier === "auto" ? summary.trial.remaining : 0;
  }
  const includedRemaining = tier === "select" ? summary.select.remaining : summary.standard.remaining;
  return includedRemaining + summary.sharedPacks.monthlyBalance + summary.sharedPacks.permanentBalance;
}

function openUncachedAiBillingSpaces(
  database: AuthorityDatabase,
  shardId: string,
  subject: string,
): WritableSpacePlacements {
  if (database.cacheMode !== "disabled") {
    throw new BillingControlError("cached_authority_forbidden", 500, `${subject} requires uncached PostgreSQL`);
  }
  text(shardId, "shardId");
  return billingWritableSpacePlacements(database);
}

/** Single-database PostgreSQL implementation of `DocAiLedger` backed by formally verified dual-pool algebra. */
export class PostgresAiCreditLedger implements DocAiLedger {
  private readonly spaces: WritableSpacePlacements;

  constructor(
    database: AuthorityDatabase,
    shardId: string,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    this.spaces = openUncachedAiBillingSpaces(database, shardId, "AI credit ledger");
  }

  private allowance(): AiCreditAllowance {
    return this.billing.aiCredits ?? DEFAULT_AI_ALLOWANCE;
  }

  async reserve(input: AiCreditReserveInput): Promise<AiCreditReserveResult> {
    const requestId = text(input.requestId, "requestId", 200);
    const commandId = text(input.commandId, "commandId");
    const spaceId = text(input.spaceId, "spaceId");
    const requestedOwnerUserId = text(input.ownerUserId, "ownerUserId");
    const actorUserId = text(input.actorUserId, "actorUserId");
    if (input.tier !== "auto" && input.tier !== "select") {
      throw new BillingControlError("invalid_ai_credit_request", 400, "tier must be auto or select");
    }
    if (!Number.isSafeInteger(input.maxTaskCapCredits) || input.maxTaskCapCredits < 1 || input.maxTaskCapCredits > 1_000_000) {
      throw new BillingControlError("invalid_ai_credit_request", 400, "maxTaskCapCredits must be between 1 and 1000000");
    }
    if (!Number.isSafeInteger(input.reserveCredits) || input.reserveCredits < 1 || input.reserveCredits > input.maxTaskCapCredits) {
      throw new BillingControlError("invalid_ai_credit_request", 400, "reserveCredits must be between 1 and maxTaskCapCredits");
    }
    const { iso: nowIso, ms: nowMs } = parseNowIso(input.now);
    const { periodStart } = utcMonthWindow(nowMs);
    const allowance = this.allowance();

    return this.spaces.transaction(requestId, "billing.ai-credits.reserve", spaceId, async (tx) => {
      const spaceRow = await queryOne<QueryResultRow & { owner_user_id: string }>(
        tx, "ai_reserve_space_lock_v1",
        "SELECT space_id, owner_user_id FROM data.spaces WHERE space_id = $1 FOR UPDATE",
        [spaceId],
      );
      if (!spaceRow) {
        throw new BillingControlError("space_not_found", 404, "Space not found");
      }
      // Authoritative owner from data.spaces prevents spoofing trial balances across accounts.
      const ownerUserId = String(spaceRow.owner_user_id || requestedOwnerUserId);

      // Idempotent replay on (space_id, command_id).
      const existing = await queryOne(
        tx, "ai_reserve_idempotency_v2",
        `SELECT reservation_id,actor_user_id,plan,tier,pool,reserved_credits,max_task_cap_credits
          FROM data.space_ai_credit_reservations
          WHERE space_id = $1 AND command_id = $2 LIMIT 1`,
        [spaceId, commandId],
      );
      if (existing) {
        if (
          existing.actor_user_id !== actorUserId ||
          existing.tier !== input.tier ||
          (Number(existing.reserved_credits) !== input.reserveCredits &&
            !(input.allowPartial && Number(existing.reserved_credits) < input.reserveCredits)) ||
          Number(existing.max_task_cap_credits) !== input.maxTaskCapCredits
        ) {
          throw new BillingControlError("idempotency_conflict", 409, "command id was reused with different AI credit parameters");
        }
        const subRow = await queryOne(tx, "ai_reserve_replay_sub_v2",
          "SELECT COALESCE(plan_tier, plan) AS plan,status,seat_quantity,billing_provider,current_period_end,grace_until FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1",
          [spaceId]);
        const entitled = resolveEntitledPlan(subRow, nowMs);
        const currentSummary = await readSpaceAiCreditsSummary(tx, {
          spaceId, ownerUserId, plan: entitled.plan, seatQuantity: entitled.seats, nowMs, allowance,
        });
        return {
          reservationId: String(existing.reservation_id),
          replayed: true,
          plan: String(existing.plan) as BillingPlan,
          tier: String(existing.tier) as AiCreditTier,
          pool: String(existing.pool) as AiCreditPool,
          reservedCredits: Number(existing.reserved_credits),
          remainingCredits: computeAvailableForTier(currentSummary, input.tier),
        };
      }

      const subRow = await queryOne(
        tx, "ai_reserve_subscription_lock_v2",
        `SELECT COALESCE(plan_tier, plan) AS plan,status,seat_quantity,billing_provider,current_period_end,grace_until
          FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE`,
        [spaceId],
      );
      const entitled = resolveEntitledPlan(subRow, nowMs);
      if (entitled.graceReadOnly) {
        throw new BillingControlError(
          "billing_grace_read_only", 402, "This Space is read-only while a past-due payment is being resolved",
        );
      }

      let trialLimit = allowance.trialLifetimeCredits;
      let trialUsed = 0;
      let storedPeriodStart: string | null = null;
      let storedStandardUsed = 0;
      let storedSelectUsed = 0;
      let storedMonthlyPackBalance = 0;
      let storedMonthlyPackUsed = 0;
      let permanentPackBalance = 0;
      let storedPermanentPackUsed = 0;

      if (entitled.plan !== "business") {
        // Different Spaces can share an owner. Create the row before locking so
        // concurrent first turns cannot both observe an unused lifetime grant.
        await execQuery(tx, "ai_reserve_trial_init_v1",
          `INSERT INTO data.account_ai_trial_state
            (owner_user_id, trial_limit, credits_used, version, created_at, updated_at)
            VALUES ($1, $2, 0, 1, $3, $3) ON CONFLICT (owner_user_id) DO NOTHING`,
          [ownerUserId, trialLimit, nowIso]);
        const trialRow = await queryOne(
          tx, "ai_reserve_trial_lock_v1",
          "SELECT trial_limit, credits_used FROM data.account_ai_trial_state WHERE owner_user_id = $1 FOR UPDATE",
          [ownerUserId],
        );
        if (trialRow) {
          trialLimit = Number(trialRow.trial_limit);
          trialUsed = Number(trialRow.credits_used);
        }
      } else {
        const stateRow = await queryOne(
          tx, "ai_reserve_space_state_lock_v1",
          `SELECT period_start::text AS period_start,standard_used,select_used,
              monthly_pack_balance,monthly_pack_used,permanent_pack_balance,permanent_pack_used
            FROM data.space_ai_credit_state WHERE space_id = $1 FOR UPDATE`,
          [spaceId],
        );
        if (stateRow) {
          storedPeriodStart = String(stateRow.period_start);
          storedStandardUsed = Number(stateRow.standard_used);
          storedSelectUsed = Number(stateRow.select_used);
          storedMonthlyPackBalance = Number(stateRow.monthly_pack_balance);
          storedMonthlyPackUsed = Number(stateRow.monthly_pack_used);
          permanentPackBalance = Number(stateRow.permanent_pack_balance);
          storedPermanentPackUsed = Number(stateRow.permanent_pack_used);
        }
      }

      const snap = aiDualPoolSnapshot({
        isBusiness: entitled.plan === "business",
        seats: entitled.seats,
        standardPerSeat: allowance.businessStandardPerSeat,
        selectPerSeat: allowance.businessSelectPerSeat,
        storedPeriodStart,
        currentPeriodStart: periodStart,
        storedStandardUsed,
        storedSelectUsed,
        storedMonthlyPackBalance,
        storedMonthlyPackUsed,
        permanentPackBalance,
        storedPermanentPackUsed,
        trialLimit,
        trialUsed,
      });

      const includedRemaining = input.tier === "select" ? snap.selectRemaining : snap.standardRemaining;
      const planFor = (reserveCredits: number) => planAiDualPoolReserve({
        isBusiness: entitled.plan === "business",
        tier: input.tier,
        reserveCredits,
        maxTaskCap: input.maxTaskCapCredits,
        trialRemaining: snap.trialRemaining,
        includedRemaining,
        monthlyPackRemaining: snap.monthlyPackBalance,
        permanentPackRemaining: snap.permanentPackBalance,
      });

      // The verified planner returns the available balance on a shortage.
      // Reuse its waterfall under the same lock without changing explicit budgets.
      const initial = planFor(input.reserveCredits);
      const reservedCredits = input.allowPartial && !initial.allowed && initial.remainingAfter > 0
        && initial.remainingAfter < input.reserveCredits
        ? initial.remainingAfter
        : input.reserveCredits;
      const plan = reservedCredits === input.reserveCredits ? initial : planFor(reservedCredits);
      if (!plan.allowed) {
        const code = plan.rejectCode ?? "ai_credits_exhausted";
        const message = code === "ai_business_required"
          ? "Select tier AI credits require an active Business plan"
          : code === "ai_trial_exhausted"
            ? "Your one-time Built-in AI trial credits are exhausted; upgrade to Business to continue"
            : "Insufficient AI credits for this Space; buy an AI credit pack or wait for next month's reset";
        throw new BillingControlError(code, 402, message, false, {
          plan: entitled.plan,
          tier: input.tier,
          requiredCredits: input.reserveCredits,
          remainingCredits: plan.remainingAfter,
        });
      }

      if (entitled.plan !== "business") {
        await execQuery(
          tx, "ai_reserve_trial_debit_v1",
          `UPDATE data.account_ai_trial_state
            SET credits_used = credits_used + $2, version = version + 1,
              updated_at = GREATEST($3, created_at)
            WHERE owner_user_id = $1`,
          [ownerUserId, plan.fromTrial, nowIso],
        );
      } else {
        const nextStandardUsed = snap.standardUsed + (input.tier === "auto" ? plan.fromIncluded : 0);
        const nextSelectUsed = snap.selectUsed + (input.tier === "select" ? plan.fromIncluded : 0);
        const nextMonthlyBalance = snap.monthlyPackBalance - plan.fromMonthlyPack;
        const nextMonthlyUsed = snap.monthlyPackUsed + plan.fromMonthlyPack;
        const nextPermanentBalance = snap.permanentPackBalance - plan.fromPermanentPack;
        const nextPermanentUsed = snap.permanentPackUsed + plan.fromPermanentPack;
        await execQuery(
          tx, "ai_reserve_space_state_upsert_v1",
          `INSERT INTO data.space_ai_credit_state
            (space_id, period_start, standard_used, select_used,
             monthly_pack_balance, monthly_pack_used,
             permanent_pack_balance, permanent_pack_used,
             version, created_at, updated_at)
            VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, 1, $9, $9)
            ON CONFLICT (space_id) DO UPDATE SET
              period_start = EXCLUDED.period_start,
              standard_used = EXCLUDED.standard_used,
              select_used = EXCLUDED.select_used,
              monthly_pack_balance = EXCLUDED.monthly_pack_balance,
              monthly_pack_used = EXCLUDED.monthly_pack_used,
              permanent_pack_balance = EXCLUDED.permanent_pack_balance,
              permanent_pack_used = EXCLUDED.permanent_pack_used,
              version = data.space_ai_credit_state.version + 1,
              updated_at = GREATEST($9, data.space_ai_credit_state.created_at)`,
          [
            spaceId,
            periodStart,
            nextStandardUsed,
            nextSelectUsed,
            nextMonthlyBalance,
            nextMonthlyUsed,
            nextPermanentBalance,
            nextPermanentUsed,
            nowIso,
          ],
        );
      }

      const reservationId = crypto.randomUUID();
      await execQuery(
        tx, "ai_reserve_insert_v1",
        `INSERT INTO data.space_ai_credit_reservations
          (reservation_id, space_id, command_id, request_id, owner_user_id, actor_user_id,
           plan, tier, pool, period_start, reserved_credits, max_task_cap_credits,
           from_trial, from_included, from_monthly_pack, from_permanent_pack,
           status, outcome, settled_credits, refunded_credits, expired_forfeited_refund,
           created_at, settled_at, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11,$12,$13,$14,$15,$16,'reserved',NULL,NULL,NULL,0,$17,NULL,$17)`,
        [
          reservationId,
          spaceId,
          commandId,
          requestId,
          ownerUserId,
          actorUserId,
          entitled.plan,
          input.tier,
          plan.pool,
          periodStart,
          reservedCredits,
          input.maxTaskCapCredits,
          plan.fromTrial,
          plan.fromIncluded,
          plan.fromMonthlyPack,
          plan.fromPermanentPack,
          nowIso,
        ],
      );

      return {
        reservationId,
        plan: entitled.plan,
        tier: input.tier,
        pool: plan.pool,
        reservedCredits,
        remainingCredits: plan.remainingAfter,
      };
    });
  }

  async finalize(input: AiCreditFinalizeInput): Promise<AiCreditFinalizeResult> {
    const requestId = text(input.requestId, "requestId", 200);
    const spaceId = text(input.spaceId, "spaceId");
    const reservationId = text(input.reservationId, "reservationId");
    if (
      input.outcome !== "completed" &&
      input.outcome !== "failed_refundable" &&
      input.outcome !== "aborted_ambiguous"
    ) {
      throw new BillingControlError("invalid_ai_credit_request", 400, "outcome is invalid");
    }
    if (!Number.isSafeInteger(input.actualCreditsCharged) || input.actualCreditsCharged < 0 || input.actualCreditsCharged > 100_000_000) {
      throw new BillingControlError("invalid_ai_credit_request", 400, "actualCreditsCharged must be a non-negative integer");
    }
    const { iso: nowIso, ms: nowMs } = parseNowIso(input.now);
    const { periodStart: currentPeriodStart } = utcMonthWindow(nowMs);
    const allowance = this.allowance();

    return this.spaces.transaction(requestId, "billing.ai-credits.finalize", spaceId, async (tx) => {
      await queryOne(tx, "ai_finalize_space_lock_v1",
        "SELECT space_id FROM data.spaces WHERE space_id = $1 FOR UPDATE", [spaceId]);
      const row = await queryOne(
        tx, "ai_finalize_reservation_lock_v1",
        `SELECT reservation_id, owner_user_id, plan, tier, period_start::text AS period_start,
            reserved_credits, from_trial, from_included, from_monthly_pack, from_permanent_pack,
            status, settled_credits, refunded_credits
          FROM data.space_ai_credit_reservations
          WHERE space_id = $1 AND reservation_id = $2 FOR UPDATE`,
        [spaceId, reservationId],
      );
      if (!row) {
        throw new BillingControlError("ai_reservation_not_found", 404, "AI credit reservation not found");
      }

      const ownerUserId = String(row.owner_user_id);
      const tier = String(row.tier) as AiCreditTier;
      const subRow = await queryOne(tx, "ai_finalize_sub_read_v2",
        "SELECT COALESCE(plan_tier, plan) AS plan,status,seat_quantity,billing_provider,current_period_end,grace_until FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1",
        [spaceId]);
      const entitled = resolveEntitledPlan(subRow, nowMs);

      if (row.status === "settled") {
        const currentSummary = await readSpaceAiCreditsSummary(tx, {
          spaceId, ownerUserId, plan: entitled.plan, seatQuantity: entitled.seats, nowMs, allowance,
        });
        return {
          settledCredits: Number(row.settled_credits ?? 0),
          refundedCredits: Number(row.refunded_credits ?? 0),
          remainingCredits: computeAvailableForTier(currentSummary, tier),
          replayed: true,
        };
      }

      const sameUtcMonth = String(row.period_start).slice(0, 10) === currentPeriodStart;
      const plan = planAiDualPoolFinalize({
        fromTrial: Number(row.from_trial),
        fromIncluded: Number(row.from_included),
        fromMonthlyPack: Number(row.from_monthly_pack),
        fromPermanentPack: Number(row.from_permanent_pack),
        actualCreditsCharged: input.actualCreditsCharged,
        outcome: input.outcome,
        sameUtcMonth,
      });

      if (plan.refundToTrial > 0) {
        await execQuery(
          tx, "ai_finalize_trial_refund_v1",
          `UPDATE data.account_ai_trial_state
            SET credits_used = GREATEST(0, credits_used - $2),
                version = version + 1,
                updated_at = GREATEST($3, created_at)
            WHERE owner_user_id = $1`,
          [ownerUserId, plan.refundToTrial, nowIso],
        );
      }

      if (plan.refundToPermanent > 0 || plan.refundToMonthlyPack > 0 || plan.refundToIncluded > 0) {
        const stateRow = await queryOne(
          tx, "ai_finalize_space_state_lock_v1",
          `SELECT period_start::text AS period_start,standard_used,select_used,
              monthly_pack_balance,monthly_pack_used,permanent_pack_balance,permanent_pack_used
            FROM data.space_ai_credit_state WHERE space_id = $1 FOR UPDATE`,
          [spaceId],
        );
        if (stateRow) {
          const snap = aiDualPoolSnapshot({
            isBusiness: true,
            seats: entitled.seats,
            standardPerSeat: allowance.businessStandardPerSeat,
            selectPerSeat: allowance.businessSelectPerSeat,
            storedPeriodStart: String(stateRow.period_start),
            currentPeriodStart,
            storedStandardUsed: Number(stateRow.standard_used),
            storedSelectUsed: Number(stateRow.select_used),
            storedMonthlyPackBalance: Number(stateRow.monthly_pack_balance),
            storedMonthlyPackUsed: Number(stateRow.monthly_pack_used),
            permanentPackBalance: Number(stateRow.permanent_pack_balance),
            storedPermanentPackUsed: Number(stateRow.permanent_pack_used),
            trialLimit: allowance.trialLifetimeCredits,
            trialUsed: 0,
          });
          const nextStandardUsed = Math.max(0, snap.standardUsed - (tier === "auto" ? plan.refundToIncluded : 0));
          const nextSelectUsed = Math.max(0, snap.selectUsed - (tier === "select" ? plan.refundToIncluded : 0));
          const nextMonthlyBalance = snap.monthlyPackBalance + plan.refundToMonthlyPack;
          const nextMonthlyUsed = Math.max(0, snap.monthlyPackUsed - plan.refundToMonthlyPack);
          const nextPermanentBalance = snap.permanentPackBalance + plan.refundToPermanent;
          const nextPermanentUsed = Math.max(0, snap.permanentPackUsed - plan.refundToPermanent);
          await execQuery(
            tx, "ai_finalize_space_state_update_v1",
            `UPDATE data.space_ai_credit_state
              SET period_start = $2::date,
                  standard_used = $3,
                  select_used = $4,
                  monthly_pack_balance = $5,
                  monthly_pack_used = $6,
                  permanent_pack_balance = $7,
                  permanent_pack_used = $8,
                  version = version + 1,
                  updated_at = GREATEST($9, created_at)
              WHERE space_id = $1`,
            [
              spaceId,
              currentPeriodStart,
              nextStandardUsed,
              nextSelectUsed,
              nextMonthlyBalance,
              nextMonthlyUsed,
              nextPermanentBalance,
              nextPermanentUsed,
              nowIso,
            ],
          );
        }
      }

      await execQuery(
        tx, "ai_finalize_reservation_update_v1",
        `UPDATE data.space_ai_credit_reservations
          SET status = 'settled',
              outcome = $3,
              settled_credits = $4,
              refunded_credits = $5,
              expired_forfeited_refund = $6,
              settled_at = $7,
              updated_at = GREATEST($7, created_at)
          WHERE space_id = $1 AND reservation_id = $2`,
        [
          spaceId,
          reservationId,
          input.outcome,
          plan.settledCredits,
          plan.refundedCredits,
          plan.expiredForfeitedRefund,
          nowIso,
        ],
      );

      const updatedSummary = await readSpaceAiCreditsSummary(tx, {
        spaceId, ownerUserId, plan: entitled.plan, seatQuantity: entitled.seats, nowMs, allowance,
      });
      return {
        settledCredits: plan.settledCredits,
        refundedCredits: plan.refundedCredits,
        remainingCredits: computeAvailableForTier(updatedSummary, tier),
        replayed: false,
      };
    });
  }
}

/** Space-owned AI credit pack purchases ($10/1k monthly reset & $13/1k permanent) for active Business Spaces. */
export class PostgresAiCreditPackRepository {
  private readonly spaces: WritableSpacePlacements;

  constructor(
    database: AuthorityDatabase,
    shardId: string,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    this.spaces = openUncachedAiBillingSpaces(database, shardId, "AI credit pack purchases");
  }

  private packSpec(kind: AiCreditPackKind): { credits: number; amountCents: number } {
    const allowance = this.billing.aiCredits;
    if (!allowance) {
      throw new BillingControlError("ai_credits_unavailable", 404, "AI credit packs are unavailable");
    }
    if (kind === "monthly") {
      return { credits: allowance.monthlyPackCredits, amountCents: allowance.monthlyPackPriceCents };
    }
    return { credits: allowance.permanentPackCredits, amountCents: allowance.permanentPackPriceCents };
  }

  async create(input: {
    requestId: string;
    commandId: string;
    spaceId: string;
    actorUserId: string;
    packKind: AiCreditPackKind;
  }) {
    const spaceId = text(input.spaceId, "spaceId");
    const owner = text(input.actorUserId, "actorUserId");
    const commandId = text(input.commandId, "commandId");
    if (input.packKind !== "monthly" && input.packKind !== "permanent") {
      throw new BillingControlError("invalid_ai_credit_purchase", 400, "packKind must be monthly or permanent");
    }
    const { credits, amountCents } = this.packSpec(input.packKind);
    return this.spaces.transaction(input.requestId, "billing.ai-credit-pack.create", spaceId, async (tx) => {
      const ownerRows = await tx.query({
        name: "ai_credit_pack_owner_lock_v1",
        text: `SELECT s.space_id FROM data.spaces s
          JOIN data.space_members m ON m.space_id = s.space_id
          WHERE s.space_id = $1 AND m.user_id = $2 AND m.role = 'owner' FOR UPDATE OF s`,
        values: [spaceId, owner],
        maxRows: 1,
      });
      if (!ownerRows[0]) {
        throw new BillingControlError("billing_owner_required", 403, "Space owner permission is required for billing");
      }
      const subscription = await tx.query({
        name: "ai_credit_pack_business_sub_v2",
        text: `SELECT space_id FROM data.space_billing_subscriptions
          WHERE space_id = $1 AND COALESCE(plan_tier, plan) = 'business' AND status IN ('active','trialing')
            AND (billing_provider NOT IN (${PERIOD_BOUNDED_PROVIDERS_SQL}) OR current_period_end > now())
          LIMIT 1`,
        values: [spaceId],
        maxRows: 1,
      });
      if (!subscription[0]) {
        throw new BillingControlError("ai_business_required", 402, "Space AI credit packs require an active Business plan");
      }
      const existing = (await tx.query({
        name: "ai_credit_pack_existing_v1",
        text: `SELECT * FROM data.space_ai_credit_pack_purchases
          WHERE space_id = $1 AND (command_id = $2 OR (status IN ('pending','created') AND expires_at > now()))
          ORDER BY (command_id = $2) DESC, created_at DESC LIMIT 1`,
        values: [spaceId, commandId],
        maxRows: 1,
      }))[0];
      if (existing) {
        if (
          existing.owner_user_id !== owner ||
          existing.pack_kind !== input.packKind ||
          existing.status === "completed" ||
          new Date(existing.expires_at as string | Date).getTime() <= Date.now()
        ) {
          throw new BillingControlError("credit_purchase_expired", 409, "Start a new AI credit pack checkout");
        }
        return existing;
      }
      const created = (await tx.query({
        name: "ai_credit_pack_create_v1",
        text: `INSERT INTO data.space_ai_credit_pack_purchases
          (purchase_id, space_id, owner_user_id, command_id, pack_kind, credits, amount_cents, currency, status, expires_at, created_at, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,'usd','pending',now() + interval '1 hour',now(),now()) RETURNING *`,
        values: [crypto.randomUUID(), spaceId, owner, commandId, input.packKind, credits, amountCents],
        maxRows: 1,
      }))[0];
      await commitBillingMutation(tx, {
        spaceId,
        commandId: `ai-credit-pack-create:${created.purchase_id}`,
        kind: "ai-credit-pack-create",
        requestDigest: await commandDigest({ spaceId, owner, commandId, packKind: input.packKind }),
        result: { purchaseId: created.purchase_id, packKind: input.packKind, credits, amountCents },
        aggregateId: String(created.purchase_id),
        now: new Date().toISOString(),
      });
      return created;
    });
  }

  async record(input: { requestId: string; spaceId: string; purchaseId: string; sessionId: string }) {
    const spaceId = text(input.spaceId, "spaceId");
    const purchaseId = text(input.purchaseId, "purchaseId");
    const sessionId = text(input.sessionId, "sessionId");
    await this.spaces.transaction(input.requestId, "billing.ai-credit-pack.record", spaceId, async (tx) => {
      const updated = await queryOne(
        tx, "ai_credit_pack_record_v2",
        `UPDATE data.space_ai_credit_pack_purchases
          SET provider_session_id = $3,
              status = CASE WHEN status = 'completed' THEN 'completed' ELSE 'created' END,
              updated_at = now()
          WHERE space_id = $1 AND purchase_id = $2
            AND (provider_session_id IS NULL OR provider_session_id = $3)
          RETURNING purchase_id`,
        [spaceId, purchaseId, sessionId],
      );
      if (!updated) {
        throw new BillingControlError("credit_purchase_conflict", 409, "AI credit pack checkout could not be recorded");
      }
    });
  }

  async settle(requestId: string, payment: AiCreditPackPayment) {
    const spaceId = text(payment.spaceId, "spaceId");
    const purchaseId = text(payment.purchaseId, "purchaseId");
    const sessionId = text(payment.sessionId, "sessionId");
    return this.spaces.transaction(requestId, "billing.ai-credit-pack.settle", spaceId, async (tx) => {
      const row = (await tx.query<QueryResultRow>({
        name: "ai_credit_pack_settlement_lock_v1",
        text: `SELECT * FROM data.space_ai_credit_pack_purchases
          WHERE space_id = $1 AND purchase_id = $2 FOR UPDATE`,
        values: [spaceId, purchaseId],
        maxRows: 1,
      }))[0];
      if (
        !row ||
        row.owner_user_id !== payment.ownerUserId ||
        row.pack_kind !== payment.packKind ||
        Number(row.amount_cents) !== payment.amountCents ||
        row.currency !== payment.currency ||
        (row.provider_session_id && row.provider_session_id !== sessionId)
      ) {
        throw new BillingControlError("credit_purchase_mismatch", 409, "Payment does not match its AI credit pack purchase");
      }
      if (row.status === "completed") return { credited: false, replayed: true };
      const { periodStart } = utcMonthWindow(Date.now());
      if (payment.packKind === "monthly") {
        await tx.query({
          name: "ai_credit_pack_monthly_add_v1",
          text: `INSERT INTO data.space_ai_credit_state AS s
            (space_id, period_start, monthly_pack_balance, created_at, updated_at)
            VALUES ($1, $2::date, $3, now(), now())
            ON CONFLICT (space_id) DO UPDATE SET
              period_start = GREATEST(s.period_start, EXCLUDED.period_start),
              standard_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.standard_used END,
              select_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.select_used END,
              monthly_pack_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.monthly_pack_used END,
              permanent_pack_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.permanent_pack_used END,
              monthly_pack_balance = CASE WHEN s.period_start < EXCLUDED.period_start THEN EXCLUDED.monthly_pack_balance ELSE s.monthly_pack_balance + EXCLUDED.monthly_pack_balance END,
              version = s.version + 1,
              updated_at = now()`,
          values: [spaceId, periodStart, row.credits],
          maxRows: 0,
        });
      } else {
        await tx.query({
          name: "ai_credit_pack_permanent_add_v1",
          text: `INSERT INTO data.space_ai_credit_state AS s
            (space_id, period_start, permanent_pack_balance, created_at, updated_at)
            VALUES ($1, $2::date, $3, now(), now())
            ON CONFLICT (space_id) DO UPDATE SET
              permanent_pack_balance = s.permanent_pack_balance + EXCLUDED.permanent_pack_balance,
              version = s.version + 1,
              updated_at = now()`,
          values: [spaceId, periodStart, row.credits],
          maxRows: 0,
        });
      }
      await tx.query({
        name: "ai_credit_pack_settled_v1",
        text: `UPDATE data.space_ai_credit_pack_purchases
          SET status = 'completed', provider_session_id = $3, updated_at = now()
          WHERE space_id = $1 AND purchase_id = $2`,
        values: [spaceId, purchaseId, sessionId],
        maxRows: 0,
      });
      const result = { credited: true, packKind: payment.packKind, credits: Number(row.credits) };
      await commitBillingMutation(tx, {
        spaceId,
        commandId: `ai-credit-pack-paid:${purchaseId}`,
        kind: "ai-credit-pack-paid",
        requestDigest: await commandDigest(payment),
        result: { ...result, purchaseId },
        aggregateId: purchaseId,
        now: new Date().toISOString(),
      });
      return result;
    });
  }
}
