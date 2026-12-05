import assert from "node:assert/strict";
import test from "node:test";
import { appendToRoutes, connectorFactMessageId } from "../src/connectors/event-ingress.ts";
import { stripeEvent } from "../src/connectors/stripe-event.ts";
import { receiveVercelDelivery } from "../src/connectors/vercel-events.ts";

test("stateful connector events emit stable factKey and route via upsertFact onto one deterministic block id", async () => {
  const calls = [];
  const append = async (_env, _channelId, command) => {
    calls.push(command);
    return Response.json({ ok: true });
  };
  const route = { channelId: "ch-fact-1", authorityRootUserId: "user-1" };

  // 1. Stripe invoice lifecycle shares one stable object factKey across created -> paid.
  const invoiceFailed = stripeEvent({
    id: "evt_1",
    type: "invoice.payment_failed",
    data: { object: { id: "in_123", amount_due: 2000, currency: "usd", status: "open" } },
    livemode: true,
  });
  const invoicePaid = stripeEvent({
    id: "evt_2",
    type: "invoice.paid",
    data: { object: { id: "in_123", amount_paid: 2000, currency: "usd", status: "paid" } },
    livemode: true,
  });
  assert.equal(invoiceFailed.factKey, "object:in_123");
  assert.equal(invoicePaid.factKey, "object:in_123");

  await appendToRoutes({}, append, "stripe", invoiceFailed, [route]);
  await appendToRoutes({}, append, "stripe", invoicePaid, [route]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].messageId, connectorFactMessageId("stripe", "object:in_123", "ch-fact-1"));
  assert.equal(calls[1].messageId, calls[0].messageId, "subsequent state transitions target the exact same fact block");
  assert.equal(calls[0].upsertFact, true);
  assert.equal(calls[1].upsertFact, true);
  assert.equal(calls[0].residual.appMetadata.xmatrixFactKey, "object:in_123");
  assert.equal(calls[0].residual.appMetadata.xmatrixFactEventId, "stripe:evt_1");
  assert.equal(calls[1].residual.appMetadata.xmatrixFactEventId, "stripe:evt_2");

  // 2. Vercel deployment transitions share one deployment factKey.
  const secret = "test-vercel-secret";
  const sign = async (body) => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  };
  const bodyCreated = JSON.stringify({
    id: "uev_1",
    type: "deployment.created",
    payload: { name: "xmatrix-web", target: "production", deployment: { id: "dpl_999", url: "xmatrix-999.vercel.app" } },
  });
  const bodyReady = JSON.stringify({
    id: "uev_2",
    type: "deployment.ready",
    payload: { name: "xmatrix-web", target: "production", deployment: { id: "dpl_999", url: "xmatrix-999.vercel.app" } },
  });
  const res1 = await receiveVercelDelivery({
    rawBody: bodyCreated,
    headers: new Headers({ "x-vercel-signature": await sign(bodyCreated) }),
    url: new URL("https://hub.example/vercel"),
    credentials: { webhookSecret: secret },
  });
  const res2 = await receiveVercelDelivery({
    rawBody: bodyReady,
    headers: new Headers({ "x-vercel-signature": await sign(bodyReady) }),
    url: new URL("https://hub.example/vercel"),
    credentials: { webhookSecret: secret },
  });
  assert.equal(res1.ok, true);
  assert.equal(res2.ok, true);
  assert.equal(res1.events[0].factKey, "deployment:dpl_999");
  assert.equal(res2.events[0].factKey, "deployment:dpl_999");
});
