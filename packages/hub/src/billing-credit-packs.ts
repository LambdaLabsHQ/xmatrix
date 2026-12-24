import {
  PostgresAiCreditLedger,
  PostgresAiCreditPackRepository,
  PostgresCreditPackRepository,
  type AiCreditPackKind,
  type AiCreditPackPayment,
  type CreditPackPayment,
} from "@xmatrix/db";
import type { Env } from "./types";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import { StripeBillingError, retrieveStripeCheckoutSession } from "./billing-stripe";

export function creditPackRepository(env: Env): PostgresCreditPackRepository {
  return new PostgresCreditPackRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-credit-packs", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }), postgresAuthorityShardId(env, "billing"));
}

/**
 * Shared PostgreSQL dual-pool AI Credits ledger for Track C (`DocAiLedger`).
 * @dormant Wired into `registerDocAiRoutes` once Track C (#4142) lands on `beta`.
 */
export function aiCreditLedger(env: Env): PostgresAiCreditLedger {
  return new PostgresAiCreditLedger(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-ai-credits", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }), postgresAuthorityShardId(env, "billing"));
}

export function aiCreditPackRepository(env: Env): PostgresAiCreditPackRepository {
  return new PostgresAiCreditPackRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-ai-credit-packs", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }), postgresAuthorityShardId(env, "billing"));
}

/** The provider read, never the browser or webhook snapshot, proves payment. */
export function creditPackPayment(session: Record<string, unknown>): CreditPackPayment {
  const metadata = session.metadata as Record<string, unknown> | undefined;
  if (session.mode !== "payment" || session.status !== "complete" || session.payment_status !== "paid" ||
    metadata?.xmatrix_purchase_kind !== "credit_pack" || session.currency !== "usd" || session.amount_subtotal !== 1_000 ||
    typeof session.id !== "string" || typeof metadata.xmatrix_space_id !== "string" ||
    typeof metadata.xmatrix_billing_owner_user_id !== "string" || typeof metadata.xmatrix_checkout_intent_id !== "string" ||
    session.client_reference_id !== metadata.xmatrix_checkout_intent_id) {
    throw new StripeBillingError("Credit pack payment could not be verified");
  }
  return { sessionId: session.id, spaceId: metadata.xmatrix_space_id,
    ownerUserId: metadata.xmatrix_billing_owner_user_id, purchaseId: metadata.xmatrix_checkout_intent_id,
    amountCents: 1_000, currency: session.currency };
}

/** Verified one-time Stripe payment for Space shared AI credit packs ($10 monthly / $13 permanent). */
export function aiCreditPackPayment(session: Record<string, unknown>): AiCreditPackPayment {
  const metadata = session.metadata as Record<string, unknown> | undefined;
  const packKind = metadata?.xmatrix_ai_pack_kind;
  const expectedAmount = packKind === "monthly" ? 1_000 : packKind === "permanent" ? 1_300 : -1;
  if (
    session.mode !== "payment" ||
    session.status !== "complete" ||
    session.payment_status !== "paid" ||
    metadata?.xmatrix_purchase_kind !== "ai_credit_pack" ||
    (packKind !== "monthly" && packKind !== "permanent") ||
    session.currency !== "usd" ||
    session.amount_subtotal !== expectedAmount ||
    typeof session.id !== "string" ||
    typeof metadata.xmatrix_space_id !== "string" ||
    typeof metadata.xmatrix_billing_owner_user_id !== "string" ||
    typeof metadata.xmatrix_checkout_intent_id !== "string" ||
    session.client_reference_id !== metadata.xmatrix_checkout_intent_id
  ) {
    throw new StripeBillingError("AI credit pack payment could not be verified");
  }
  return {
    sessionId: session.id,
    spaceId: metadata.xmatrix_space_id,
    ownerUserId: metadata.xmatrix_billing_owner_user_id,
    purchaseId: metadata.xmatrix_checkout_intent_id,
    packKind: packKind as AiCreditPackKind,
    amountCents: expectedAmount,
    currency: session.currency,
  };
}

export async function settleCreditPack(env: Env, sessionId: string, owner?: { spaceId: string; userId: string }) {
  const payment = creditPackPayment(await retrieveStripeCheckoutSession(env.STRIPE_SECRET_KEY!, sessionId));
  if (owner && (payment.spaceId !== owner.spaceId || payment.ownerUserId !== owner.userId)) {
    throw new StripeBillingError("Credit pack payment belongs to another Space or owner");
  }
  return creditPackRepository(env).settle(crypto.randomUUID(), payment);
}

export async function settleAiCreditPack(env: Env, sessionId: string, owner?: { spaceId: string; userId: string }) {
  const payment = aiCreditPackPayment(await retrieveStripeCheckoutSession(env.STRIPE_SECRET_KEY!, sessionId));
  if (owner && (payment.spaceId !== owner.spaceId || payment.ownerUserId !== owner.userId)) {
    throw new StripeBillingError("AI credit pack payment belongs to another Space or owner");
  }
  return aiCreditPackRepository(env).settle(crypto.randomUUID(), payment);
}
