import { defineControlError, DetailedControlError, requireRow } from "./control-error.js";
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
import { compact, optStr } from "./row-codec.js";
import { singleReadStatements } from "./single-read-statements.js";
import { storedIso } from "./stored-values.js";

const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const CHECKOUT_TTL_MS = 60 * 60 * 1_000;
const WEBHOOK_TTL_MS = 35 * 24 * 60 * 60 * 1_000;
const PAST_DUE_GRACE_MS = 7 * 24 * 60 * 60 * 1_000;
const STRIPE_SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "incomplete", "incomplete_expired", "unpaid", "canceled", "paused"] as const;

/** Who charges for a Space: Stripe on the web, or the app store a native app bought through. */
export type BillingProvider = "stripe" | "apple" | "google";
const STORE_PROVIDERS: readonly string[] = ["apple", "google"];
/** An operator's complimentary Pro: it ends at its period end and never renews or charges. */
export const GRANT_PROVIDER = "grant";
const PERIOD_BOUNDED_PROVIDERS: readonly string[] = [...STORE_PROVIDERS, GRANT_PROVIDER];
/** Days of Pro one grant gives. */
export const BILLING_GRANT_DAYS = 30;
/** The most seats one grant covers. */
export const BILLING_GRANT_MAX_SEATS = 10;

/** A verified provider snapshot, keyed to the Space it bills. */
export interface BillingSubscriptionFact {
  billingProvider?: BillingProvider;
  id: string; customerId: string; priceId: string;
  status: typeof STRIPE_SUBSCRIPTION_STATUSES[number];
  quantity: number; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean;
  spaceId: string; billingOwnerUserId: string; checkoutIntentId?: string;
}
export type StripeSubscriptionFact = BillingSubscriptionFact & { billingProvider?: "stripe" };

export const BillingControlError = defineControlError("BillingControlError", DetailedControlError);
export type BillingControlError = InstanceType<typeof BillingControlError>;

const BILLABLE_SEATS_SQL = "SELECT COUNT(*) AS count FROM data.space_members WHERE space_id = $1 AND role IN ('owner','admin','member')";
const SUBSCRIPTION_UPSERT_HEAD = `INSERT INTO data.space_billing_subscriptions
  (space_id,billing_owner_user_id,provider_customer_id,provider_subscription_id,
   provider_price_id,plan,status,seat_quantity,current_period_end,cancel_at_period_end,
   grace_until,provider_event_created_at,version,created_at,updated_at,billing_provider)`;
const SUBSCRIPTION_UPSERT_CONFLICT = `ON CONFLICT (space_id) DO UPDATE SET
  billing_owner_user_id = EXCLUDED.billing_owner_user_id,billing_provider = EXCLUDED.billing_provider,
  provider_customer_id = EXCLUDED.provider_customer_id,provider_subscription_id = EXCLUDED.provider_subscription_id,
  provider_price_id = EXCLUDED.provider_price_id,status = EXCLUDED.status,
  seat_quantity = EXCLUDED.seat_quantity,current_period_end = EXCLUDED.current_period_end,
  cancel_at_period_end = EXCLUDED.cancel_at_period_end,grace_until = EXCLUDED.grace_until,
  provider_event_created_at = EXCLUDED.provider_event_created_at,
  version = data.space_billing_subscriptions.version + 1,updated_at = EXCLUDED.updated_at`;
const PORTAL_UNMANAGED: Readonly<Record<string, [string, string]>> = {
  apple: ["apple_managed_subscription", "Manage this subscription in the App Store"],
  google: ["google_play_managed_subscription", "Manage this subscription in Google Play"],
  [GRANT_PROVIDER]: ["complimentary_subscription", "This Space has complimentary Pro; it ends on its own and is never charged"],
};

const monthUtc = (date: Date, monthOffset = 0) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthOffset, 1)).toISOString().slice(0, 10);

async function countBillableSeats(tx: DatabaseTransaction, name: string, spaceId: string): Promise<number> {
  const rows = await tx.query<QueryResultRow & { count: string | number }>({ name, text: BILLABLE_SEATS_SQL, values: [spaceId], maxRows: 1 });
  return Number(rows[0]?.count ?? 0);
}

const { text } = commandFields((field) => new BillingControlError("invalid_billing_request", 400, `${field} is invalid`));

