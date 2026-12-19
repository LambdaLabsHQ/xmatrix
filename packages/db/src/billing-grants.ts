import type { QueryResultRow } from "pg";

import type { AuthorityDatabase } from "./contracts.js";
import { BILLING_GRANT_DAYS, BillingControlError, PostgresBillingRepository } from "./billing-control.js";

/** Grants any operator may give in one UTC day, across everyone. */
export const BILLING_GRANT_DAILY_LIMIT = 20;

export interface BillingGrant {
  grantId: string;
  userId: string;
  spaceId: string | null;
  reference: string;
  reason: string;
  actor: string;
  seatQuantity: number | null;
  periodEnd: string | null;
  sentAt: string | null;
  status: "issued" | "claiming" | "applied";
  createdAt: string;
}

interface GrantRow extends QueryResultRow {
  grant_id: string; user_id: string; space_id: string | null; reference: string; reason: string;
  actor: string; seat_quantity: number | string | null; period_end: Date | string | null;
  code_sent_at: Date | string | null; created_at: Date | string;
}

const iso = (value: Date | string) => new Date(value).toISOString();
const view = (row: GrantRow): BillingGrant => ({
  grantId: row.grant_id, userId: row.user_id, spaceId: row.space_id, reference: row.reference,
  reason: row.reason, actor: row.actor, seatQuantity: row.seat_quantity === null ? null : Number(row.seat_quantity),
  status: row.seat_quantity !== null ? "applied" : row.space_id ? "claiming" : "issued",
  sentAt: row.code_sent_at && iso(row.code_sent_at),
  periodEnd: row.period_end && iso(row.period_end), createdAt: iso(row.created_at),
});

function field(value: unknown, name: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new BillingControlError("invalid_billing_grant", 400, `${name} is invalid`);
  }
  return value.trim();
}

