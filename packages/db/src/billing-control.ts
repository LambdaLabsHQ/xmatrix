import { commitSpaceOutboxReplay } from "./control-command.js";
import { DetailedControlError, defineControlError } from "./control-error.js";
import type { QueryResultRow } from "pg";
import { spaceBilling, type BillingPlan, type CreditAllowance, type PaidBillingPlan, type SpaceBillingPolicy } from "@xmatrix/billing";
import { readSpaceAiCreditsSummary } from "./ai-credit-ledger.js";
import {
  effectiveSeatCreditAllowance,
  freeAllowanceSnapshot,
  freeUsageAttributionSplit,
  prorateSeatCreditChange,
  utcMonthRemainingPermille,
} from "@xmatrix/protocol";
import { commandDigest as hash } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { PostgresEntitySpaceDirectory } from "./entity-directory.js";
import { WritableSpacePlacements, type SpacePlacement } from "./placement.js";
import { commandFields } from "./command-fields.js";
import { COMMAND_REPLAY_TTL_MS, readSpaceCommandReplay } from "./command-replay.js";
import { compact, optStr } from "./row-codec.js";
import { singleReadStatements } from "./single-read-statements.js";
import { execQuery, queryOne, queryRequired, queryRows } from "./space-members.js";
import { storedIso } from "./stored-values.js";


const CHECKOUT_TTL_MS = 60 * 60 * 1_000;
const WEBHOOK_TTL_MS = 35 * 24 * 60 * 60 * 1_000;
const PAST_DUE_GRACE_MS = 7 * 24 * 60 * 60 * 1_000;
const BILLABLE_SEATS_SQL = `SELECT COUNT(*) AS count FROM data.space_members
  WHERE space_id = $1 AND role IN ('owner','admin','member')`;
const SUBSCRIPTION_COLUMNS = `(space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,
  provider_price_id,plan,plan_tier,status,seat_quantity,current_period_end,cancel_at_period_end,
  grace_until,provider_event_created_at,version,created_at,updated_at,billing_provider)`;
const SUBSCRIPTION_CONFLICT_UPDATE = `ON CONFLICT (space_id) DO UPDATE SET
  billing_owner_user_id = EXCLUDED.billing_owner_user_id,
  billing_provider = EXCLUDED.billing_provider,
  provider_customer_id = EXCLUDED.provider_customer_id,
  provider_subscription_id = EXCLUDED.provider_subscription_id,
  provider_price_id = EXCLUDED.provider_price_id,
  plan = EXCLUDED.plan,
  plan_tier = EXCLUDED.plan_tier,
  status = EXCLUDED.status,
  seat_quantity = EXCLUDED.seat_quantity,current_period_end = EXCLUDED.current_period_end,
  cancel_at_period_end = EXCLUDED.cancel_at_period_end,grace_until = EXCLUDED.grace_until,
  provider_event_created_at = EXCLUDED.provider_event_created_at,
  version = data.space_billing_subscriptions.version + 1,
  updated_at = EXCLUDED.updated_at`;

const STRIPE_SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "incomplete", "incomplete_expired",
  "unpaid", "canceled", "paused"] as const;

/** Who charges for a Space: Stripe on the web, or the app store a native app bought through. */
export type BillingProvider = "stripe" | "apple" | "google";
/** Store-managed providers bound their entitlement by the store's period end. */
const STORE_PROVIDERS: readonly string[] = ["apple", "google"];
/** An operator's complimentary Pro: it ends at its period end and never renews or charges. */
export const GRANT_PROVIDER = "grant";
/** Providers whose entitlement ends at current_period_end whatever the status says. */
export const PERIOD_BOUNDED_PROVIDERS: readonly string[] = [...STORE_PROVIDERS, GRANT_PROVIDER];
/** SQL IN-list matching `PERIOD_BOUNDED_PROVIDERS` (`'apple','google','grant'`). */
export const PERIOD_BOUNDED_PROVIDERS_SQL = PERIOD_BOUNDED_PROVIDERS.map((p) => `'${p}'`).join(",");
/** Days of Pro one grant gives. */
export const BILLING_GRANT_DAYS = 30;
/** The most seats one grant covers. */
export const BILLING_GRANT_MAX_SEATS = 10;

/** A verified provider snapshot, keyed to the Space it bills. */
export interface BillingSubscriptionFact {
  billingProvider?: BillingProvider;
  plan?: PaidBillingPlan;
  id: string;
  customerId: string;
  priceId: string;
  status: typeof STRIPE_SUBSCRIPTION_STATUSES[number];
  quantity: number;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  spaceId: string;
  billingOwnerUserId: string;
  checkoutIntentId?: string;
}

export type StripeSubscriptionFact = BillingSubscriptionFact & { billingProvider?: "stripe" };

export const BillingControlError = defineControlError("BillingControlError", DetailedControlError);

const { text } = commandFields((field) =>
  new BillingControlError("invalid_billing_request", 400, `${field} is invalid`));

function replay(
  tx: DatabaseTransaction, spaceId: string, commandId: string, kind: string, requestDigest: string,
): Promise<Record<string, unknown> | null> {
  return readSpaceCommandReplay(tx, "billing_idempotency_read_v1",
    { spaceId, commandId, commandKind: kind, requestDigest },
    () => new BillingControlError("idempotency_conflict", 409, "command id was reused"));
}

export async function commitBillingMutation(
  tx: DatabaseTransaction,
  input: { spaceId: string; commandId: string; kind: string; requestDigest: string;
    result: Record<string, unknown>; aggregateId: string; now: string },
): Promise<void> {
  await commitSpaceOutboxReplay(tx, {
    headName: "billing_head_advance_v1",
    outboxName: "billing_outbox_v1",
    replayWriteName: "billing_idempotency_write_v1",
    spaceId: input.spaceId,
    aggregateKind: "billing",
    aggregateId: input.aggregateId,
    commandId: input.commandId,
    commandKind: input.kind,
    requestDigest: input.requestDigest,
    result: input.result,
    at: input.now,
    ttlMs: COMMAND_REPLAY_TTL_MS,
    onHeadMissing: () => new BillingControlError(
      "space_control_head_missing", 500, "Space control head is unavailable",
    ),
  });
}

