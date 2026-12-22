import { DetailedControlError } from "./control-error.js";
import type { QueryResultRow } from "pg";
import { spaceBilling, type CreditAllowance } from "@xmatrix/billing";
import { commandDigest as hash } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";
import { PostgresEntitySpaceDirectory } from "./entity-directory.js";
import { WritableSpacePlacements, type SpacePlacement } from "./placement.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay, storeSpaceCommandReplay } from "./command-replay.js";
import { singleReadStatements } from "./single-read-statements.js";


const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const CHECKOUT_TTL_MS = 60 * 60 * 1_000;
const WEBHOOK_TTL_MS = 35 * 24 * 60 * 60 * 1_000;
const PAST_DUE_GRACE_MS = 7 * 24 * 60 * 60 * 1_000;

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

export class BillingControlError extends DetailedControlError {
  override name = "BillingControlError";
}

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
  const sequence = await advanceSpaceControlHead(tx, {
    name: "billing_head_advance_v1", spaceId: input.spaceId, at: input.now,
  });
  if (sequence === undefined) throw new BillingControlError(
    "space_control_head_missing", 500, "Space control head is unavailable",
  );
  await writeOutbox(tx, {
    name: "billing_outbox_v1",
    outboxId: `space-control:${input.spaceId}:${sequence}`,
    spaceId: input.spaceId,
    topic: "space-control",
    aggregateKind: "billing",
    aggregateId: input.aggregateId,
    aggregateSequence: sequence,
    payload: input.result,
    at: input.now,
  });
  await storeSpaceCommandReplay(tx, "billing_idempotency_write_v1", { ...input, commandKind: input.kind,
    commitSequence: sequence, at: input.now, ttlMs: IDEMPOTENCY_TTL_MS });
}

/** The fields every request a Space's owner makes about its billing carries. */
function ownerRequest(input: { requestId: string; spaceId: string; actorUserId: string }) {
  return { requestId: text(input.requestId, "requestId", 200), spaceId: text(input.spaceId, "spaceId"),
    actorUserId: text(input.actorUserId, "actorUserId") };
}

async function lockBillingSpace(tx: DatabaseTransaction, spaceId: string) {
  await tx.query({ name: "billing_space_mutex_v1", text: "SELECT space_id FROM data.spaces WHERE space_id=$1 FOR UPDATE",
    values: [spaceId], maxRows: 1 });
}