function replay(tx: DatabaseTransaction, spaceId: string, commandId: string, kind: string, requestDigest: string): Promise<Record<string, unknown> | null> {
  return readSpaceCommandReplay(tx, "billing_idempotency_read_v1", { spaceId, commandId, commandKind: kind, requestDigest },
    () => new BillingControlError("idempotency_conflict", 409, "command id was reused"));
}

export async function commitBillingMutation(
  tx: DatabaseTransaction,
  input: { spaceId: string; commandId: string; kind: string; requestDigest: string; result: Record<string, unknown>; aggregateId: string; now: string },
): Promise<void> {
  const sequence = await advanceSpaceControlHead(tx, { name: "billing_head_advance_v1", spaceId: input.spaceId, at: input.now });
  if (sequence === undefined) throw new BillingControlError("space_control_head_missing", 500, "Space control head is unavailable");
  await writeOutbox(tx, {
    name: "billing_outbox_v1", outboxId: `space-control:${input.spaceId}:${sequence}`, spaceId: input.spaceId,
    topic: "space-control", aggregateKind: "billing", aggregateId: input.aggregateId, aggregateSequence: sequence, payload: input.result, at: input.now,
  });
  await storeSpaceCommandReplay(tx, "billing_idempotency_write_v1", { ...input, commandKind: input.kind, commitSequence: sequence, at: input.now, ttlMs: IDEMPOTENCY_TTL_MS });
}

const ownerRequest = (input: { requestId: string; spaceId: string; actorUserId: string }) => ({
  requestId: text(input.requestId, "requestId", 200), spaceId: text(input.spaceId, "spaceId"), actorUserId: text(input.actorUserId, "actorUserId"),
});

async function lockBillingSpace(tx: DatabaseTransaction, spaceId: string) {
  await tx.query({ name: "billing_space_mutex_v1", text: "SELECT space_id FROM data.spaces WHERE space_id=$1 FOR UPDATE", values: [spaceId], maxRows: 1 });
}

async function lockSubscription(tx: DatabaseTransaction, name: string, spaceId: string, columns = "*"): Promise<QueryResultRow | undefined> {
  return (await tx.query<QueryResultRow>({ name, text: `SELECT ${columns} FROM data.space_billing_subscriptions WHERE space_id = $1 FOR UPDATE`, values: [spaceId], maxRows: 1 }))[0];
}