/** The global ledger owns code issuance and selects exactly one Space shard. */
export class PostgresBillingGrantRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly billing: PostgresBillingRepository) {
    if (database.cacheMode !== "disabled") throw new BillingControlError("cached_authority_forbidden", 500, "Billing grants require uncached authority");
  }

  async read(requestId: string, userId: string): Promise<BillingGrant | null> {
    return this.database.transaction({ requestId, operation: "billing.grant.read" }, async (tx) => {
      const rows = await tx.query<GrantRow>({ name: "billing_grant_by_user_v1",
        text: "SELECT * FROM control.billing_grants WHERE user_id=$1 LIMIT 1", values: [userId], maxRows: 1 });
      return rows[0] ? view(rows[0]) : null;
    });
  }

  async issue(input: {
    requestId: string; userId: string; reference: unknown; reason: unknown; actor: string;
    digest: string; resend: boolean;
  }): Promise<{ grant: BillingGrant; send: boolean }> {
    const userId = field(input.userId, "userId", 300);
    const reference = field(input.reference, "reference", 500);
    const reason = field(input.reason, "reason", 1000);
    const actor = field(input.actor, "actor", 300);
    return this.database.transaction({ requestId: input.requestId, operation: "billing.grant.issue" }, async (tx) => {
      await tx.query({ name: "billing_grant_lock_v1",
        text: "SELECT pg_advisory_xact_lock(hashtextextended('billing-grants',0))", values: [], maxRows: 1 });
      const existing = await tx.query<GrantRow>({ name: "billing_grant_issue_existing_v1",
        text: "SELECT * FROM control.billing_grants WHERE user_id=$1 OR reference=$2 LIMIT 2 FOR UPDATE",
        values: [userId, reference], maxRows: 2 });
      const same = existing.find(row => row.user_id === userId && row.reference === reference);
      if (same) {
        if (!input.resend) return { grant: view(same), send: false };
        if (same.space_id !== null) throw new BillingControlError(
          "billing_grant_already_used", 409, "This code has already been claimed");
        const rows = await tx.query<GrantRow>({ name: "billing_grant_resend_v1",
          text: `UPDATE control.billing_grants SET code_digest=$2, code_issued_at=clock_timestamp(), code_sent_at=NULL
            WHERE grant_id=$1 AND code_issued_at <= clock_timestamp() - interval '1 minute' RETURNING *`,
          values: [same.grant_id, input.digest], maxRows: 1 });
        if (!rows[0]) throw new BillingControlError("billing_grant_recent", 429, "Wait a minute before sending another code");
        return { grant: view(rows[0]), send: true };
      }
      if (existing.some(row => row.user_id === userId)) throw new BillingControlError(
        "billing_grant_already_used", 409, "This person has already received a reward");
      if (existing.length) throw new BillingControlError(
        "billing_grant_reference_used", 409, "This feedback has already earned a reward");
      if (input.resend) throw new BillingControlError("billing_grant_missing", 404, "No code to resend");
      const today = await tx.query<{ count: string | number }>({ name: "billing_grant_daily_count_v1",
        text: "SELECT COUNT(*) AS count FROM control.billing_grants WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'",
        values: [], maxRows: 1 });
      if (Number(today[0]!.count) >= BILLING_GRANT_DAILY_LIMIT) throw new BillingControlError(
        "billing_grant_daily_limit", 429, `At most ${BILLING_GRANT_DAILY_LIMIT} codes can be issued per UTC day`, true);
      const rows = await tx.query<GrantRow>({ name: "billing_grant_issue_v1",
        text: `INSERT INTO control.billing_grants
          (grant_id,user_id,reference,reason,actor,code_digest,code_issued_at)
          VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,clock_timestamp()) RETURNING *`,
        values: [userId, reference, reason, actor, input.digest], maxRows: 1 });
      return { grant: view(rows[0]!), send: true };
    });
  }

  async markSent(requestId: string, grantId: string, digest: string): Promise<BillingGrant> {
    return this.database.transaction({ requestId, operation: "billing.grant.sent" }, async (tx) => {
      const rows = await tx.query<GrantRow>({ name: "billing_grant_sent_v1",
        text: `UPDATE control.billing_grants SET code_sent_at=clock_timestamp()
          WHERE grant_id=$1 AND code_digest=$2 RETURNING *`, values: [grantId, digest], maxRows: 1 });
      if (!rows[0]) throw new BillingControlError("billing_grant_replaced", 409, "A newer code was issued");
      return view(rows[0]);
    });
  }

  async redeem(input: { requestId: string; userId: string; spaceId: string; digest: string }) {
    const { requestId, userId, digest } = input;
    const spaceId = field(input.spaceId, "spaceId", 300);
    // Pin a single destination and period before crossing the shard boundary.
    // An uncertain commit can only resume that same command, even after a restart.
    const claim = await this.database.transaction({ requestId, operation: "billing.grant.claim" }, async (tx) => {
      const [row] = await tx.query<GrantRow & { busy: boolean }>({ name: "billing_grant_code_v1",
        text: `SELECT *,period_end > clock_timestamp() + make_interval(days => $3) - interval '30 seconds' AS busy
          FROM control.billing_grants WHERE user_id=$1 AND code_digest=$2 FOR UPDATE`,
        values: [userId, digest, BILLING_GRANT_DAYS], maxRows: 1 });
      if (!row) throw new BillingControlError("billing_code_invalid", 400, "Check the code and sign in with the account that received it.");
      if (row.space_id && row.space_id !== spaceId) throw new BillingControlError(
        "billing_code_claimed", 409, "This code has already been claimed for another Space.");
      if (row.seat_quantity !== null) return null;
      if (row.busy) throw new BillingControlError(
        "billing_code_busy", 409, "Redemption in progress. Check this Space again in 30 seconds.", true);
      const [reserved] = await tx.query<GrantRow>({ name: "billing_grant_pin_v1",
        text: `UPDATE control.billing_grants SET space_id=$2, claim_attempt=$3,
          period_end=COALESCE(period_end,clock_timestamp() + make_interval(days => $4))
          WHERE grant_id=$1 RETURNING *`,
        values: [row.grant_id, spaceId, requestId, BILLING_GRANT_DAYS], maxRows: 1 });
      return { grantId: row.grant_id, first: row.space_id === null, periodEnd: iso(reserved!.period_end!) };
    });
    if (!claim) return;
    const { grantId, first, periodEnd } = claim;
    let applied;
    try {
      applied = await this.billing.applyGrant({ requestId, grantId, spaceId, userId, periodEnd });
    } catch (error) {
      // Only a definitive refusal of the sole attempt can unpin a code.
      if (first && error instanceof BillingControlError && !error.retryable && error.status < 500) {
        await this.database.transaction({ requestId, operation: "billing.grant.unpin" }, (tx) =>
          tx.query({ name: "billing_grant_unpin_v1",
            text: `UPDATE control.billing_grants SET space_id=NULL,period_end=NULL,claim_attempt=NULL
              WHERE grant_id=$1 AND claim_attempt=$2`, values: [grantId, requestId], maxRows: 0 }));
      }
      throw error;
    }
    await this.database.transaction({ requestId, operation: "billing.grant.finish" }, (tx) =>
      tx.query({ name: "billing_grant_finish_v1",
        text: `UPDATE control.billing_grants SET seat_quantity=$2,claim_attempt=NULL
          WHERE grant_id=$1 AND space_id=$3 AND seat_quantity IS NULL`,
        values: [grantId, applied.seatQuantity, spaceId], maxRows: 0 }));
  }
}
