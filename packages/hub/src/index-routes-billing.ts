import { grantCodeDigest } from "./billing-grant-code";
import { grantRecipient, grantRepositories } from "./index-routes-billing-grants";
import { spaceBilling } from "@xmatrix/billing";
import { platformAdminSpaceId } from "./admin-platform-access";
import { Hono, type Context } from "hono";
import type { Env } from "./types";
import { billingReadSubject, agentSpaceStatus } from "./billing-read-access";
import { aiCreditPackRepository, creditPackRepository, settleAiCreditPack, settleCreditPack } from "./billing-credit-packs";
import {
  productCommandId,
  readBoundedRequestBody,
  requireLiveAgentRun,
  requestErrorResponse,
} from "./index-shared";
import { hubRouter, PRIVATE_NO_STORE } from "./route-helpers";
import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  retrieveStripeCheckoutSession,
  retrieveStripeSubscription,
  StripeBillingError,
  stripeBillingErrorStatus,
  stripeCheckoutReturnUrls,
  stripeCheckoutSessionFact,
  stripeCreditPackProduct,
  stripeSubscriptionFact,
  stripeWebhookSubscriptionId,
  updateStripeSubscriptionPlan,
  updateStripeSubscriptionSeats,
  verifyStripeWebhookSignature,
} from "./billing-stripe";
import { ControlError, PostgresBillingRepository, type AiCreditPackKind } from "@xmatrix/db";
import type { PaidBillingPlan } from "@xmatrix/billing";
import { sha256Hex } from "@xmatrix/protocol";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId, postgresControlErrorResponse } from "./postgres-authority-http";

const MAX_STRIPE_WEBHOOK_BYTES = 1_048_576;
const MAX_BILLING_REQUEST_BYTES = 8_192;
type BillingContext = Context<{ Bindings: Env }>;

/** Billing facts live with their Space on its shard. */
function billingRepository(env: Env): PostgresBillingRepository {
  const shardId = postgresAuthorityShardId(env, "billing");
  return new PostgresBillingRepository(createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-billing", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }), shardId);
}

function configuredPrice(env: Env, plan: PaidBillingPlan, interval: unknown): string | undefined {
  if (plan === "business") {
    return interval === "month" ? env.STRIPE_BUSINESS_MONTHLY_PRICE_ID?.trim() :
      interval === "year" ? env.STRIPE_BUSINESS_ANNUAL_PRICE_ID?.trim() : undefined;
  }
  return interval === "month" ? env.STRIPE_PRO_MONTHLY_PRICE_ID?.trim() :
    interval === "year" ? env.STRIPE_PRO_ANNUAL_PRICE_ID?.trim() : undefined;
}

function resolveStripePlanFromPriceId(env: Env, priceId: string): PaidBillingPlan | null {
  const proPrices = new Set([
    env.STRIPE_PRO_MONTHLY_PRICE_ID?.trim(),
    env.STRIPE_PRO_ANNUAL_PRICE_ID?.trim(),
  ].filter((value): value is string => Boolean(value)));
  if (proPrices.has(priceId)) return "pro";
  const businessPrices = new Set([
    env.STRIPE_BUSINESS_MONTHLY_PRICE_ID?.trim(),
    env.STRIPE_BUSINESS_ANNUAL_PRICE_ID?.trim(),
  ].filter((value): value is string => Boolean(value)));
  if (businessPrices.has(priceId)) return "business";
  return null;
}

function businessPlanConfigured(env: Env): boolean {
  return Boolean(env.STRIPE_BUSINESS_MONTHLY_PRICE_ID?.trim() || env.STRIPE_BUSINESS_ANNUAL_PRICE_ID?.trim());
}

function billingConfigurationError() {
  return { error: "Billing is temporarily unavailable because Stripe is not configured", code: "billing_not_configured" };
}

function billingUrlResponse(c: BillingContext, field: "checkoutUrl" | "portalUrl", url: string): Response {
  return c.json({ [field]: url });
}

function billingRouteError(c: BillingContext, error: unknown): Response {
  if (error instanceof StripeBillingError) {
    return c.json(
      { error: error.message, ...(error.providerCode ? { code: error.providerCode } : {}) },
      stripeBillingErrorStatus(error),
    );
  }
  return requestErrorResponse(c, error);
}

function billingAppOrigin(env: Env): string | undefined {
  const configured = env.APP_URL?.trim();
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    return url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

async function readBillingJson(request: Request): Promise<Record<string, unknown>> {
  const buffer = await readBoundedRequestBody(request, MAX_BILLING_REQUEST_BYTES);
  if (buffer === null) throw new StripeBillingError("Billing request is too large");
  const raw = new TextDecoder().decode(buffer).trim();
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("not an object");
    return value as Record<string, unknown>;
  } catch {
    throw new StripeBillingError("Billing request is invalid");
  }
}

function webhookEvent(value: unknown): { id: string; type: string; createdAt: string; object: Record<string, unknown> } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new StripeBillingError("Stripe event is invalid");
  const event = value as Record<string, unknown>;
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new StripeBillingError("Stripe event data is invalid");
  const object = (data as Record<string, unknown>).object;
  const created = Number(event.created);
  if (typeof event.id !== "string" || !event.id || typeof event.type !== "string" || !event.type ||
      !Number.isSafeInteger(created) || created <= 0 || !object || typeof object !== "object" || Array.isArray(object)) {
    throw new StripeBillingError("Stripe event is invalid");
  }
  return { id: event.id, type: event.type, createdAt: new Date(created * 1_000).toISOString(), object: object as Record<string, unknown> };
}