async function requireOwner(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<void> {
  const rows = await tx.query({ name: "billing_require_owner_v1",
    text: "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role = 'owner' LIMIT 1", values: [spaceId, userId], maxRows: 1 });
  if (!rows[0]) throw new BillingControlError("billing_owner_required", 403, "Space owner permission is required for billing");
}

function subscriptionEntitled(row: QueryResultRow | undefined, now: number): boolean {
  if (PERIOD_BOUNDED_PROVIDERS.includes(String(row?.billing_provider)) &&
      (!row?.current_period_end || new Date(row.current_period_end as string | Date).getTime() <= now)) return false;
  return row?.status === "active" || row?.status === "trialing" ||
    (row?.status === "past_due" && row.grace_until && new Date(row.grace_until as Date | string).getTime() > now);
}

async function summary(tx: DatabaseTransaction, spaceId: string, actorUserId: string): Promise<Record<string, unknown>> {
  const [members, subscriptions, usage, seats, credits] = await Promise.all([
    tx.query<QueryResultRow & { role: string }>({ name: "billing_summary_member_v1",
      text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", values: [spaceId, actorUserId], maxRows: 1 }),
    tx.query<QueryResultRow>({ name: "billing_summary_subscription_v1",
      text: "SELECT * FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1", values: [spaceId], maxRows: 1 }),
    tx.query<QueryResultRow>({ name: "billing_summary_usage_v1",
      text: "SELECT free_message_count FROM data.space_billing_usage WHERE space_id = $1 LIMIT 1", values: [spaceId], maxRows: 1 }),
    tx.query<QueryResultRow & { count: string | number }>({ name: "billing_summary_seats_v1", text: BILLABLE_SEATS_SQL, values: [spaceId], maxRows: 1 }),
    spaceBilling.credits ? tx.query<QueryResultRow>({ name: "billing_summary_credits_v1",
      text: "SELECT period_start::text AS period_start,included_used,pack_used,grace_used,pack_balance FROM data.space_credit_state WHERE space_id = $1 LIMIT 1",
      values: [spaceId], maxRows: 1 }) : Promise.resolve([]),
  ]);
  const member = requireRow(members, () => new BillingControlError("forbidden", 403, "Space membership is required"));
  const subscription = subscriptions[0], now = Date.now(), entitled = subscriptionEntitled(subscription, now);
  const used = Number(seats[0]?.count ?? 0), limit = entitled ? Number(subscription!.seat_quantity) : 3;
  const acceptedMessages = Number(usage[0]?.free_message_count ?? 0);
  const graceReadOnly = subscription?.status === "past_due" && subscription.grace_until && new Date(subscription.grace_until as Date | string).getTime() > now;
  return compact({
    plan: entitled ? "pro" : "free",
    subscription: subscription ? compact({
      billingProvider: subscription.billing_provider ?? "stripe", status: subscription.status,
      seatQuantity: Number(subscription.seat_quantity), currentPeriodEnd: subscription.current_period_end,
      cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
      graceUntil: subscription.grace_until || undefined, access: graceReadOnly ? "read_only" : "full",
    }) : null,
    seats: { used, limit },
    seatAdjustmentRequired: used > limit ? true : undefined,
    freeUsage: { acceptedMessages, limit: 500, remaining: Math.max(0, 500 - acceptedMessages) },
    credits: entitled && spaceBilling.credits ? creditSummary(spaceBilling.credits, Number(subscription!.seat_quantity), credits[0], now) : undefined,
    canManage: member.role === "owner",
  });
}

/** One author's share of an allowance: an Agent, an app, a person, or a person's paid X calls. */
export interface UsageItem {
  kind: "agent" | "app" | "user" | "x";
  ownerUserId: string; ownerName: string; name: string; harness?: string;
  messages: number; pageRevisions: number; units: number;
}

async function itemizedUsage(tx: DatabaseTransaction, spaceId: string, meter: "credit" | "free",
  creditsWaived: boolean): Promise<{ meter: "credit" | "free"; waived: boolean; since: string | null; items: UsageItem[] }> {
  const periodStart = monthUtc(new Date());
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
      FROM items LEFT JOIN data.space_members member ON member.space_id=$1 AND member.user_id=items.owner_user_id
      ORDER BY items.units DESC,items.kind,items.name LIMIT 200`,
    values: [spaceId, meter, periodStart], maxRows: 200,
  });
  const since = rows.map(r => r.since).filter(v => v != null).map(v => storedIso(v)).sort()[0] ?? null;
  return {
    meter, waived: meter === "credit" && creditsWaived, since,
    items: rows.map(row => compact({
      kind: String(row.kind) as UsageItem["kind"], ownerUserId: String(row.owner_user_id ?? ""),
      ownerName: String(row.owner_name ?? ""), name: String(row.name ?? ""), harness: optStr(row.harness),
      messages: Number(row.messages ?? 0), pageRevisions: Number(row.page_revisions ?? 0), units: Number(row.units ?? 0),
    })),
  };
}

function creditSummary(allowance: CreditAllowance, seatQuantity: number, row: QueryResultRow | undefined, now: number): Record<string, unknown> {
  const today = new Date(now), periodStart = monthUtc(today), resetsOn = monthUtc(today, 1);
  const current = row?.period_start === periodStart;
  const used = (column: string) => current ? Number(row?.[column] ?? 0) : 0;
  const included = seatQuantity * allowance.perSeat, grace = seatQuantity * allowance.gracePerSeat;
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
    if (database.cacheMode !== "disabled") throw new BillingControlError("cached_authority_forbidden", 500, "Billing authority requires uncached PostgreSQL");
    text(shardId, "shardId");
    this.spaces = billingWritableSpacePlacements(database);
    this.entityDirectory = new PostgresEntitySpaceDirectory(database);
  }

  private async publishCheckoutRoute(requestId: string, placement: SpacePlacement, intentId: string): Promise<void> {
    const rows = await this.database.transaction({
      requestId, operation: "billing-checkout.directory-source", statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, tx => tx.query<QueryResultRow & { route_version: string | number; updated_at: string }>({
      name: "billing_checkout_route_source_v1",
      text: `SELECT head.commit_sequence AS route_version,head.updated_at
        FROM data.space_billing_checkout_intents checkout
        JOIN data.space_control_heads head ON head.space_id = checkout.space_id
        WHERE checkout.space_id = $1 AND checkout.checkout_intent_id = $2 LIMIT 1`,
      values: [placement.spaceId, intentId], maxRows: 1,
    }));
    const row = requireRow(rows, () => new BillingControlError("entity_directory_source_incomplete", 503, "Billing directory source is incomplete", true));
    await this.entityDirectory.publish({ requestId, operation: "billing-checkout.directory-publish" }, {
      kind: "billing-checkout", entityId: intentId, spaceId: placement.spaceId, shardId: placement.shardId,
      placementEpoch: placement.placementEpoch, entityVersion: 1, routeVersion: Number(row.route_version),
      state: "active", updatedAt: row.updated_at,
    });
  }

  async readSpaceBilling(input: { requestId: string; spaceId: string; actorUserId: string; itemize?: { creditsWaived: boolean } }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const placement = await this.spaces.resolve(requestId, "billing.read", spaceId);
    const session = this.database.openSession();
    try {
      const tx = singleReadStatements(session, { requestId, operation: "billing.read", placement });
      const billing = await summary(tx, spaceId, actorUserId);
      if (!input.itemize) return { billing };
      return { billing: { ...billing, usage: await itemizedUsage(tx, spaceId, billing.plan === "pro" ? "credit" : "free", input.itemize.creditsWaived) } };
    } finally { await session.close(); }
  }

  async portalReference(input: { requestId: string; spaceId: string; actorUserId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    return this.spaces.transaction(requestId, "billing.portal-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const row = requireRow(await tx.query<QueryResultRow>({
        name: "billing_portal_reference_v1",
        text: "SELECT billing_provider,provider_customer_id,provider_subscription_id FROM data.space_billing_subscriptions WHERE space_id = $1 LIMIT 1",
        values: [spaceId], maxRows: 1,
      }), () => new BillingControlError("billing_subscription_not_found", 404, "This Space has no billing subscription"));
      const unmanaged = PORTAL_UNMANAGED[String(row.billing_provider)];
      if (unmanaged) throw new BillingControlError(unmanaged[0], 409, unmanaged[1]);
      return { customerId: row.provider_customer_id, subscriptionId: row.provider_subscription_id };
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

  async checkoutReference(input: { requestId: string; spaceId: string; actorUserId: string; sessionId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input), sessionId = text(input.sessionId, "sessionId");
    return this.spaces.transaction(requestId, "billing.checkout-reference", spaceId, async (tx) => {
      await requireOwner(tx, spaceId, actorUserId);
      const row = requireRow(await tx.query<QueryResultRow>({
        name: "billing_checkout_reference_v1",
        text: `SELECT checkout_intent_id,billing_interval,seat_quantity,expires_at,provider_checkout_session_id
          FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND billing_owner_user_id = $2
            AND provider_checkout_session_id = $3 AND status IN ('created','completed') LIMIT 1`,
        values: [spaceId, actorUserId, sessionId], maxRows: 1,
      }), () => new BillingControlError("billing_checkout_not_found", 404, "Billing checkout session is unavailable"));
      return { intent: this.intentView(row, spaceId) };
    });
  }

  async createCheckoutIntent(input: {
    requestId: string; commandId: string; spaceId: string; actorUserId: string;
    interval: "month" | "year"; priceId: string; seatQuantity: number; billingProvider?: BillingProvider;
  }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const commandId = text(input.commandId, "commandId"), priceId = text(input.priceId, "priceId");
    const provider = input.billingProvider ?? "stripe";
    if (!["stripe", "apple", "google"].includes(provider) || (STORE_PROVIDERS.includes(provider) && input.seatQuantity !== 1)) {
      throw new BillingControlError("invalid_billing_checkout", 400, "Billing provider or seat quantity is invalid");
    }
    if (!Number.isSafeInteger(input.seatQuantity) || input.seatQuantity < 1 || input.seatQuantity > 99 ||
        (input.interval !== "month" && input.interval !== "year")) {
      throw new BillingControlError("invalid_billing_checkout", 400, "Billing checkout inputs are invalid");
    }
    const requestDigest = await hash(input), now = new Date().toISOString();
    const placement = await this.spaces.resolve(requestId, "billing.checkout.create", spaceId);
    const result = await this.spaces.transaction(requestId, "billing.checkout.create", placement, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, actorUserId);
      const prior = await replay(tx, spaceId, commandId, "billing-create-checkout-intent", requestDigest);
      if (prior) return prior;
      const sub = await lockSubscription(tx, "billing_checkout_subscription_v1", spaceId, "billing_provider,status,grace_until,current_period_end");
      const current = sub?.billing_provider === GRANT_PROVIDER ? undefined : sub;
      if (subscriptionEntitled(current, Date.parse(now)) || (current && !["canceled", "incomplete_expired"].includes(String(current.status)))) {
        throw new BillingControlError("billing_subscription_active", 409, "This Space already has an active Pro subscription");
      }
      const used = await countBillableSeats(tx, "billing_checkout_seats_v1", spaceId);
      if (input.seatQuantity < used || (STORE_PROVIDERS.includes(provider) && used !== 1)) {
        throw new BillingControlError("billing_seat_quantity_too_low", 409, "Choose at least as many seats as current billable members", false, { usedSeats: used });
      }
      await tx.query({
        name: "billing_checkout_expired_cleanup_v1",
        text: `DELETE FROM data.space_billing_checkout_intents WHERE checkout_intent_id IN (
          SELECT checkout_intent_id FROM data.space_billing_checkout_intents WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`,
        values: [now], maxRows: 100,
      });
      const row = (await tx.query<QueryResultRow>({
        name: "billing_checkout_active_v1",
        text: `SELECT billing_provider,checkout_intent_id,billing_owner_user_id,billing_interval,provider_price_id,
            seat_quantity,status,provider_checkout_session_id,expires_at
          FROM data.space_billing_checkout_intents
          WHERE space_id = $1 AND status IN ('pending','created') AND expires_at > $2
          ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        values: [spaceId, now], maxRows: 1,
      }))[0];
      let result: Record<string, unknown>, intentId: string;
      if (row) {
        if ((row.billing_provider ?? "stripe") !== provider || row.billing_owner_user_id !== actorUserId || row.billing_interval !== input.interval ||
            row.provider_price_id !== priceId || Number(row.seat_quantity) !== input.seatQuantity) {
          throw new BillingControlError("billing_checkout_in_progress", 409, "A checkout is already in progress for this Space", false,
            { spaceId, checkoutIntentId: row.checkout_intent_id });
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
          values: [intentId, spaceId, actorUserId, input.interval, priceId, input.seatQuantity, now, expiresAt, provider], maxRows: 0,
        });
        result = { intent: { id: intentId, spaceId, interval: input.interval, seatQuantity: input.seatQuantity, expiresAt } };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-create-checkout-intent", requestDigest, result, aggregateId: intentId, now });
      return result;
    });
    const intent = result.intent && typeof result.intent === "object" ? result.intent as Record<string, unknown> : null;
    await this.publishCheckoutRoute(requestId, placement, text(intent?.id, "intent.id"));
    return result;
  }

  async recordCheckoutSession(input: { requestId: string; commandId: string; intentId: string; sessionId: string }) {
    const requestId = text(input.requestId, "requestId", 200), commandId = text(input.commandId, "commandId");
    const intentId = text(input.intentId, "intentId"), sessionId = text(input.sessionId, "sessionId");
    const route = await this.entityDirectory.resolve({ requestId, operation: "billing.checkout.locate" }, "billing-checkout", intentId);
    const located = route ? null : await this.database.transaction({ requestId, operation: "billing.checkout.locate-legacy" },
      tx => tx.query<QueryResultRow & { space_id: string }>({ name: "billing_checkout_locate_legacy_v1",
        text: "SELECT space_id FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 LIMIT 1", values: [intentId], maxRows: 1 }));
    const spaceId = route?.spaceId ?? located?.[0]?.space_id;
    if (!spaceId) throw new BillingControlError("billing_checkout_expired", 409, "Billing checkout session is no longer active");
    const requestDigest = await hash(input), now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.checkout.record", spaceId, async (tx) => {
      const prior = await replay(tx, spaceId, commandId, "billing-record-checkout-session", requestDigest);
      if (prior) return prior;
      const intent = (await tx.query<QueryResultRow>({
        name: "billing_checkout_record_lock_v1",
        text: "SELECT status,expires_at,provider_checkout_session_id FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE",
        values: [intentId], maxRows: 1,
      }))[0];
      if (!intent || new Date(intent.expires_at as Date | string).getTime() <= Date.parse(now)) {
        throw new BillingControlError("billing_checkout_expired", 409, "Billing checkout session is no longer active");
      }
      let result: Record<string, unknown>;
      if (intent.status === "created" && intent.provider_checkout_session_id === sessionId) {
        result = { recorded: true, replayed: true };
      } else {
        if (intent.status !== "pending") throw new BillingControlError("billing_checkout_conflict", 409, "Billing checkout session is already bound to another attempt");
        await tx.query({ name: "billing_checkout_record_v1",
          text: "UPDATE data.space_billing_checkout_intents SET provider_checkout_session_id = $2,status = 'created',updated_at = $3 WHERE checkout_intent_id = $1",
          values: [intentId, sessionId, now], maxRows: 0 });
        result = { recorded: true };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-record-checkout-session", requestDigest, result, aggregateId: intentId, now });
      return result;
    });
  }

  async abandonCheckoutIntent(input: { requestId: string; commandId: string; spaceId: string; actorUserId: string; intentId: string }) {
    const { requestId, spaceId, actorUserId } = ownerRequest(input);
    const commandId = text(input.commandId, "commandId"), intentId = text(input.intentId, "intentId");
    const requestDigest = await hash(input), now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.checkout.abandon", spaceId, async (tx) => {
      const prior = await replay(tx, spaceId, commandId, "billing-abandon-checkout-intent", requestDigest);
      if (prior) return prior;
      await requireOwner(tx, spaceId, actorUserId);
      const intent = (await tx.query<QueryResultRow>({
        name: "billing_checkout_abandon_lock_v1",
        text: "SELECT space_id,billing_owner_user_id,status FROM data.space_billing_checkout_intents WHERE checkout_intent_id = $1 FOR UPDATE",
        values: [intentId], maxRows: 1,
      }))[0];
      if (!intent || intent.space_id !== spaceId) throw new BillingControlError("billing_checkout_expired", 409, "Billing checkout session is no longer active");
      if (intent.billing_owner_user_id !== actorUserId) throw new BillingControlError("billing_owner_required", 403, "Space owner permission is required for billing");
      const active = intent.status === "pending" || intent.status === "created";
      if (active) await tx.query({ name: "billing_checkout_abandon_v1",
        text: "UPDATE data.space_billing_checkout_intents SET status = 'expired',expires_at = $2,updated_at = $2 WHERE checkout_intent_id = $1",
        values: [intentId, now], maxRows: 0 });
      const result = active ? { abandoned: true } : { abandoned: false, replayed: true };
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-abandon-checkout-intent", requestDigest, result, aggregateId: intentId, now });
      return result;
    });
  }

  async applyProviderEvent(input: {
    requestId: string; commandId: string; providerEventId: string; eventType: string;
    payloadDigest: string; eventCreatedAt: string; subscription: BillingSubscriptionFact;
  }) {
    const requestId = text(input.requestId, "requestId", 200), commandId = text(input.commandId, "commandId");
    const providerEventId = text(input.providerEventId, "providerEventId"), eventType = text(input.eventType, "eventType", 160);
    const payloadDigest = text(input.payloadDigest, "payloadDigest", 128), eventCreatedAt = text(input.eventCreatedAt, "eventCreatedAt", 64);
    const { subscription } = input, provider = subscription.billingProvider ?? "stripe";
    if (!["stripe", "apple", "google"].includes(provider) || (STORE_PROVIDERS.includes(provider) && !subscription.currentPeriodEnd)) {
      throw new BillingControlError("invalid_billing_event", 400, "Invalid billing provider fact");
    }
    const spaceId = text(subscription.spaceId, "subscription.spaceId");
    const ownerUserId = text(subscription.billingOwnerUserId, "subscription.billingOwnerUserId");
    const subscriptionId = text(subscription.id, "subscription.id"), customerId = text(subscription.customerId, "subscription.customerId");
    const priceId = text(subscription.priceId, "subscription.priceId");
    if (!/^[0-9a-f]{64}$/u.test(payloadDigest) || !Number.isFinite(Date.parse(eventCreatedAt)) ||
        !STRIPE_SUBSCRIPTION_STATUSES.includes(subscription.status) ||
        !Number.isSafeInteger(subscription.quantity) || subscription.quantity < 1 || subscription.quantity > 99) {
      throw new BillingControlError("invalid_billing_event", 400, "Billing provider event is invalid");
    }
    if (provider === "stripe") {
      const spaces = await this.database.transaction({ requestId, operation: "billing.provider-event.locate" },
        tx => tx.query({ name: "billing_provider_event_space_v1", text: "SELECT space_id FROM data.spaces WHERE space_id = $1 LIMIT 1", values: [spaceId], maxRows: 1 }));
      if (!spaces[0]) return { ignoredMissingSpace: true };
    }
    const requestDigest = await hash(input), now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.provider-event.apply", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      const owners = await tx.query<QueryResultRow & { role: string }>({ name: "billing_provider_event_owner_v1",
        text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", values: [spaceId, ownerUserId], maxRows: 1 });
      if (owners[0]?.role !== "owner") throw new BillingControlError("invalid_billing_event", 400, "Billing subscription metadata is not bound to the current Space owner");
      const priorCommand = await replay(tx, spaceId, commandId, "billing-apply-provider-event", requestDigest);
      if (priorCommand) return priorCommand;
      const receipt = (await tx.query<QueryResultRow>({ name: "billing_provider_event_receipt_v1",
        text: "SELECT payload_digest FROM data.space_billing_webhook_events WHERE space_id = $1 AND provider_event_id = $2 LIMIT 1",
        values: [spaceId, providerEventId], maxRows: 1 }))[0];
      if (receipt) {
        if (receipt.payload_digest !== payloadDigest) throw new BillingControlError("billing_event_replay_mismatch", 409, "Billing event id was replayed with different contents");
        const result = { replayed: true, ...(await summary(tx, spaceId, ownerUserId)) };
        await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-provider-event", requestDigest, result, aggregateId: providerEventId, now });
        return result;
      }
      await tx.query({
        name: "billing_provider_event_cleanup_v1",
        text: `DELETE FROM data.space_billing_webhook_events WHERE (space_id,provider_event_id) IN (
          SELECT space_id,provider_event_id FROM data.space_billing_webhook_events WHERE expires_at <= $1 ORDER BY expires_at LIMIT 100)`,
        values: [now], maxRows: 100,
      });
      const existing = await lockSubscription(tx, "billing_provider_event_subscription_lock_v1", spaceId);
      const incomingCanEntitle = ["active", "trialing", "past_due"].includes(subscription.status);
      if (existing && existing.provider_subscription_id !== subscriptionId && existing.billing_provider !== GRANT_PROVIDER &&
          subscriptionEntitled(existing, Date.parse(now)) && incomingCanEntitle) {
        throw new BillingControlError("billing_subscription_conflict", 409, "This Space already has a different active billing subscription");
      }
      const unrelatedTerminal = existing && (existing.provider_subscription_id !== subscriptionId || (existing.billing_provider ?? "stripe") !== provider) && !incomingCanEntitle;
      const stale = unrelatedTerminal || (existing && new Date(existing.provider_event_created_at as Date | string).getTime() > Date.parse(eventCreatedAt));
      await tx.query({
        name: "billing_provider_event_receipt_insert_v1",
        text: `INSERT INTO data.space_billing_webhook_events
          (space_id,provider_event_id,event_type,payload_digest,outcome,expires_at,processed_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        values: [spaceId, providerEventId, eventType, payloadDigest, stale ? "ignored_stale" : "processed",
          new Date(Date.parse(now) + WEBHOOK_TTL_MS).toISOString(), now], maxRows: 0,
      });
      let result: Record<string, unknown>;
      if (stale) {
        result = { ignoredStale: true, ...(await summary(tx, spaceId, ownerUserId)) };
      } else {
        const priorGrace = existing && existing.provider_subscription_id === subscriptionId && existing.status === "past_due" && existing.grace_until
          ? new Date(existing.grace_until as Date | string).toISOString() : null;
        const graceUntil = subscription.status !== "past_due" ? null : priorGrace ?? new Date(Date.parse(now) + PAST_DUE_GRACE_MS).toISOString();
        await tx.query({
          name: "billing_provider_event_subscription_upsert_v1",
          text: `${SUBSCRIPTION_UPSERT_HEAD} VALUES ($1,$2,$3,$4,$5,'pro',$6,$7,$8,$9,$10,$11,1,$12,$12,$13) ${SUBSCRIPTION_UPSERT_CONFLICT}`,
          values: [spaceId, ownerUserId, customerId, subscriptionId, priceId, subscription.status, subscription.quantity,
            subscription.currentPeriodEnd, subscription.cancelAtPeriodEnd, graceUntil, eventCreatedAt, now, provider], maxRows: 0,
        });
        if (subscription.checkoutIntentId) await tx.query({
          name: "billing_provider_event_checkout_complete_v1",
          text: "UPDATE data.space_billing_checkout_intents SET status = 'completed',completed_at = $3,updated_at = $3 WHERE checkout_intent_id = $1 AND space_id = $2",
          values: [text(subscription.checkoutIntentId, "subscription.checkoutIntentId"), spaceId, now], maxRows: 0,
        });
        result = { applied: true, ...(await summary(tx, spaceId, ownerUserId)) };
      }
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-provider-event", requestDigest, result, aggregateId: providerEventId, now });
      return result;
    });
  }

  /** Gives a Space complimentary Pro until `periodEnd`; refuses Spaces with an existing live subscription. */
  async applyGrant(input: {
    requestId: string; grantId: string; spaceId: string; userId: string; periodEnd: string;
  }): Promise<{ seatQuantity: number; billing: Record<string, unknown> }> {
    const requestId = text(input.requestId, "requestId", 200), spaceId = text(input.spaceId, "spaceId");
    const userId = text(input.userId, "userId"), grantId = text(input.grantId, "grantId"), periodEnd = text(input.periodEnd, "periodEnd");
    if (!Number.isFinite(Date.parse(periodEnd))) throw new BillingControlError("invalid_billing_request", 400, "periodEnd is invalid");
    const subscriptionId = `grant:${grantId}`, commandId = subscriptionId;
    const requestDigest = await hash({ grantId, spaceId, userId, periodEnd }), now = new Date().toISOString();
    return this.spaces.transaction(requestId, "billing.grant.apply", spaceId, async (tx) => {
      await lockBillingSpace(tx, spaceId);
      await requireOwner(tx, spaceId, userId);
      const prior = await replay(tx, spaceId, commandId, "billing-apply-grant", requestDigest);
      if (prior) return prior as { seatQuantity: number; billing: Record<string, unknown> };
      if (Date.parse(periodEnd) <= Date.parse(now)) throw new BillingControlError("billing_grant_expired", 409, "The complimentary period has ended");
      const existing = await lockSubscription(tx, "billing_grant_subscription_lock_v1", spaceId);
      if (existing && existing.provider_subscription_id !== subscriptionId &&
          (subscriptionEntitled(existing, Date.parse(now)) ||
            (existing.billing_provider !== GRANT_PROVIDER && !["canceled", "incomplete_expired"].includes(String(existing.status))))) {
        throw new BillingControlError("billing_subscription_active", 409, "This Space already has an active Pro subscription");
      }
      const seatQuantity = Math.max(1, await countBillableSeats(tx, "billing_grant_seats_v1", spaceId));
      if (seatQuantity > BILLING_GRANT_MAX_SEATS) throw new BillingControlError("billing_grant_too_many_seats", 409, `A grant covers at most ${BILLING_GRANT_MAX_SEATS} seats`);
      await tx.query({
        name: "billing_grant_subscription_upsert_v1",
        text: `${SUBSCRIPTION_UPSERT_HEAD} VALUES ($1,$2,$2,$3,'grant','pro','active',$4,$5,true,NULL,$6,1,$6,$6,'grant') ${SUBSCRIPTION_UPSERT_CONFLICT}`,
        values: [spaceId, userId, subscriptionId, seatQuantity, periodEnd, now], maxRows: 0,
      });
      const result = { seatQuantity, billing: await summary(tx, spaceId, userId) };
      await commitBillingMutation(tx, { spaceId, commandId, kind: "billing-apply-grant", requestDigest, result, aggregateId: subscriptionId, now });
      return result;
    });
  }

  private intentView(row: QueryResultRow, spaceId: string) {
    return compact({
      id: row.checkout_intent_id, spaceId, interval: row.billing_interval,
      seatQuantity: Number(row.seat_quantity), expiresAt: row.expires_at,
      providerCheckoutSessionId: row.provider_checkout_session_id || undefined,
    });
  }
}