/** The fields every request a Space's owner makes about its billing carries. */
function ownerRequest(input: { requestId: string; spaceId: string; actorUserId: string }) {
  return { requestId: text(input.requestId, "requestId", 200), spaceId: text(input.spaceId, "spaceId"),
    actorUserId: text(input.actorUserId, "actorUserId") };
}

async function lockBillingSpace(tx: DatabaseTransaction, spaceId: string) {
  await queryOne(tx, "billing_space_mutex_v1",
    "SELECT space_id FROM data.spaces WHERE space_id=$1 FOR UPDATE", [spaceId]);
}

async function requireOwner(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<void> {
  await queryRequired(tx, "billing_require_owner_v1",
    "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role = 'owner' LIMIT 1",
    [spaceId, userId],
    () => new BillingControlError("billing_owner_required", 403, "Space owner permission is required for billing"));
}

async function billableSeatCount(tx: DatabaseTransaction, name: string, spaceId: string): Promise<number> {
  const row = await queryOne<QueryResultRow & { count: string | number }>(tx, name, BILLABLE_SEATS_SQL, [spaceId]);
  return Number(row?.count ?? 0);
}

function subscriptionEntitled(row: QueryResultRow | undefined, now: number): boolean {
  if (PERIOD_BOUNDED_PROVIDERS.includes(String(row?.billing_provider)) && (!row?.current_period_end || new Date(row.current_period_end as string | Date).getTime() <= now)) return false;
  return row?.status === "active" || row?.status === "trialing" ||
    (row?.status === "past_due" && row.grace_until &&
      new Date(row.grace_until as Date | string).getTime() > now);
}

const FREE_ACCOUNT_MONTHLY_CREDITS = 500;

function utcMonthWindow(nowMs: number): { periodStart: string; resetsOn: string } {
  const today = new Date(nowMs);
  const periodStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const resetsOn = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return { periodStart, resetsOn };
}

async function summary(
  tx: DatabaseTransaction, spaceId: string, actorUserId: string, billingPolicy: SpaceBillingPolicy = spaceBilling,
): Promise<Record<string, unknown>> {
  const [member, subscription, usage, used, credits] = await Promise.all([
    queryOne<QueryResultRow & { role: string }>(tx, "billing_summary_member_v1",
      "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, actorUserId]),
    queryOne(tx, "billing_summary_subscription_v1",
      "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1", [spaceId]),
    queryOne(tx, "billing_summary_usage_v3",
      `SELECT s.owner_user_id, a.period_start::text AS period_start, a.credits_used
        FROM data.spaces s
        LEFT JOIN data.account_free_credit_state a ON a.owner_user_id = s.owner_user_id
        WHERE s.space_id = $1 LIMIT 1`, [spaceId]),
    billableSeatCount(tx, "billing_summary_seats_v1", spaceId),
    billingPolicy.credits ? queryOne(tx, "billing_summary_credits_v2",
      `SELECT period_start::text AS period_start,included_used,pack_used,grace_used,pack_balance,
          included_proration_withheld,grace_proration_withheld
        FROM data.space_credit_state WHERE space_id = $1 LIMIT 1`, [spaceId]) : Promise.resolve(undefined),
  ]);
  if (!member) throw new BillingControlError("forbidden", 403, "Space membership is required");
  const now = Date.now();
  const entitled = subscriptionEntitled(subscription, now);
  const subTier: PaidBillingPlan = (subscription?.plan_tier ?? subscription?.plan) === "business" ? "business" : "pro";
  const plan: BillingPlan = entitled ? subTier : "free";
  const limit = entitled ? Number(subscription!.seat_quantity) : 3;
  const { periodStart, resetsOn } = utcMonthWindow(now);
  const freeSnapshot = freeAllowanceSnapshot({
    storedPeriodStart: usage?.period_start ? String(usage.period_start) : null,
    currentPeriodStart: periodStart,
    storedUsed: Number(usage?.credits_used ?? 0),
    monthlyLimit: FREE_ACCOUNT_MONTHLY_CREDITS,
  });
  const graceReadOnly = subscription?.status === "past_due" && subscription.grace_until &&
    new Date(subscription.grace_until as Date | string).getTime() > now;
  const spaceOwnerUserId = usage?.owner_user_id ? String(usage.owner_user_id) : actorUserId;
  const aiCredits = billingPolicy.aiCredits
    ? await readSpaceAiCreditsSummary(tx, {
      spaceId,
      ownerUserId: spaceOwnerUserId,
      plan,
      seatQuantity: entitled ? Number(subscription!.seat_quantity) : 1,
      nowMs: now,
      allowance: billingPolicy.aiCredits,
    })
    : undefined;
  return compact({
    plan,
    subscription: subscription ? compact({
      billingProvider: subscription.billing_provider ?? "stripe",
      plan: subTier,
      status: subscription.status,
      seatQuantity: Number(subscription.seat_quantity),
      currentPeriodEnd: subscription.current_period_end,
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      graceUntil: subscription.grace_until || undefined,
      access: graceReadOnly ? "read_only" : "full",
    }) : null,
    seats: { used, limit },
    seatAdjustmentRequired: used > limit ? true : undefined,
    freeUsage: {
      acceptedMessages: freeSnapshot.used,
      used: freeSnapshot.used,
      limit: FREE_ACCOUNT_MONTHLY_CREDITS,
      remaining: freeSnapshot.remaining,
      periodStart,
      resetsOn,
      scope: "account",
    },
    credits: entitled && billingPolicy.credits
      ? creditSummary(billingPolicy.credits, Number(subscription!.seat_quantity), credits, now)
      : undefined,
    aiCredits,
    canManage: member.role === "owner",
  });
}

/** One author's share of an allowance: an Agent, an app, a person, or a person's paid X calls. */
export interface UsageItem {
  kind: "agent" | "app" | "user" | "x";
  /** The person, or the Agent's owner; empty for an app. */
  ownerUserId: string;
  ownerName: string;
  /** An Agent's registration name or an app's id; empty for a person. */
  name: string;
  /** The Agent's harness, so a renamed Agent still draws its vendor mark. */
  harness?: string;
  messages: number;
  pageRevisions: number;
  units: number;
}

/**
 * Who used the Space's allowance this UTC month (docs/design/agent-credits.md#who-used-it):
 * this month's Agent credits for a paid Space, or this month's Collaboration Credits
 * attributed to this Space on Free (with `otherSpacesUsed` holding the owner's
 * credits spent in other Free Spaces without exposing private Space metadata).
 */
async function itemizedUsage(tx: DatabaseTransaction, spaceId: string, meter: "credit" | "free",
  creditsWaived: boolean, accountFreeUsed = 0): Promise<{
    meter: "credit" | "free"; waived: boolean; since: string | null; otherSpacesUsed?: number; items: UsageItem[];
  }> {
  const { periodStart } = utcMonthWindow(Date.now());
  const rows = await queryRows(tx, "billing_itemized_usage_v3", `WITH ledger AS (
        SELECT author_kind AS kind,owner_user_id,author_name AS name,
          SUM(units) FILTER (WHERE write_kind='message') AS messages,
          SUM(units) FILTER (WHERE write_kind='page_revision') AS page_revisions,
          SUM(units) AS units,MIN(created_at) AS since
        FROM data.space_credit_usage
        WHERE space_id=$1 AND meter=$2 AND period_start=$3::date
        GROUP BY 1,2,3
      ), x AS (
        SELECT 'x' AS kind,actor_user_id AS owner_user_id,'' AS name,0 AS messages,0 AS page_revisions,
          SUM(COALESCE(actual_credits,reserved_credits)) AS units,NULL::timestamptz AS since
        FROM data.paid_call_receipts
        WHERE space_id=$1 AND $2='credit' AND created_at>=$3::date
        GROUP BY actor_user_id HAVING SUM(COALESCE(actual_credits,reserved_credits))>0
      ), items AS (SELECT * FROM ledger UNION ALL SELECT * FROM x)
      SELECT items.*,COALESCE(NULLIF(member.display_name,''),member.email,'') AS owner_name,
        (SELECT r.harness FROM data.space_agent_registrations r
          WHERE items.kind='agent' AND r.space_id=$1 AND r.owner_user_id=items.owner_user_id
            AND (lower(r.display_name)=lower(items.name) OR lower(r.harness)=lower(items.name))
          ORDER BY (lower(r.display_name)=lower(items.name)) DESC,r.updated_at DESC LIMIT 1) AS harness
      FROM items LEFT JOIN data.space_members member
        ON member.space_id=$1 AND member.user_id=items.owner_user_id
      ORDER BY items.units DESC,items.kind,items.name LIMIT 200`, [spaceId, meter, periodStart], 200);
  const since = rows.map((row) => row.since).filter((value) => value != null)
    .map((value) => storedIso(value)).sort()[0] ?? null;
  const items = rows.map((row) => compact({
    kind: String(row.kind) as UsageItem["kind"],
    ownerUserId: String(row.owner_user_id ?? ""),
    ownerName: String(row.owner_name ?? ""),
    name: String(row.name ?? ""),
    harness: optStr(row.harness),
    messages: Number(row.messages ?? 0),
    pageRevisions: Number(row.page_revisions ?? 0),
    units: Number(row.units ?? 0),
  }));
  const spaceItemized = items.reduce((sum, item) => sum + item.units, 0);
  const otherSpacesUsed = meter === "free"
    ? freeUsageAttributionSplit({ accountUsed: accountFreeUsed, spaceItemizedUsed: spaceItemized }).otherSpacesUsed
    : undefined;
  return compact({
    meter, waived: meter === "credit" && creditsWaived, since, otherSpacesUsed, items,
  }) as { meter: "credit" | "free"; waived: boolean; since: string | null; otherSpacesUsed?: number; items: UsageItem[] };
}

/** This month's Agent credits (docs/design/agent-credits.md). A row from an
 * earlier month has nothing used yet this month; its pack balance carries over. */
function creditSummary(allowance: CreditAllowance, seatQuantity: number, row: QueryResultRow | undefined,
  now: number): Record<string, unknown> {
  const { periodStart, resetsOn } = utcMonthWindow(now);
  const current = row?.period_start === periodStart;
  const used = (column: string) => current ? Number(row?.[column] ?? 0) : 0;
  const includedWithheld = used("included_proration_withheld");
  const graceWithheld = used("grace_proration_withheld");
  const baseIncluded = seatQuantity * allowance.perSeat;
  const effective = effectiveSeatCreditAllowance({
    seats: seatQuantity,
    creditsPerSeat: allowance.perSeat,
    gracePerSeat: allowance.gracePerSeat,
    includedWithheld,
    graceWithheld,
  });
  const included = effective.included;
  const grace = effective.grace;
  const packBalance = Number(row?.pack_balance ?? 0);
  return {
    periodStart, resetsOn, included, includedUsed: used("included_used"),
    packBalance, packUsed: used("pack_used"), grace, graceUsed: used("grace_used"),
    paused: used("included_used") >= included && packBalance === 0 && used("grace_used") >= grace,
    packCredits: allowance.packCredits,
    ...(includedWithheld > 0 ? { baseIncluded, includedProrationWithheld: includedWithheld } : {}),
  };
}

export function billingWritableSpacePlacements(database: AuthorityDatabase): WritableSpacePlacements {
  return new WritableSpacePlacements(
    database,
    () => new BillingControlError("space_placement_unavailable", 503, "Space placement is unavailable", true),
    () => new BillingControlError("space_not_found", 404, "Space not found"),
  );
}

export class PostgresBillingRepository {
  private readonly spaces: WritableSpacePlacements;
  private readonly entityDirectory: PostgresEntitySpaceDirectory;

  constructor(
    private readonly database: AuthorityDatabase,
    shardId: string,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    if (database.cacheMode !== "disabled") throw new BillingControlError(
      "cached_authority_forbidden", 500, "Billing authority requires uncached PostgreSQL",
    );
    text(shardId, "shardId");
    this.spaces = billingWritableSpacePlacements(database);
    this.entityDirectory = new PostgresEntitySpaceDirectory(database);
  }

  private async publishCheckoutRoute(
    requestId: string, placement: SpacePlacement, intentId: string,
  ): Promise<void> {
    const row = await this.database.transaction({
      requestId,
      operation: "billing-checkout.directory-source",
      statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (tx) => queryRequired<QueryResultRow & { route_version: string | number; updated_at: string }>(
      tx, "billing_checkout_route_source_v1",
      `SELECT head.commit_sequence AS route_version,head.updated_at
        FROM data.space_billing_checkout_intents checkout
        JOIN data.space_control_heads head ON head.space_id = checkout.space_id
        WHERE checkout.space_id = $1 AND checkout.checkout_intent_id = $2 LIMIT 1`,
      [placement.spaceId, intentId],
      () => new BillingControlError("entity_directory_source_incomplete", 503, "Billing directory source is incomplete", true),
    ));
    await this.entityDirectory.publish({
      requestId, operation: "billing-checkout.directory-publish",
    }, {
      kind: "billing-checkout", entityId: intentId, spaceId: placement.spaceId,
      shardId: placement.shardId, placementEpoch: placement.placementEpoch,
      entityVersion: 1, routeVersion: Number(row.route_version), state: "active",
      updatedAt: row.updated_at,
    });
  }

  /**
   * The Space's plan for a member. `itemize` adds who used its allowance, for
   * the Billing page; `creditsWaived` is the deployment's own operator Space,
   * whose credits are recorded but never charged.
   */
  async readSpaceBilling(input: {
    requestId: string; spaceId: string; actorUserId: string; itemize?: { creditsWaived: boolean };
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const placement = await this.spaces.resolve(requestId, "billing.read", spaceId);
    const session = this.database.openSession();
    try {
      // READ COMMITTED already takes a snapshot per SELECT. These independent
      // reads need no BEGIN/COMMIT; each retains its fence and bounded recovery.
      const tx = singleReadStatements(session, { requestId, operation: "billing.read", placement });
      const billing = await summary(tx, spaceId, actorUserId, this.billing);
      if (!input.itemize) return { billing };
      const freeUsed = Number((billing.freeUsage as { used?: number } | undefined)?.used ?? 0);
      return { billing: { ...billing,
        usage: await itemizedUsage(tx, spaceId, billing.plan !== "free" ? "credit" : "free",
          input.itemize.creditsWaived, freeUsed) } };
    } finally {
      await session.close();
    }
  }

  private assertStripeManagedProvider(billingProvider: unknown, complimentaryMessage: string): void {
    if (billingProvider === "apple") {
      throw new BillingControlError("apple_managed_subscription", 409, "Manage this subscription in the App Store");
    }
    if (billingProvider === "google") {
      throw new BillingControlError("google_play_managed_subscription", 409, "Manage this subscription in Google Play");
    }
    if (billingProvider === GRANT_PROVIDER) {
      throw new BillingControlError("complimentary_subscription", 409, complimentaryMessage);
    }
  }

  async portalReference(input: { requestId: string; spaceId: string; actorUserId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    return this.spaces.transaction(requestId, "billing.portal-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const row = await queryRequired(tx, "billing_portal_reference_v1",
        `SELECT billing_provider,provider_customer_id,provider_subscription_id
          FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1`,
        [spaceId],
        () => new BillingControlError("billing_subscription_not_found", 404, "This Space has no billing subscription"));
      this.assertStripeManagedProvider(
        row.billing_provider,
        "This Space has complimentary Pro; it ends on its own and is never charged",
      );
      return { customerId: row.provider_customer_id, subscriptionId: row.provider_subscription_id };
    });
  }

  /** Validate an owner-initiated mid-cycle seat change against the live Stripe subscription and current members. */
  async seatUpdateReference(input: {
    requestId: string; spaceId: string; actorUserId: string; seatQuantity: number;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    if (!Number.isSafeInteger(input.seatQuantity) || input.seatQuantity < 1 || input.seatQuantity > 99) {
      throw new BillingControlError("invalid_billing_request", 400, "seatQuantity must be between 1 and 99");
    }
    return this.spaces.transaction(requestId, "billing.seat-update-reference", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, actorUserId);
      const row = await queryRequired(tx, "billing_seat_update_reference_v1",
        `SELECT billing_provider,provider_customer_id,provider_subscription_id,provider_price_id,status,seat_quantity
          FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1`,
        [spaceId],
        () => new BillingControlError("billing_subscription_not_found", 404, "This Space has no billing subscription"));
      this.assertStripeManagedProvider(
        row.billing_provider,
        "Upgrade to a paid Pro subscription to adjust seats",
      );
      if (row.status !== "active" && row.status !== "trialing") throw new BillingControlError(
        "billing_subscription_inactive", 409, "Resolve the subscription status before changing seats");
      const usedSeats = await billableSeatCount(tx, "billing_seat_update_used_v1", spaceId);
      if (input.seatQuantity < usedSeats) throw new BillingControlError(
        "billing_seat_quantity_too_low", 409,
        "Choose at least as many seats as current billable members", false, { usedSeats });
      return {
        customerId: String(row.provider_customer_id),
        subscriptionId: String(row.provider_subscription_id),
        priceId: String(row.provider_price_id),
        currentSeatQuantity: Number(row.seat_quantity),
        usedSeats,
      };
    });
  }

  /** Validate an owner-initiated plan switch (e.g. Pro -> Business) on an active Stripe subscription. */
  async planUpdateReference(input: {
    requestId: string; spaceId: string; actorUserId: string; targetPlan: PaidBillingPlan;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    if (input.targetPlan !== "pro" && input.targetPlan !== "business") {
      throw new BillingControlError("invalid_billing_request", 400, "plan must be pro or business");
    }
    return this.spaces.transaction(requestId, "billing.plan-update-reference", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, actorUserId);
      const row = await queryRequired(tx, "billing_plan_update_reference_v2",
        `SELECT billing_provider,provider_customer_id,provider_subscription_id,provider_price_id,
            COALESCE(plan_tier, plan) AS plan,status,seat_quantity
          FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1`,
        [spaceId],
        () => new BillingControlError("billing_subscription_not_found", 404, "This Space has no billing subscription"));
      this.assertStripeManagedProvider(
        row.billing_provider,
        "Upgrade to a paid subscription to switch plans",
      );
      if (row.status !== "active" && row.status !== "trialing") {
        throw new BillingControlError(
          "billing_subscription_inactive", 409, "Resolve the subscription status before changing plans",
        );
      }
      return {
        customerId: String(row.provider_customer_id),
        subscriptionId: String(row.provider_subscription_id),
        priceId: String(row.provider_price_id),
        currentPlan: (row.plan === "business" ? "business" : "pro") as PaidBillingPlan,
        currentSeatQuantity: Number(row.seat_quantity),
      };
    });
  }

  async appleSubscriptionReference(input: { requestId: string; spaceId: string; actorUserId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    return this.spaces.transaction(requestId, "billing.apple-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const row = await queryOne<{ provider_subscription_id: string }>(tx, "billing_apple_reference_v1",
        "SELECT provider_subscription_id FROM data.space_billing_subscriptions WHERE space_id=$1 AND billing_provider='apple' LIMIT 1",
        [spaceId]);
      const match = /^apple:(Production|Sandbox):([0-9]{1,100})$/.exec(row?.provider_subscription_id ?? "");
      if (!match) throw new BillingControlError("apple_subscription_not_found", 404, "This Space has no App Store subscription");
      return { environment: match[1], originalTransactionId: match[2] };
    });
  }

  async checkoutReference(input: {
    requestId: string; spaceId: string; actorUserId: string; sessionId: string;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const sessionId = text(input.sessionId, "sessionId");
    return this.spaces.transaction(requestId, "billing.checkout-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const row = await queryRequired(tx, "billing_checkout_reference_v1",
        `SELECT checkout_intent_id,billing_interval,seat_quantity,expires_at,
            provider_checkout_session_id FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND billing_owner_user_id = $2
            AND provider_checkout_session_id = $3 AND status IN ('created','completed') LIMIT 1`,
        [spaceId, actorUserId, sessionId],
        () => new BillingControlError("billing_checkout_not_found", 404, "Billing checkout session is unavailable"));
      return { intent: this.intentView(row, spaceId) };
    });
  }

  async createCheckoutIntent(input: {
    requestId: string; commandId: string; spaceId: string; actorUserId: string;
    plan?: PaidBillingPlan;
    interval: "month" | "year"; priceId: string; seatQuantity: number; billingProvider?: BillingProvider;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const commandId = text(input.commandId, "commandId");
    const priceId = text(input.priceId, "priceId");
    const plan: PaidBillingPlan = input.plan ?? "pro";
    if (plan !== "pro" && plan !== "business") {
      throw new BillingControlError("invalid_billing_checkout", 400, "Billing plan is invalid");
    }
    const provider = input.billingProvider ?? "stripe";
    if (!["stripe", "apple", "google"].includes(provider) || (STORE_PROVIDERS.includes(provider) && (input.seatQuantity !== 1 || plan !== "pro"))) throw new BillingControlError("invalid_billing_checkout", 400, "Billing provider or seat quantity is invalid");
    if (!Number.isSafeInteger(input.seatQuantity) || input.seatQuantity < 1 ||
        input.seatQuantity > 99 || (input.interval !== "month" && input.interval !== "year")) {
      throw new BillingControlError("invalid_billing_checkout", 400, "Billing checkout inputs are invalid");
    }
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    const placement = await this.spaces.resolve(requestId, "billing.checkout.create", spaceId);
    const result = await this.spaces.transaction(requestId, "billing.checkout.create", placement, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, actorUserId);
      const prior = await replay(tx, spaceId, commandId, "billing-create-checkout-intent", requestDigest);
      if (prior) return prior;
      const subscription = await queryOne(tx, "billing_checkout_subscription_v1",
        "SELECT billing_provider,status,grace_until,current_period_end FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE",
        [spaceId]);
      // Complimentary Pro never blocks buying Pro: the purchase replaces it.
      const current = subscription?.billing_provider === GRANT_PROVIDER ? undefined : subscription;
      if (subscriptionEntitled(current, Date.parse(now)) || (current && !["canceled", "incomplete_expired"].includes(String(current.status)))) throw new BillingControlError(
        "billing_subscription_active", 409, "This Space already has an active Pro subscription",
      );
      const used = await billableSeatCount(tx, "billing_checkout_seats_v1", spaceId);
      if (input.seatQuantity < used || (STORE_PROVIDERS.includes(provider) && used !== 1)) throw new BillingControlError(
        "billing_seat_quantity_too_low", 409,
        "Choose at least as many seats as current billable members", false, { usedSeats: used },
      );
      await queryRows(tx, "billing_checkout_expired_cleanup_v1",
        `DELETE FROM data.space_billing_checkout_intents WHERE checkout_intent_id IN (
          SELECT checkout_intent_id FROM data.space_billing_checkout_intents
          WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`,
        [now], 100);
      const row = await queryOne(tx, "billing_checkout_active_v3",
        `SELECT billing_provider,checkout_intent_id,billing_owner_user_id,
            COALESCE(plan_tier, plan) AS plan,billing_interval,provider_price_id,
            seat_quantity,status,provider_checkout_session_id,expires_at
          FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND status IN ('pending','created') AND expires_at > $2
          ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [spaceId, now]);
      let result: Record<string, unknown>;
      let intentId: string;
      if (row) {
        if ((row.billing_provider ?? "stripe") !== provider || row.billing_owner_user_id !== actorUserId ||
            (row.plan ?? "pro") !== plan || row.billing_interval !== input.interval ||
            row.provider_price_id !== priceId || Number(row.seat_quantity) !== input.seatQuantity) {
          throw new BillingControlError(
            "billing_checkout_in_progress", 409,
            "A checkout is already in progress for this Space", false,
            { spaceId, checkoutIntentId: row.checkout_intent_id },
          );
        }
        intentId = String(row.checkout_intent_id);
        result = { intent: this.intentView(row, spaceId), reused: true };
      } else {
        intentId = crypto.randomUUID();
        const expiresAt = new Date(Date.parse(now) + CHECKOUT_TTL_MS).toISOString();
        await execQuery(tx, "billing_checkout_insert_v3",
          `INSERT INTO data.space_billing_checkout_intents
            (checkout_intent_id,space_id,billing_owner_user_id,plan,plan_tier,billing_interval,
             provider_price_id,seat_quantity,status,provider_checkout_session_id,
             created_at,expires_at,completed_at,updated_at,billing_provider)
            VALUES ($1,$2,$3,'pro',$4,$5,$6,$7,'pending',NULL,$8,$9,NULL,$8,$10)`,
          [intentId, spaceId, actorUserId, plan, input.interval, priceId,
            input.seatQuantity, now, expiresAt, provider]);
        result = { intent: { id: intentId, spaceId, plan, interval: input.interval,
          seatQuantity: input.seatQuantity, expiresAt } };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-create-checkout-intent",
        requestDigest, result, aggregateId: intentId, now });
      return result;
    });
    const intent = result.intent && typeof result.intent === "object"
      ? result.intent as Record<string, unknown> : null;
    await this.publishCheckoutRoute(requestId, placement, text(intent?.id, "intent.id"));
    return result;
  }

  async recordCheckoutSession(input: {
    requestId: string; commandId: string; intentId: string; sessionId: string;
  }) {
    const requestId = text(input.requestId, "requestId", 200);
    const commandId = text(input.commandId, "commandId");
    const intentId = text(input.intentId, "intentId");
    const sessionId = text(input.sessionId, "sessionId");
    const route = await this.entityDirectory.resolve(
      { requestId, operation: "billing.checkout.locate" }, "billing-checkout", intentId,
    );
    const located = route ? null : await this.database.transaction(
      { requestId, operation: "billing.checkout.locate-legacy" },
      (tx) => queryOne<QueryResultRow & { space_id: string }>(tx, "billing_checkout_locate_legacy_v1",
        "SELECT space_id FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 LIMIT 1", [intentId]),
    );
    const spaceId = route?.spaceId ?? located?.space_id;
    if (!spaceId) throw new BillingControlError(
      "billing_checkout_expired", 409, "Billing checkout session is no longer active",
    );
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.checkout.record", spaceId, async (tx) => {
      const prior = await replay(tx, spaceId, commandId, "billing-record-checkout-session", requestDigest);
      if (prior) return prior;
      const intent = await queryOne(tx, "billing_checkout_record_lock_v1",
        `SELECT status,expires_at,provider_checkout_session_id
          FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE`, [intentId]);
      if (!intent || new Date(intent.expires_at as Date | string).getTime() <= Date.parse(now)) {
        throw new BillingControlError(
          "billing_checkout_expired", 409, "Billing checkout session is no longer active",
        );
      }
      let result: Record<string, unknown>;
      if (intent.status === "created" && intent.provider_checkout_session_id === sessionId) {
        result = { recorded: true, replayed: true };
      } else {
        if (intent.status !== "pending") throw new BillingControlError(
          "billing_checkout_conflict", 409,
          "Billing checkout session is already bound to another attempt",
        );
        await execQuery(tx, "billing_checkout_record_v1",
          `UPDATE data.space_billing_checkout_intents SET
            provider_checkout_session_id = $2,status = 'created',updated_at = $3
            WHERE checkout_intent_id = $1`, [intentId, sessionId, now]);
        result = { recorded: true };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-record-checkout-session",
        requestDigest, result, aggregateId: intentId, now });
      return result;
    });
  }

  async abandonCheckoutIntent(input: {
    requestId: string; commandId: string; spaceId: string; actorUserId: string; intentId: string;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const commandId = text(input.commandId, "commandId");
    const intentId = text(input.intentId, "intentId");
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.checkout.abandon", spaceId, async (tx) => {
      const prior = await replay(tx, spaceId, commandId, "billing-abandon-checkout-intent", requestDigest);
      if (prior) return prior;
      await requireOwner(tx, spaceId, actorUserId);
      const intent = await queryOne(tx, "billing_checkout_abandon_lock_v1",
        `SELECT space_id,billing_owner_user_id,status
          FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE`, [intentId]);
      if (!intent || intent.space_id !== spaceId) throw new BillingControlError(
        "billing_checkout_expired", 409, "Billing checkout session is no longer active",
      );
      if (intent.billing_owner_user_id !== actorUserId) throw new BillingControlError(
        "billing_owner_required", 403, "Space owner permission is required for billing",
      );
      const active = intent.status === "pending" || intent.status === "created";
      if (active) await execQuery(tx, "billing_checkout_abandon_v1",
        `UPDATE data.space_billing_checkout_intents SET status = 'expired',
          expires_at = $2,updated_at = $2 WHERE checkout_intent_id = $1`, [intentId, now]);
      const result = active ? { abandoned: true } : { abandoned: false, replayed: true };
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-abandon-checkout-intent",
        requestDigest, result, aggregateId: intentId, now });
      return result;
    });
  }

  async applyProviderEvent(input: {
    requestId: string; commandId: string; providerEventId: string; eventType: string;
    payloadDigest: string; eventCreatedAt: string;
    subscription: BillingSubscriptionFact;
  }) {
    const requestId = text(input.requestId, "requestId", 200);
    const commandId = text(input.commandId, "commandId");
    const providerEventId = text(input.providerEventId, "providerEventId");
    const eventType = text(input.eventType, "eventType", 160);
    const payloadDigest = text(input.payloadDigest, "payloadDigest", 128);
    const eventCreatedAt = text(input.eventCreatedAt, "eventCreatedAt", 64);
    const subscription = input.subscription;
    const provider = subscription.billingProvider ?? "stripe";
    if (!["stripe", "apple", "google"].includes(provider) || (STORE_PROVIDERS.includes(provider) && !subscription.currentPeriodEnd)) throw new BillingControlError("invalid_billing_event", 400, "Invalid billing provider fact");
    const spaceId = text(subscription.spaceId, "subscription.spaceId");
    const ownerUserId = text(subscription.billingOwnerUserId, "subscription.billingOwnerUserId");
    const subscriptionId = text(subscription.id, "subscription.id");
    const customerId = text(subscription.customerId, "subscription.customerId");
    const priceId = text(subscription.priceId, "subscription.priceId");
    if (!/^[0-9a-f]{64}$/u.test(payloadDigest) || !Number.isFinite(Date.parse(eventCreatedAt)) ||
        !STRIPE_SUBSCRIPTION_STATUSES.includes(subscription.status) ||
        !Number.isSafeInteger(subscription.quantity) || subscription.quantity < 1 ||
        subscription.quantity > 99) {
      throw new BillingControlError("invalid_billing_event", 400, "Billing provider event is invalid");
    }
    if (provider === "stripe") {
      const space = await this.database.transaction(
        { requestId, operation: "billing.provider-event.locate" },
        (tx) => queryOne(tx, "billing_provider_event_space_v1",
          "SELECT space_id FROM data.spaces WHERE space_id = $1 LIMIT 1", [spaceId]),
      );
      if (!space) return { ignoredMissingSpace: true };
    }
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.provider-event.apply", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      const owners = await queryRows<QueryResultRow & { user_id: string; role: string }>(
        tx, "billing_provider_event_owner_v2",
        `SELECT user_id, role FROM data.space_members
          WHERE space_id = $1 AND (user_id = $2 OR role = 'owner') LIMIT 2`,
        [spaceId, ownerUserId], 2);
      const currentOwner = owners.find((row) => row.role === "owner");
      const matchesCurrentOwner = owners.some((row) => row.user_id === ownerUserId && row.role === "owner");
      let effectiveOwnerUserId = ownerUserId;
      if (!matchesCurrentOwner) {
        const bound = await queryOne<{ provider_subscription_id: string }>(
          tx, "billing_provider_event_existing_sub_v1",
          `SELECT provider_subscription_id FROM data.space_billing_subscriptions
            WHERE space_id = $1 AND provider_subscription_id = $2 LIMIT 1`,
          [spaceId, subscriptionId]);
        if (!bound) throw new BillingControlError(
          "invalid_billing_event", 400,
          "Billing subscription metadata is not bound to the current Space owner",
        );
        // Existing subscription lifecycle events (renewals, cancellations, past_due)
        // must continue settling even after Space ownership transfers.
        effectiveOwnerUserId = currentOwner?.user_id ?? ownerUserId;
      }
      const priorCommand = await replay(
        tx, spaceId, commandId, "billing-apply-provider-event", requestDigest,
      );
      if (priorCommand) return priorCommand;
      const receipt = await queryOne(tx, "billing_provider_event_receipt_v1",
        `SELECT payload_digest FROM data.space_billing_webhook_events
          WHERE space_id = $1 AND provider_event_id = $2 LIMIT 1`, [spaceId, providerEventId]);
      if (receipt) {
        if (receipt.payload_digest !== payloadDigest) throw new BillingControlError(
          "billing_event_replay_mismatch", 409,
          "Billing event id was replayed with different contents",
        );
        const result = { replayed: true, ...(await summary(tx, spaceId, effectiveOwnerUserId, this.billing)) };
        await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-provider-event",
          requestDigest, result, aggregateId: providerEventId, now });
        return result;
      }
      await queryRows(tx, "billing_provider_event_cleanup_v1",
        `DELETE FROM data.space_billing_webhook_events WHERE (space_id,provider_event_id) IN (
          SELECT space_id,provider_event_id FROM data.space_billing_webhook_events
          WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`, [now], 100);
      const existing = await queryOne(tx, "billing_provider_event_subscription_lock_v1",
        "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE", [spaceId]);
      const incomingCanEntitle = ["active", "trialing", "past_due"].includes(subscription.status);
      if (existing && existing.provider_subscription_id !== subscriptionId &&
          existing.billing_provider !== GRANT_PROVIDER &&
          subscriptionEntitled(existing, Date.parse(now)) && incomingCanEntitle) {
        throw new BillingControlError(
          "billing_subscription_conflict", 409,
          "This Space already has a different active billing subscription",
        );
      }
      const unrelatedTerminal = existing &&
        (existing.provider_subscription_id !== subscriptionId || (existing.billing_provider ?? "stripe") !== provider) && !incomingCanEntitle;
      const stale = unrelatedTerminal || (existing && existing.billing_provider !== GRANT_PROVIDER &&
        new Date(existing.provider_event_created_at as Date | string).getTime() > Date.parse(eventCreatedAt));
      const expiresAt = new Date(Date.parse(now) + WEBHOOK_TTL_MS).toISOString();
      await execQuery(tx, "billing_provider_event_receipt_insert_v1",
        `INSERT INTO data.space_billing_webhook_events
          (space_id,provider_event_id,event_type,payload_digest,outcome,expires_at,processed_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [spaceId, providerEventId, eventType, payloadDigest,
          stale ? "ignored_stale" : "processed", expiresAt, now]);
      let result: Record<string, unknown>;
      if (stale) {
        result = { ignoredStale: true, ...(await summary(tx, spaceId, effectiveOwnerUserId, this.billing)) };
      } else {
        // Grace is anchored to the first past_due event; later past_due snapshots keep the same end.
        const priorGrace = existing && existing.provider_subscription_id === subscriptionId &&
          existing.status === "past_due" && existing.grace_until
          ? storedIso(existing.grace_until) : null;
        const graceUntil = subscription.status !== "past_due" ? null
          : priorGrace ?? new Date(Date.parse(now) + PAST_DUE_GRACE_MS).toISOString();
        const subscriptionPlan: PaidBillingPlan = subscription.plan === "business" ? "business" : "pro";
        await execQuery(tx, "billing_provider_event_subscription_upsert_v3",
          `INSERT INTO data.space_billing_subscriptions ${SUBSCRIPTION_COLUMNS}
            VALUES ($1,$2,$3,$4,$5,'pro',$6,$7,$8,$9,$10,$11,$12,1,$13,$13,$14)
            ${SUBSCRIPTION_CONFLICT_UPDATE}`,
          [spaceId, effectiveOwnerUserId, customerId, subscriptionId, priceId, subscriptionPlan,
            subscription.status, subscription.quantity, subscription.currentPeriodEnd,
            subscription.cancelAtPeriodEnd, graceUntil, eventCreatedAt, now, provider]);
        // Prorate mid-month seat changes on an active/trialing subscription so a
        // late-month seat addition grants only the remaining UTC month's share of
        // extra credits and never breaks the monthly cost bound.
        const priorSeats = existing ? Number(existing.seat_quantity) : 0;
        const activeSeatChange = Boolean(
          spaceBilling.credits &&
          existing &&
          existing.provider_subscription_id === subscriptionId &&
          (existing.status === "active" || existing.status === "trialing") &&
          (subscription.status === "active" || subscription.status === "trialing") &&
          priorSeats >= 1 &&
          priorSeats !== subscription.quantity,
        );
        if (activeSeatChange && spaceBilling.credits) {
          const nowMs = Date.parse(now);
          const today = new Date(nowMs);
          const periodStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString().slice(0, 10);
          const creditRow = await queryOne(tx, "billing_seat_proration_lock_v1",
            `SELECT period_start::text AS period_start,included_proration_withheld,grace_proration_withheld
              FROM data.space_credit_state WHERE space_id = $1 FOR UPDATE`, [spaceId]);
          const samePeriod = creditRow?.period_start === periodStart;
          const priorIncludedWithheld = samePeriod ? Number(creditRow?.included_proration_withheld ?? 0) : 0;
          const priorGraceWithheld = samePeriod ? Number(creditRow?.grace_proration_withheld ?? 0) : 0;
          const cancelEndMs = subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd
            ? Date.parse(subscription.currentPeriodEnd)
            : null;
          const remainingPermille = utcMonthRemainingPermille(nowMs, cancelEndMs);
          const prorated = prorateSeatCreditChange({
            oldSeats: priorSeats,
            newSeats: subscription.quantity,
            remainingPermille,
            priorIncludedWithheld,
            priorGraceWithheld,
            creditsPerSeat: spaceBilling.credits.perSeat,
            gracePerSeat: spaceBilling.credits.gracePerSeat,
          });
          await execQuery(tx, "billing_seat_proration_upsert_v1",
            `INSERT INTO data.space_credit_state AS s
              (space_id,period_start,included_used,pack_used,grace_used,pack_balance,
               included_proration_withheld,grace_proration_withheld,
               notice_level,notice_version,version,created_at,updated_at)
              VALUES ($1,$2::date,0,0,0,0,$3,$4,0,0,1,$5,$5)
              ON CONFLICT (space_id) DO UPDATE SET
                period_start = GREATEST(s.period_start, EXCLUDED.period_start),
                included_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.included_used END,
                pack_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.pack_used END,
                grace_used = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.grace_used END,
                notice_level = CASE WHEN s.period_start < EXCLUDED.period_start THEN 0 ELSE s.notice_level END,
                included_proration_withheld = EXCLUDED.included_proration_withheld,
                grace_proration_withheld = EXCLUDED.grace_proration_withheld,
                version = s.version + 1,
                updated_at = GREATEST($5, s.created_at)`,
            [spaceId, periodStart, prorated.nextIncludedWithheld, prorated.nextGraceWithheld, now]);
        }
        if (subscription.checkoutIntentId) await execQuery(tx, "billing_provider_event_checkout_complete_v1",
          `UPDATE data.space_billing_checkout_intents SET status = 'completed',
            completed_at = $3,updated_at = $3 WHERE checkout_intent_id = $1 AND space_id = $2`,
          [text(subscription.checkoutIntentId, "subscription.checkoutIntentId"), spaceId, now]);
        result = { applied: true, ...(await summary(tx, spaceId, effectiveOwnerUserId, this.billing)) };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-provider-event",
        requestDigest, result, aggregateId: providerEventId, now });
      return result;
    });
  }

  /**
   * Give a Space complimentary Pro until `periodEnd`. The recipient must own
   * the Space, and a Space already on any live subscription is refused, so a
   * grant never shortens or replaces something someone paid for. Re-applying
   * the same grant returns the Space's billing unchanged.
   */
  async applyGrant(input: {
    requestId: string; grantId: string; spaceId: string; userId: string; periodEnd: string;
  }): Promise<{ seatQuantity: number; billing: Record<string, unknown> }> {
    const requestId = text(input.requestId, "requestId", 200);
    const spaceId = text(input.spaceId, "spaceId");
    const userId = text(input.userId, "userId");
    const grantId = text(input.grantId, "grantId");
    const periodEnd = text(input.periodEnd, "periodEnd");
    if (!Number.isFinite(Date.parse(periodEnd))) throw new BillingControlError("invalid_billing_request", 400, "periodEnd is invalid");
    const subscriptionId = `grant:${grantId}`;
    const commandId = subscriptionId;
    const requestDigest = await hash({ grantId, spaceId, userId, periodEnd });
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.grant.apply", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, userId);
      const prior = await replay(tx, spaceId, commandId, "billing-apply-grant", requestDigest);
      if (prior) return prior as { seatQuantity: number; billing: Record<string, unknown> };
      if (Date.parse(periodEnd) <= Date.parse(now)) throw new BillingControlError(
        "billing_grant_expired", 409, "The complimentary period has ended");
      const existing = await queryOne(tx, "billing_grant_subscription_lock_v1",
        "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE", [spaceId]);
      if (existing && existing.provider_subscription_id !== subscriptionId &&
          (subscriptionEntitled(existing, Date.parse(now)) ||
            (existing.billing_provider !== GRANT_PROVIDER && !["canceled", "incomplete_expired"].includes(String(existing.status))))) {
        throw new BillingControlError("billing_subscription_active", 409, "This Space already has an active Pro subscription");
      }
      const seatQuantity = Math.max(1, await billableSeatCount(tx, "billing_grant_seats_v1", spaceId));
      if (seatQuantity > BILLING_GRANT_MAX_SEATS) throw new BillingControlError(
        "billing_grant_too_many_seats", 409, `A grant covers at most ${BILLING_GRANT_MAX_SEATS} seats`);
      await execQuery(tx, "billing_grant_subscription_upsert_v2",
        `INSERT INTO data.space_billing_subscriptions ${SUBSCRIPTION_COLUMNS}
          VALUES ($1,$2,$2,$3,'grant','pro','pro','active',$4,$5,true,NULL,$6,1,$6,$6,'grant')
          ${SUBSCRIPTION_CONFLICT_UPDATE}`,
        [spaceId, userId, subscriptionId, seatQuantity, periodEnd, now]);
      const result = { seatQuantity, billing: await summary(tx, spaceId, userId, this.billing) };
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-grant",
        requestDigest, result, aggregateId: subscriptionId, now });
      return result;
    });
  }

  private intentView(row: QueryResultRow, spaceId: string) {
    return compact({
      id: row.checkout_intent_id,
      spaceId,
      interval: row.billing_interval,
      seatQuantity: Number(row.seat_quantity),
      expiresAt: row.expires_at,
      providerCheckoutSessionId: row.provider_checkout_session_id || undefined,
    });
  }
}