async function applyStripeSubscription(
  env: Env,
  event: { id: string; type: string; createdAt: string },
  subscription: Record<string, unknown>,
  payloadDigest: string,
) {
  const rawFacts = stripeSubscriptionFact(subscription);
  const resolvedPlan = resolveStripePlanFromPriceId(env, rawFacts.priceId);
  if (!resolvedPlan) {
    throw new StripeBillingError("Stripe subscription uses an unapproved price");
  }
  const facts = { ...rawFacts, plan: resolvedPlan };
  return billingRepository(env).applyProviderEvent({
    requestId: crypto.randomUUID(),
    commandId: `stripe-event:${event.id}`.slice(0, 200),
    providerEventId: event.id,
    eventType: event.type,
    eventCreatedAt: event.createdAt,
    payloadDigest,
    subscription: facts,
  });
}

export function registerIndexRoutesBilling(app: Hono<{ Bindings: Env }>): void {
  // A deployment without plans has nothing to read, buy or reconcile.
  if (!spaceBilling.metered) return;
  const r = hubRouter(app, { errors: billingRouteError });

  r.get("/api/spaces/:spaceId/billing", { auth: "any", errors: "json" }, async ({ c, user: authUser }) => {
    const spaceId = c.req.param("spaceId");
    const subject = await billingReadSubject(authUser, () => requireLiveAgentRun(c.env, authUser), spaceId);
    const result = await billingRepository(c.env).readSpaceBilling({ requestId: crypto.randomUUID(),
      spaceId, actorUserId: subject.userId,
      ...(subject.agentRun ? {} : { itemize: { creditsWaived: spaceId === platformAdminSpaceId(c.env) } }) });
    if (subject.agentRun) return c.json(agentSpaceStatus(result), 200, PRIVATE_NO_STORE);
    return {
      billing: {
        ...result.billing,
        availablePlans: { business: businessPlanConfigured(c.env) },
      },
    };
  });

  r.post("/api/spaces/:spaceId/billing/redeem", {
    auth: "human",
    headers: PRIVATE_NO_STORE,
    errors: (c, error) => error instanceof ControlError ? postgresControlErrorResponse(error) : billingRouteError(c, error),
  }, async ({ c, user }) => {
    const digest = await grantCodeDigest((await readBillingJson(c.req.raw)).code);
    await grantRecipient(c.env, user.id);
    const spaceId = c.req.param("spaceId");
    const requestId = crypto.randomUUID();
    const { grants, billing } = grantRepositories(c.env);
    await grants.redeem({ requestId, userId: user.id, spaceId, digest });
    // Always read current billing, including on a retry after a lost response.
    return billing.readSpaceBilling({ requestId, spaceId, actorUserId: user.id,
      itemize: { creditsWaived: spaceId === platformAdminSpaceId(c.env) } });
  });

  r.post("/api/spaces/:spaceId/billing/checkout", { auth: "human" }, async ({ c, user: authUser }) => {
    let checkoutIntentId: string | undefined;
    try {
      const body = await readBillingJson(c.req.raw);
      const plan: PaidBillingPlan = body.plan === undefined ? "pro" : body.plan === "business" ? "business" : body.plan === "pro" ? "pro" : (() => {
        throw new StripeBillingError("plan is invalid");
      })();
      const interval = body.interval;
      const seatQuantity = body.seatQuantity;
      const priceId = configuredPrice(c.env, plan, interval);
      const publicAppOrigin = billingAppOrigin(c.env);
      if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET || !priceId || !publicAppOrigin) return c.json(billingConfigurationError(), 503);
      const spaceId = c.req.param("spaceId");
      if (interval !== "month" && interval !== "year") return c.json({ error: "interval is invalid", code: "invalid_billing_checkout" }, 400);
      const commandId = productCommandId(c.req.raw, "billing-create-checkout-intent");
      const intent = await billingRepository(c.env).createCheckoutIntent({
        requestId: commandId, commandId, spaceId, actorUserId: authUser.id, plan, interval, priceId,
        seatQuantity: Number(seatQuantity),
      });
      const checkoutIntent = intent.intent as Record<string, unknown> | undefined;
      if (!checkoutIntent || typeof checkoutIntent.id !== "string" || typeof checkoutIntent.seatQuantity !== "number" ||
          typeof checkoutIntent.expiresAt !== "string") {
        return c.json({ error: "Billing checkout could not be prepared" }, 503);
      }
      checkoutIntentId = checkoutIntent.id;
      const { successUrl, cancelUrl } = stripeCheckoutReturnUrls(publicAppOrigin, spaceId);
      const session = await createStripeCheckoutSession({
        secretKey: c.env.STRIPE_SECRET_KEY, priceId, seatQuantity: checkoutIntent.seatQuantity,
        successUrl, cancelUrl, spaceId, billingOwnerUserId: authUser.id,
        checkoutIntentId: checkoutIntent.id, expiresAt: checkoutIntent.expiresAt,
        allowPromotionCodes: interval === "month",
      });
      await billingRepository(c.env).recordCheckoutSession({ requestId: crypto.randomUUID(),
        commandId: `stripe-checkout-session:${session.id}`, intentId: checkoutIntent.id, sessionId: session.id });
      return billingUrlResponse(c, "checkoutUrl", session.url);
    } catch (error) {
      if (checkoutIntentId && error instanceof StripeBillingError) {
        const spaceId = c.req.param("spaceId");
        await billingRepository(c.env).abandonCheckoutIntent({ requestId: crypto.randomUUID(),
          commandId: `stripe-checkout-abandon:${checkoutIntentId}`, spaceId, actorUserId: authUser.id, intentId: checkoutIntentId })
          .catch(() => undefined);
      }
      throw error;
    }
  });

  r.post("/api/spaces/:spaceId/billing/portal", { auth: "human" }, async ({ c, user: authUser }) => {
    const publicAppOrigin = billingAppOrigin(c.env);
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET || !publicAppOrigin) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    const reference = await billingRepository(c.env).portalReference({ requestId: crypto.randomUUID(),
      spaceId, actorUserId: authUser.id });
    const customerId = reference.customerId;
    if (typeof customerId !== "string") return c.json({ error: "Billing subscription is unavailable" }, 503);
    const returnUrl = new URL("/billing", publicAppOrigin);
    returnUrl.searchParams.set("space", spaceId);
    const session = await createStripeBillingPortalSession({ secretKey: c.env.STRIPE_SECRET_KEY, customerId, returnUrl: returnUrl.toString() });
    return billingUrlResponse(c, "portalUrl", session.url);
  });

  r.post("/api/spaces/:spaceId/billing/seats", { auth: "human" }, async ({ c, user: authUser }) => {
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(billingConfigurationError(), 503);
    const body = await readBillingJson(c.req.raw);
    const seatQuantity = Number(body.seatQuantity);
    if (!Number.isSafeInteger(seatQuantity) || seatQuantity < 1 || seatQuantity > 99) {
      return c.json({ error: "seatQuantity must be between 1 and 99", code: "invalid_billing_request" }, 400);
    }
    const spaceId = c.req.param("spaceId");
    const commandId = productCommandId(c.req.raw, "billing-update-seats");
    const reference = await billingRepository(c.env).seatUpdateReference({
      requestId: commandId,
      spaceId,
      actorUserId: authUser.id,
      seatQuantity,
    });
    const updated = await updateStripeSubscriptionSeats({
      secretKey: c.env.STRIPE_SECRET_KEY,
      subscriptionId: reference.subscriptionId,
      seatQuantity,
      idempotencyKey: commandId,
    });
    const facts = stripeSubscriptionFact(updated);
    const payloadDigest = await sha256Hex(JSON.stringify(updated));
    await applyStripeSubscription(c.env, {
      id: `seat-update:${facts.id}:${payloadDigest}`,
      type: "customer.subscription.updated",
      createdAt: new Date().toISOString(),
    }, updated, payloadDigest);
    return billingRepository(c.env).readSpaceBilling({
      requestId: crypto.randomUUID(),
      spaceId,
      actorUserId: authUser.id,
      itemize: { creditsWaived: spaceId === platformAdminSpaceId(c.env) },
    });
  });

  r.post("/api/spaces/:spaceId/billing/plan", { auth: "human" }, async ({ c, user: authUser }) => {
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(billingConfigurationError(), 503);
    const body = await readBillingJson(c.req.raw);
    const targetPlan = body.plan;
    const interval = body.interval;
    if (targetPlan !== "pro" && targetPlan !== "business") {
      return c.json({ error: "plan must be pro or business", code: "invalid_billing_request" }, 400);
    }
    if (interval !== "month" && interval !== "year") {
      return c.json({ error: "interval must be month or year", code: "invalid_billing_request" }, 400);
    }
    const targetPriceId = configuredPrice(c.env, targetPlan, interval);
    if (!targetPriceId) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    const commandId = productCommandId(c.req.raw, "billing-update-plan");
    const reference = await billingRepository(c.env).planUpdateReference({
      requestId: commandId,
      spaceId,
      actorUserId: authUser.id,
      targetPlan,
    });
    const updated = await updateStripeSubscriptionPlan({
      secretKey: c.env.STRIPE_SECRET_KEY,
      subscriptionId: reference.subscriptionId,
      targetPriceId,
      upgrade: reference.currentPlan !== "business" && targetPlan === "business",
      idempotencyKey: commandId,
    });
    const facts = stripeSubscriptionFact(updated);
    const payloadDigest = await sha256Hex(JSON.stringify(updated));
    await applyStripeSubscription(c.env, {
      id: `plan-update:${facts.id}:${payloadDigest}`,
      type: "customer.subscription.updated",
      createdAt: new Date().toISOString(),
    }, updated, payloadDigest);
    const refreshed = await billingRepository(c.env).readSpaceBilling({
      requestId: crypto.randomUUID(),
      spaceId,
      actorUserId: authUser.id,
      itemize: { creditsWaived: spaceId === platformAdminSpaceId(c.env) },
    });
    return { billing: { ...refreshed.billing, availablePlans: { business: businessPlanConfigured(c.env) } } };
  });

  r.post("/api/spaces/:spaceId/billing/ai-credits/checkout", { auth: "human" }, async ({ c, user }) => {
    const origin = billingAppOrigin(c.env);
    const productPriceId = c.env.STRIPE_BUSINESS_MONTHLY_PRICE_ID?.trim() || c.env.STRIPE_PRO_MONTHLY_PRICE_ID?.trim();
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET || !productPriceId || !origin) return c.json(billingConfigurationError(), 503);
    const body = await readBillingJson(c.req.raw);
    const packKind = body.packKind;
    if (packKind !== "monthly" && packKind !== "permanent") {
      return c.json({ error: "packKind must be monthly or permanent", code: "invalid_ai_credit_purchase" }, 400);
    }
    const spaceId = c.req.param("spaceId");
    const repository = aiCreditPackRepository(c.env);
    const purchase = await repository.create({
      requestId: crypto.randomUUID(),
      commandId: productCommandId(c.req.raw, "ai-credit-pack-checkout"),
      spaceId,
      actorUserId: user.id,
      packKind: packKind as AiCreditPackKind,
    });
    const urls = stripeCheckoutReturnUrls(origin, spaceId);
    const session = await createStripeCheckoutSession({
      secretKey: c.env.STRIPE_SECRET_KEY,
      priceId: `ai-credit-pack-${packKind}`,
      seatQuantity: 1,
      spaceId,
      billingOwnerUserId: user.id,
      checkoutIntentId: String(purchase.purchase_id),
      expiresAt: new Date(purchase.expires_at as string | Date).toISOString(),
      successUrl: urls.successUrl.replace("checkout=success", "ai_checkout=success")
        .replace("checkout_session_id=", "ai_checkout_session_id="),
      cancelUrl: urls.cancelUrl.replace("checkout=cancelled", "ai_checkout=cancelled"),
      allowPromotionCodes: false,
      aiCreditPack: {
        packKind: packKind as AiCreditPackKind,
        credits: Number(purchase.credits),
        amountCents: Number(purchase.amount_cents),
        productId: await stripeCreditPackProduct(c.env.STRIPE_SECRET_KEY, productPriceId),
      },
    });
    await repository.record({
      requestId: crypto.randomUUID(),
      spaceId,
      purchaseId: String(purchase.purchase_id),
      sessionId: session.id,
    });
    return billingUrlResponse(c, "checkoutUrl", session.url);
  });

  r.post("/api/spaces/:spaceId/billing/ai-credits/reconcile", { auth: "human" }, async ({ c, user }) => {
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    const status = await billingRepository(c.env).readSpaceBilling({ requestId: crypto.randomUUID(), spaceId, actorUserId: user.id });
    if (!status.billing.canManage) return c.json({ error: "Space owner permission is required for billing" }, 403);
    const body = await readBillingJson(c.req.raw);
    if (typeof body.sessionId !== "string" || !/^cs_[A-Za-z0-9_]{1,240}$/.test(body.sessionId)) {
      return c.json({ error: "Checkout session is invalid" }, 400);
    }
    await settleAiCreditPack(c.env, body.sessionId, { spaceId, userId: user.id });
    const refreshed = await billingRepository(c.env).readSpaceBilling({
      requestId: crypto.randomUUID(),
      spaceId,
      actorUserId: user.id,
      itemize: { creditsWaived: spaceId === platformAdminSpaceId(c.env) },
    });
    return { billing: { ...refreshed.billing, availablePlans: { business: businessPlanConfigured(c.env) } } };
  });

  r.post("/api/spaces/:spaceId/billing/credits/checkout", { auth: "human" }, async ({ c, user }) => {
    const origin = billingAppOrigin(c.env);
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET || !c.env.STRIPE_PRO_MONTHLY_PRICE_ID || !origin) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    const repository = creditPackRepository(c.env);
    const purchase = await repository.create({ requestId: crypto.randomUUID(),
      commandId: productCommandId(c.req.raw, "credit-pack-checkout"), spaceId, actorUserId: user.id });
    const urls = stripeCheckoutReturnUrls(origin, spaceId);
    const session = await createStripeCheckoutSession({ secretKey: c.env.STRIPE_SECRET_KEY,
      priceId: "credit-pack", seatQuantity: 1, spaceId, billingOwnerUserId: user.id,
      checkoutIntentId: String(purchase.purchase_id), expiresAt: new Date(purchase.expires_at as string | Date).toISOString(),
      successUrl: urls.successUrl.replace("checkout=success", "credit_pack_checkout=success")
        .replace("checkout_session_id=", "credit_pack_session_id="),
      cancelUrl: urls.cancelUrl.replace("checkout=cancelled", "credit_pack_checkout=cancelled"),
      allowPromotionCodes: false, creditPack: { credits: Number(purchase.credits), amountCents: Number(purchase.amount_cents),
        productId: await stripeCreditPackProduct(c.env.STRIPE_SECRET_KEY, c.env.STRIPE_PRO_MONTHLY_PRICE_ID) } });
    await repository.record({ requestId: crypto.randomUUID(), spaceId,
      purchaseId: String(purchase.purchase_id), sessionId: session.id });
    return billingUrlResponse(c, "checkoutUrl", session.url);
  });

  r.post("/api/spaces/:spaceId/billing/credits/reconcile", { auth: "human" }, async ({ c, user }) => {
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    // Current membership/ownership is checked before contacting Stripe.
    const status = await billingRepository(c.env).readSpaceBilling({ requestId: crypto.randomUUID(), spaceId, actorUserId: user.id });
    if (!status.billing.canManage) return c.json({ error: "Space owner permission is required for billing" }, 403);
    const body = await readBillingJson(c.req.raw);
    if (typeof body.sessionId !== "string" || !/^cs_[A-Za-z0-9_]{1,240}$/.test(body.sessionId)) return c.json({ error: "Checkout session is invalid" }, 400);
    await settleCreditPack(c.env, body.sessionId, { spaceId, userId: user.id });
    return billingRepository(c.env).readSpaceBilling({ requestId: crypto.randomUUID(), spaceId, actorUserId: user.id });
  });

  r.post("/api/spaces/:spaceId/billing/reconcile", { auth: "human" }, async ({ c, user: authUser }) => {
    const body = await readBillingJson(c.req.raw);
    if (!c.env.STRIPE_SECRET_KEY || !c.env.STRIPE_WEBHOOK_SECRET) return c.json(billingConfigurationError(), 503);
    const spaceId = c.req.param("spaceId");
    const checkoutSessionId = typeof body.checkoutSessionId === "string" && body.checkoutSessionId.trim()
      ? body.checkoutSessionId.trim()
      : null;
    if (checkoutSessionId) {
      const reference = await billingRepository(c.env).checkoutReference({ requestId: crypto.randomUUID(),
        spaceId, actorUserId: authUser.id, sessionId: checkoutSessionId });
      const intent = reference.intent as Record<string, unknown> | undefined;
      if (!intent || intent.id === undefined || intent.providerCheckoutSessionId !== checkoutSessionId) {
        return c.json({ error: "Billing checkout session is unavailable" }, 409);
      }
      const checkout = stripeCheckoutSessionFact(await retrieveStripeCheckoutSession(c.env.STRIPE_SECRET_KEY, checkoutSessionId));
      if (checkout.status !== "complete" || checkout.id !== checkoutSessionId || checkout.spaceId !== spaceId ||
          checkout.billingOwnerUserId !== authUser.id || checkout.checkoutIntentId !== intent.id) {
        return c.json({ error: "Billing checkout session could not be verified" }, 409);
      }
      const subscription = await retrieveStripeSubscription(c.env.STRIPE_SECRET_KEY, checkout.subscriptionId);
      const payloadDigest = await sha256Hex(JSON.stringify(subscription));
      const result = await applyStripeSubscription(c.env, {
        id: `checkout-reconcile:${checkoutSessionId}:${payloadDigest}`,
        type: "checkout.session.reconciled",
        createdAt: new Date().toISOString(),
      }, subscription, payloadDigest);
      return { billing: result };
    }
    const reference = await billingRepository(c.env).portalReference({ requestId: crypto.randomUUID(),
      spaceId, actorUserId: authUser.id });
    const subscriptionId = reference.subscriptionId;
    if (typeof subscriptionId !== "string") return c.json({ error: "Billing subscription is unavailable" }, 503);
    const subscription = await retrieveStripeSubscription(c.env.STRIPE_SECRET_KEY, subscriptionId);
    const facts = stripeSubscriptionFact(subscription);
    const payloadDigest = await sha256Hex(JSON.stringify(subscription));
    const event = {
      id: `reconcile:${facts.id}:${payloadDigest}`,
      type: "subscription.reconciled",
      createdAt: new Date().toISOString(),
    };
    return { billing: await applyStripeSubscription(c.env, event, subscription, payloadDigest) };
  });

  app.post("/api/billing/stripe/webhook", async (c) => {
    try {
      if (!c.env.STRIPE_WEBHOOK_SECRET || !c.env.STRIPE_SECRET_KEY) return c.json(billingConfigurationError(), 503);
      const buffer = await readBoundedRequestBody(c.req.raw, MAX_STRIPE_WEBHOOK_BYTES);
      if (buffer === null) return c.json({ error: "Stripe webhook body is too large" }, 413);
      const body = new TextDecoder().decode(buffer);
      await verifyStripeWebhookSignature({ body, signature: c.req.header("stripe-signature") ?? null, secret: c.env.STRIPE_WEBHOOK_SECRET });
      const event = webhookEvent(JSON.parse(body));
      if (event.type === "checkout.session.completed" && event.object.mode === "payment" &&
        (event.object.metadata as Record<string, unknown> | undefined)?.xmatrix_purchase_kind === "credit_pack") {
        if (typeof event.object.id !== "string") throw new StripeBillingError("Checkout session is invalid");
        await settleCreditPack(c.env, event.object.id);
        return c.json({ received: true });
      }
      if (event.type === "checkout.session.completed" && event.object.mode === "payment" &&
        (event.object.metadata as Record<string, unknown> | undefined)?.xmatrix_purchase_kind === "ai_credit_pack") {
        if (typeof event.object.id !== "string") throw new StripeBillingError("Checkout session is invalid");
        await settleAiCreditPack(c.env, event.object.id);
        return c.json({ received: true });
      }
      if (event.type !== "customer.subscription.created" && event.type !== "customer.subscription.updated" &&
          event.type !== "customer.subscription.deleted" && event.type !== "checkout.session.completed" &&
          event.type !== "invoice.paid" && event.type !== "invoice.payment_failed") {
        return c.json({ received: true, ignored: true });
      }
      const subscriptionId = stripeWebhookSubscriptionId(event.type, event.object);
      if (typeof subscriptionId !== "string" || !subscriptionId) return c.json({ received: true, ignored: true });
      // Webhooks can be delivered out of order. Always write facts from the
      // provider's current subscription instead of the event's stale snapshot.
      const subscription = await retrieveStripeSubscription(c.env.STRIPE_SECRET_KEY, subscriptionId);
      await applyStripeSubscription(c.env, {
        ...event,
        createdAt: new Date().toISOString(),
      }, subscription, await sha256Hex(body));
      return c.json({ received: true });
    } catch (error) {
      if (error instanceof StripeBillingError) return c.json({ error: error.message }, error.retryable ? 503 : 400);
      if (error instanceof ControlError) return postgresControlErrorResponse(error);
      return c.json({ error: "Billing webhook could not be processed" }, 500);
    }
  });
}