async function requireOwner(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<void> {
  const rows = await tx.query({
    name: "billing_require_owner_v1",
    text: `SELECT user_id FROM data.space_members
      WHERE space_id = $1 AND user_id = $2 AND role = 'owner' LIMIT 1`,
    values: [spaceId, userId], maxRows: 1,
  });
  if (!rows[0]) throw new BillingControlError(
    "billing_owner_required", 403, "Space owner permission is required for billing",
  );
}

function subscriptionEntitled(row: QueryResultRow | undefined, now: number): boolean {
  if (PERIOD_BOUNDED_PROVIDERS.includes(String(row?.billing_provider)) && (!row?.current_period_end || new Date(row.current_period_end as string | Date).getTime() <= now)) return false;
  return row?.status === "active" || row?.status === "trialing" ||
    (row?.status === "past_due" && row.grace_until &&
      new Date(row.grace_until as Date | string).getTime() > now);
}

async function summary(
  tx: DatabaseTransaction, spaceId: string, actorUserId: string,
): Promise<Record<string, unknown>> {
  const [members, subscriptions, usage, seats, credits] = await Promise.all([
    tx.query<QueryResultRow & { role: string }>({
      name: "billing_summary_member_v1",
      text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1",
      values: [spaceId, actorUserId], maxRows: 1,
    }),
    tx.query<QueryResultRow>({
      name: "billing_summary_subscription_v1",
      text: "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1",
      values: [spaceId], maxRows: 1,
    }),
    tx.query<QueryResultRow>({
      name: "billing_summary_usage_v1",
      text: "SELECT free_message_count FROM data.space_billing_usage WHERE space_id = $1 LIMIT 1",
      values: [spaceId], maxRows: 1,
    }),
    tx.query<QueryResultRow & { count: string | number }>({
      name: "billing_summary_seats_v1",
      text: `SELECT COUNT(*) AS count FROM data.space_members
        WHERE space_id = $1 AND role IN ('owner','admin','member')`,
      values: [spaceId], maxRows: 1,
    }),
    spaceBilling.credits ? tx.query<QueryResultRow>({
      name: "billing_summary_credits_v1",
      text: `SELECT period_start::text AS period_start,included_used,pack_used,grace_used,pack_balance
        FROM data.space_credit_state WHERE space_id = $1 LIMIT 1`,
      values: [spaceId], maxRows: 1,
    }) : Promise.resolve([]),
  ]);
  const member = members[0];
  if (!member) throw new BillingControlError("forbidden", 403, "Space membership is required");
  const subscription = subscriptions[0];
  const now = Date.now();
  const entitled = subscriptionEntitled(subscription, now);
  const used = Number(seats[0]?.count ?? 0);
  const limit = entitled ? Number(subscription!.seat_quantity) : 3;
  const acceptedMessages = Number(usage[0]?.free_message_count ?? 0);
  const graceReadOnly = subscription?.status === "past_due" && subscription.grace_until &&
    new Date(subscription.grace_until as Date | string).getTime() > now;
  return {
    plan: entitled ? "pro" : "free",
    subscription: subscription ? {
      billingProvider: subscription.billing_provider ?? "stripe",
      status: subscription.status, seatQuantity: Number(subscription.seat_quantity),
      currentPeriodEnd: subscription.current_period_end,
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      ...(subscription.grace_until ? { graceUntil: subscription.grace_until } : {}),
      access: graceReadOnly ? "read_only" : "full",
    } : null,
    seats: { used, limit },
    ...(used > limit ? { seatAdjustmentRequired: true } : {}),
    freeUsage: { acceptedMessages, limit: 500, remaining: Math.max(0, 500 - acceptedMessages) },
    ...(entitled && spaceBilling.credits
      ? { credits: creditSummary(spaceBilling.credits, Number(subscription!.seat_quantity), credits[0], now) } : {}),
    canManage: member.role === "owner",
  };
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
 * Who used the Space's allowance (docs/design/agent-credits.md#who-used-it):
 * this month's credits for a paid Space, every write for a Free one. Paid X
 * calls are read from their permanent receipts. `since` is the first write the
 * ledger itemized, so a caller can tell writes counted before it apart.
 */
async function itemizedUsage(tx: DatabaseTransaction, spaceId: string, meter: "credit" | "free",
  creditsWaived: boolean): Promise<{ meter: "credit" | "free"; waived: boolean; since: string | null; items: UsageItem[] }> {
  const today = new Date();
  const periodStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const rows = await tx.query<QueryResultRow>({
    name: "billing_itemized_usage_v2",
    text: `WITH ledger AS (
        SELECT author_kind AS kind,owner_user_id,author_name AS name,
          SUM(units) FILTER (WHERE write_kind='message') AS messages,
          SUM(units) FILTER (WHERE write_kind='page_revision') AS page_revisions,
          SUM(units) AS units,MIN(created_at) AS since
        FROM data.space_credit_usage
        WHERE space_id=$1 AND meter=$2 AND ($2='free' OR period_start=$3::date)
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
      ORDER BY items.units DESC,items.kind,items.name LIMIT 200`,
    values: [spaceId, meter, periodStart], maxRows: 200,
  });
  const since = rows.map((row) => row.since).filter((value) => value != null)
    .map((value) => new Date(value as string | Date).toISOString()).sort()[0] ?? null;
  return {
    meter, waived: meter === "credit" && creditsWaived, since,
    items: rows.map((row) => ({
      kind: String(row.kind) as UsageItem["kind"], ownerUserId: String(row.owner_user_id ?? ""),
      ownerName: String(row.owner_name ?? ""), name: String(row.name ?? ""),
      ...(row.harness ? { harness: String(row.harness) } : {}),
      messages: Number(row.messages ?? 0), pageRevisions: Number(row.page_revisions ?? 0), units: Number(row.units ?? 0),
    })),
  };
}

/** This month's Agent credits (docs/design/agent-credits.md). A row from an
 * earlier month has nothing used yet this month; its pack balance carries over. */
function creditSummary(allowance: CreditAllowance, seatQuantity: number, row: QueryResultRow | undefined,
  now: number): Record<string, unknown> {
  const today = new Date(now);
  const periodStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const resetsOn = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  const current = row?.period_start === periodStart;
  const used = (column: string) => current ? Number(row?.[column] ?? 0) : 0;
  const included = seatQuantity * allowance.perSeat;
  const grace = seatQuantity * allowance.gracePerSeat;
  const packBalance = Number(row?.pack_balance ?? 0);
  return {
    periodStart, resetsOn, included, includedUsed: used("included_used"),
    packBalance, packUsed: used("pack_used"), grace, graceUsed: used("grace_used"),
    paused: used("included_used") >= included && packBalance === 0 && used("grace_used") >= grace,
    packCredits: allowance.packCredits,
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

  constructor(private readonly database: AuthorityDatabase, shardId: string) {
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
    const rows = await this.database.transaction({
      requestId,
      operation: "billing-checkout.directory-source",
      statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (tx) => tx.query<QueryResultRow & { route_version: string | number; updated_at: string }>({
      name: "billing_checkout_route_source_v1",
      text: `SELECT head.commit_sequence AS route_version,head.updated_at
        FROM data.space_billing_checkout_intents checkout
        JOIN data.space_control_heads head ON head.space_id = checkout.space_id
        WHERE checkout.space_id = $1 AND checkout.checkout_intent_id = $2 LIMIT 1`,
      values: [placement.spaceId, intentId], maxRows: 1,
    }));
    if (!rows[0]) throw new BillingControlError(
      "entity_directory_source_incomplete", 503, "Billing directory source is incomplete", true,
    );
    await this.entityDirectory.publish({
      requestId, operation: "billing-checkout.directory-publish",
    }, {
      kind: "billing-checkout", entityId: intentId, spaceId: placement.spaceId,
      shardId: placement.shardId, placementEpoch: placement.placementEpoch,
      entityVersion: 1, routeVersion: Number(rows[0].route_version), state: "active",
      updatedAt: rows[0].updated_at,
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
      const billing = await summary(tx, spaceId, actorUserId);
      if (!input.itemize) return { billing };
      return { billing: { ...billing,
        usage: await itemizedUsage(tx, spaceId, billing.plan === "pro" ? "credit" : "free", input.itemize.creditsWaived) } };
    } finally {
      await session.close();
    }
  }

  async portalReference(input: { requestId: string; spaceId: string; actorUserId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    return this.spaces.transaction(requestId, "billing.portal-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const rows = await tx.query<QueryResultRow>({
        name: "billing_portal_reference_v1",
        text: `SELECT billing_provider,provider_customer_id,provider_subscription_id
          FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1`,
        values: [spaceId], maxRows: 1,
      });
      if (!rows[0]) throw new BillingControlError(
        "billing_subscription_not_found", 404, "This Space has no billing subscription",
      );
      if (rows[0].billing_provider === "apple") throw new BillingControlError(
        "apple_managed_subscription", 409, "Manage this subscription in the App Store");
      if (rows[0].billing_provider === "google") throw new BillingControlError(
        "google_play_managed_subscription", 409, "Manage this subscription in Google Play");
      if (rows[0].billing_provider === GRANT_PROVIDER) throw new BillingControlError(
        "complimentary_subscription", 409, "This Space has complimentary Pro; it ends on its own and is never charged");
      return { customerId: rows[0].provider_customer_id,
        subscriptionId: rows[0].provider_subscription_id };
    });
  }

  async appleSubscriptionReference(input: { requestId: string; spaceId: string; actorUserId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    return this.spaces.transaction(requestId, "billing.apple-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const rows = await tx.query<{ provider_subscription_id: string }>({ name: "billing_apple_reference_v1",
        text: "SELECT provider_subscription_id FROM data.space_billing_subscriptions WHERE space_id=$1 AND billing_provider='apple' LIMIT 1",
        values: [spaceId], maxRows: 1 });
      const match = /^apple:(Production|Sandbox):([0-9]{1,100})$/.exec(rows[0]?.provider_subscription_id ?? "");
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
      const rows = await tx.query<QueryResultRow>({
        name: "billing_checkout_reference_v1",
        text: `SELECT checkout_intent_id,billing_interval,seat_quantity,expires_at,
            provider_checkout_session_id FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND billing_owner_user_id = $2
            AND provider_checkout_session_id = $3 AND status IN ('created','completed') LIMIT 1`,
        values: [spaceId, actorUserId, sessionId], maxRows: 1,
      });
      if (!rows[0]) throw new BillingControlError(
        "billing_checkout_not_found", 404, "Billing checkout session is unavailable",
      );
      return { intent: this.intentView(rows[0], spaceId) };
    });
  }

  async createCheckoutIntent(input: {
    requestId: string; commandId: string; spaceId: string; actorUserId: string;
    interval: "month" | "year"; priceId: string; seatQuantity: number; billingProvider?: BillingProvider;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const commandId = text(input.commandId, "commandId");
    const priceId = text(input.priceId, "priceId");
    const provider = input.billingProvider ?? "stripe";
    if (!["stripe", "apple", "google"].includes(provider) || (STORE_PROVIDERS.includes(provider) && input.seatQuantity !== 1)) throw new BillingControlError("invalid_billing_checkout", 400, "Billing provider or seat quantity is invalid");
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
      const subscriptions = await tx.query<QueryResultRow>({
        name: "billing_checkout_subscription_v1",
        text: "SELECT billing_provider,status,grace_until,current_period_end FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE",
        values: [spaceId], maxRows: 1,
      });
      // Complimentary Pro never blocks buying Pro: the purchase replaces it.
      const current = subscriptions[0]?.billing_provider === GRANT_PROVIDER ? undefined : subscriptions[0];
      if (subscriptionEntitled(current, Date.parse(now)) || (current && !["canceled", "incomplete_expired"].includes(String(current.status)))) throw new BillingControlError(
        "billing_subscription_active", 409, "This Space already has an active Pro subscription",
      );
      const seats = await tx.query<QueryResultRow & { count: string | number }>({
        name: "billing_checkout_seats_v1",
        text: `SELECT COUNT(*) AS count FROM data.space_members
          WHERE space_id = $1 AND role IN ('owner','admin','member')`,
        values: [spaceId], maxRows: 1,
      });
      const used = Number(seats[0]?.count ?? 0);
      if (input.seatQuantity < used || (STORE_PROVIDERS.includes(provider) && used !== 1)) throw new BillingControlError(
        "billing_seat_quantity_too_low", 409,
        "Choose at least as many seats as current billable members", false, { usedSeats: used },
      );
      await tx.query({
        name: "billing_checkout_expired_cleanup_v1",
        text: `DELETE FROM data.space_billing_checkout_intents WHERE checkout_intent_id IN (
          SELECT checkout_intent_id FROM data.space_billing_checkout_intents
          WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`,
        values: [now], maxRows: 100,
      });
      const existing = await tx.query<QueryResultRow>({
        name: "billing_checkout_active_v1",
        text: `SELECT billing_provider,checkout_intent_id,billing_owner_user_id,billing_interval,provider_price_id,
            seat_quantity,status,provider_checkout_session_id,expires_at
          FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND status IN ('pending','created') AND expires_at > $2
          ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        values: [spaceId, now], maxRows: 1,
      });
      const row = existing[0];
      let result: Record<string, unknown>;
      let intentId: string;
      if (row) {
        if ((row.billing_provider ?? "stripe") !== provider || row.billing_owner_user_id !== actorUserId || row.billing_interval !== input.interval ||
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
        await tx.query({
          name: "billing_checkout_insert_v1",
          text: `INSERT INTO data.space_billing_checkout_intents
            (checkout_intent_id,space_id,billing_owner_user_id,plan,billing_interval,
             provider_price_id,seat_quantity,status,provider_checkout_session_id,
             created_at,expires_at,completed_at,updated_at,billing_provider)
            VALUES ($1,$2,$3,'pro',$4,$5,$6,'pending',NULL,$7,$8,NULL,$7,$9)`,
          values: [intentId, spaceId, actorUserId, input.interval, priceId,
            input.seatQuantity, now, expiresAt, provider], maxRows: 0,
        });
        result = { intent: { id: intentId, spaceId, interval: input.interval,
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
      (tx) => tx.query<QueryResultRow & { space_id: string }>({
        name: "billing_checkout_locate_legacy_v1",
        text: `SELECT space_id FROM data.space_billing_checkout_intents
          WHERE checkout_intent_id = $1 LIMIT 1`, values: [intentId], maxRows: 1,
      }),
    );
    const spaceId = route?.spaceId ?? located?.[0]?.space_id;
    if (!spaceId) throw new BillingControlError(
      "billing_checkout_expired", 409, "Billing checkout session is no longer active",
    );
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.checkout.record", spaceId, async (tx) => {
      const prior = await replay(tx, spaceId, commandId, "billing-record-checkout-session", requestDigest);
      if (prior) return prior;
      const rows = await tx.query<QueryResultRow>({
        name: "billing_checkout_record_lock_v1",
        text: `SELECT status,expires_at,provider_checkout_session_id
          FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE`,
        values: [intentId], maxRows: 1,
      });
      const intent = rows[0];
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
        await tx.query({
          name: "billing_checkout_record_v1",
          text: `UPDATE data.space_billing_checkout_intents SET
            provider_checkout_session_id = $2,status = 'created',updated_at = $3
            WHERE checkout_intent_id = $1`,
          values: [intentId, sessionId, now], maxRows: 0,
        });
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
      const rows = await tx.query<QueryResultRow>({
        name: "billing_checkout_abandon_lock_v1",
        text: `SELECT space_id,billing_owner_user_id,status
          FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE`,
        values: [intentId], maxRows: 1,
      });
      const intent = rows[0];
      if (!intent || intent.space_id !== spaceId) throw new BillingControlError(
        "billing_checkout_expired", 409, "Billing checkout session is no longer active",
      );
      if (intent.billing_owner_user_id !== actorUserId) throw new BillingControlError(
        "billing_owner_required", 403, "Space owner permission is required for billing",
      );
      const active = intent.status === "pending" || intent.status === "created";
      if (active) await tx.query({
        name: "billing_checkout_abandon_v1",
        text: `UPDATE data.space_billing_checkout_intents SET status = 'expired',
          expires_at = $2,updated_at = $2 WHERE checkout_intent_id = $1`,
        values: [intentId, now], maxRows: 0,
      });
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
      const spaces = await this.database.transaction(
        { requestId, operation: "billing.provider-event.locate" },
        (tx) => tx.query({
          name: "billing_provider_event_space_v1",
          text: "SELECT space_id FROM data.spaces WHERE space_id = $1 LIMIT 1",
          values: [spaceId], maxRows: 1,
        }),
      );
      if (!spaces[0]) return { ignoredMissingSpace: true };
    }
    const requestDigest = await hash(input);
    const now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.provider-event.apply", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      const owners = await tx.query<QueryResultRow & { user_id: string; role: string }>({
        name: "billing_provider_event_owner_v2",
        text: `SELECT user_id, role FROM data.space_members
          WHERE space_id = $1 AND (user_id = $2 OR role = 'owner') LIMIT 2`,
        values: [spaceId, ownerUserId], maxRows: 2,
      });
      const currentOwner = owners.find((row) => row.role === "owner");
      const matchesCurrentOwner = owners.some((row) => row.user_id === ownerUserId && row.role === "owner");
      let effectiveOwnerUserId = ownerUserId;
      if (!matchesCurrentOwner) {
        const bound = await tx.query<{ provider_subscription_id: string }>({
          name: "billing_provider_event_existing_sub_v1",
          text: `SELECT provider_subscription_id FROM data.space_billing_subscriptions
            WHERE space_id = $1 AND provider_subscription_id = $2 LIMIT 1`,
          values: [spaceId, subscriptionId], maxRows: 1,
        });
        if (!bound[0]) throw new BillingControlError(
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
      const receipts = await tx.query<QueryResultRow>({
        name: "billing_provider_event_receipt_v1",
        text: `SELECT payload_digest FROM data.space_billing_webhook_events
          WHERE space_id = $1 AND provider_event_id = $2 LIMIT 1`,
        values: [spaceId, providerEventId], maxRows: 1,
      });
      if (receipts[0]) {
        if (receipts[0].payload_digest !== payloadDigest) throw new BillingControlError(
          "billing_event_replay_mismatch", 409,
          "Billing event id was replayed with different contents",
        );
        const result = { replayed: true, ...(await summary(tx, spaceId, effectiveOwnerUserId)) };
        await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-provider-event",
          requestDigest, result, aggregateId: providerEventId, now });
        return result;
      }
      await tx.query({
        name: "billing_provider_event_cleanup_v1",
        text: `DELETE FROM data.space_billing_webhook_events WHERE (space_id,provider_event_id) IN (
          SELECT space_id,provider_event_id FROM data.space_billing_webhook_events
          WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`,
        values: [now], maxRows: 100,
      });
      const existingRows = await tx.query<QueryResultRow>({
        name: "billing_provider_event_subscription_lock_v1",
        text: "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE",
        values: [spaceId], maxRows: 1,
      });
      const existing = existingRows[0];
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
      await tx.query({
        name: "billing_provider_event_receipt_insert_v1",
        text: `INSERT INTO data.space_billing_webhook_events
          (space_id,provider_event_id,event_type,payload_digest,outcome,expires_at,processed_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        values: [spaceId, providerEventId, eventType, payloadDigest,
          stale ? "ignored_stale" : "processed", expiresAt, now], maxRows: 0,
      });
      let result: Record<string, unknown>;
      if (stale) {
        result = { ignoredStale: true, ...(await summary(tx, spaceId, effectiveOwnerUserId)) };
      } else {
        // Grace is anchored to the first past_due event; later past_due snapshots keep the same end.
        const priorGrace = existing && existing.provider_subscription_id === subscriptionId &&
          existing.status === "past_due" && existing.grace_until
          ? new Date(existing.grace_until as Date | string).toISOString() : null;
        const graceUntil = subscription.status !== "past_due" ? null
          : priorGrace ?? new Date(Date.parse(now) + PAST_DUE_GRACE_MS).toISOString();
        await tx.query({
          name: "billing_provider_event_subscription_upsert_v1",
          text: `INSERT INTO data.space_billing_subscriptions
            (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,
             provider_price_id,plan,status,seat_quantity,current_period_end,cancel_at_period_end,
             grace_until,provider_event_created_at,version,created_at,updated_at,billing_provider)
            VALUES ($1,$2,$3,$4,$5,'pro',$6,$7,$8,$9,$10,$11,1,$12,$12,$13)
            ON CONFLICT (space_id) DO UPDATE SET
              billing_owner_user_id = EXCLUDED.billing_owner_user_id,
              billing_provider = EXCLUDED.billing_provider,
              provider_customer_id = EXCLUDED.provider_customer_id,
              provider_subscription_id = EXCLUDED.provider_subscription_id,
              provider_price_id = EXCLUDED.provider_price_id,status = EXCLUDED.status,
              seat_quantity = EXCLUDED.seat_quantity,current_period_end = EXCLUDED.current_period_end,
              cancel_at_period_end = EXCLUDED.cancel_at_period_end,
              grace_until = EXCLUDED.grace_until,
              provider_event_created_at = EXCLUDED.provider_event_created_at,
              version = data.space_billing_subscriptions.version + 1,
              updated_at = EXCLUDED.updated_at`,
          values: [spaceId, effectiveOwnerUserId, customerId, subscriptionId, priceId,
            subscription.status, subscription.quantity, subscription.currentPeriodEnd,
            subscription.cancelAtPeriodEnd, graceUntil, eventCreatedAt, now, provider], maxRows: 0,
        });
        if (subscription.checkoutIntentId) await tx.query({
          name: "billing_provider_event_checkout_complete_v1",
          text: `UPDATE data.space_billing_checkout_intents SET status = 'completed',
            completed_at = $3,updated_at = $3 WHERE checkout_intent_id = $1 AND space_id = $2`,
          values: [text(subscription.checkoutIntentId, "subscription.checkoutIntentId"),
            spaceId, now], maxRows: 0,
        });
        result = { applied: true, ...(await summary(tx, spaceId, effectiveOwnerUserId)) };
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
      const existing = (await tx.query<QueryResultRow>({
        name: "billing_grant_subscription_lock_v1",
        text: "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE",
        values: [spaceId], maxRows: 1,
      }))[0];
      if (existing && existing.provider_subscription_id !== subscriptionId &&
          (subscriptionEntitled(existing, Date.parse(now)) ||
            (existing.billing_provider !== GRANT_PROVIDER && !["canceled", "incomplete_expired"].includes(String(existing.status))))) {
        throw new BillingControlError("billing_subscription_active", 409, "This Space already has an active Pro subscription");
      }
      const seats = await tx.query<QueryResultRow & { count: string | number }>({
        name: "billing_grant_seats_v1",
        text: `SELECT COUNT(*) AS count FROM data.space_members
          WHERE space_id = $1 AND role IN ('owner','admin','member')`,
        values: [spaceId], maxRows: 1,
      });
      const seatQuantity = Math.max(1, Number(seats[0]?.count ?? 0));
      if (seatQuantity > BILLING_GRANT_MAX_SEATS) throw new BillingControlError(
        "billing_grant_too_many_seats", 409, `A grant covers at most ${BILLING_GRANT_MAX_SEATS} seats`);
      await tx.query({
        name: "billing_grant_subscription_upsert_v1",
        text: `INSERT INTO data.space_billing_subscriptions
          (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,
           provider_price_id,plan,status,seat_quantity,current_period_end,cancel_at_period_end,
           grace_until,provider_event_created_at,version,created_at,updated_at,billing_provider)
          VALUES ($1,$2,$2,$3,'grant','pro','active',$4,$5,true,NULL,$6,1,$6,$6,'grant')
          ON CONFLICT (space_id) DO UPDATE SET
            billing_owner_user_id = EXCLUDED.billing_owner_user_id,
            billing_provider = EXCLUDED.billing_provider,
            provider_customer_id = EXCLUDED.provider_customer_id,
            provider_subscription_id = EXCLUDED.provider_subscription_id,
            provider_price_id = EXCLUDED.provider_price_id,status = EXCLUDED.status,
            seat_quantity = EXCLUDED.seat_quantity,current_period_end = EXCLUDED.current_period_end,
            cancel_at_period_end = EXCLUDED.cancel_at_period_end,grace_until = NULL,
            provider_event_created_at = EXCLUDED.provider_event_created_at,
            version = data.space_billing_subscriptions.version + 1,
            updated_at = EXCLUDED.updated_at`,
        values: [spaceId, userId, subscriptionId, seatQuantity, periodEnd, now], maxRows: 0,
      });
      const result = { seatQuantity, billing: await summary(tx, spaceId, userId) };
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-grant",
        requestDigest, result, aggregateId: subscriptionId, now });
      return result;
    });
  }

  private intentView(row: QueryResultRow, spaceId: string) {
    return { id: row.checkout_intent_id, spaceId, interval: row.billing_interval,
      seatQuantity: Number(row.seat_quantity), expiresAt: row.expires_at,
      ...(row.provider_checkout_session_id
        ? { providerCheckoutSessionId: row.provider_checkout_session_id } : {}) };
  }
}
