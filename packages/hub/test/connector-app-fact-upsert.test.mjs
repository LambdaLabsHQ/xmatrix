import assert from "node:assert/strict";
import test from "node:test";
import { EVENT_CARD_METADATA_KEY } from "@xmatrix/protocol";
import { appendToRoutes, connectorFactMessageId } from "../src/connectors/event-ingress.ts";
import { stripeEvent } from "../src/connectors/stripe-event.ts";
import { receiveVercelDelivery } from "../src/connectors/vercel-events.ts";
import { githubRepositoryWebhookEvent } from "../src/github-subscription-domain.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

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

  // 2. Vercel deployment transitions share one deployment factKey and monotonic factRank.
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
  assert.ok(res2.events[0].factRank > res1.events[0].factRank);
});

test("GitHub repository release webhooks emit unified EventCard + factKey/factRank in-place upsert", async () => {
  const appended = [];
  const wakes = [];
  const route = {
    relationId: "r-rel",
    installationId: "42",
    sourceRef: "github:repo:lambdalabshq/xmatrix",
    sourceKind: "repository",
    createdAt: "2026-01-01T00:00:00.000Z",
    spaceId: "space-1",
    channelId: "ch-rel-1",
    connectionId: "conn-1",
    authorityRootUserId: "user-1",
    features: ["releases"],
  };
  const sendRelease = (delivery, action, htmlUrl, tagName) =>
    dispatchProductGitHubWebhook({
      env: {},
      event: "release",
      delivery,
      payload: {
        installation: { id: 42 },
        action,
        repository: { name: "xmatrix", owner: { login: "LambdaLabsHQ" }, private: false, visibility: "public" },
        release: { id: 777001, name: "xMatrix v5.0.5-beta.18", tag_name: tagName, html_url: htmlUrl },
      },
    }, {
      exposure: { channel: async () => ({ id: "ch-rel-1", spaceId: "space-1", mode: "open" }), openParticipation: async () => true },
      resolveRoutes: async () => [route],
      delegated: async () => true,
      wake: async (_env, input) => { wakes.push(input); },
      append: async (_env, _channelId, command) => {
        appended.push(command);
        return Response.json({ ok: true, mode: action === "created" ? "unchanged" : "edited" });
      },
    });

  await sendRelease("d-pub", "published", "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18", "xmatrix-v5.0.5-beta.18");
  await sendRelease("d-pre", "prereleased", "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-abc", "untagged-abc");
  await sendRelease("d-cre", "created", "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/untagged-abc", "untagged-abc");

  assert.equal(appended.length, 3);
  const expectedId = connectorFactMessageId("github", "release:lambdalabshq/xmatrix:777001", "ch-rel-1");
  assert.equal(appended[0].messageId, expectedId);
  assert.equal(appended[1].messageId, expectedId);
  assert.equal(appended[2].messageId, expectedId);
  assert.equal(appended[0].upsertFact, true);
  assert.equal(appended[0].residual.appMetadata.xmatrixFactRank, 30);
  assert.equal(appended[1].residual.appMetadata.xmatrixFactRank, 20);
  assert.equal(appended[2].residual.appMetadata.xmatrixFactRank, 10);
  assert.equal(appended[0].residual.appMetadata[EVENT_CARD_METADATA_KEY].tone, "good");
  assert.equal(appended[0].residual.appMetadata[EVENT_CARD_METADATA_KEY].provider, "github");
  assert.equal(appended[0].residual.appMetadata[EVENT_CARD_METADATA_KEY].link.url,
    "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18");
  // Stale `unchanged` upserts do not wake resting instances.
  assert.equal(wakes.length, 2);

  // Code scanning EventCards never copy untrusted SARIF text or attacker URLs.
  const alertEvent = githubRepositoryWebhookEvent("code_scanning_alert", {
    action: "created",
    alert: { number: 97, html_url: "https://attacker.invalid/", rule: { description: "secret" } },
  }, { owner: "acme", repo: "app", url: "https://github.com/acme/app" });
  assert.equal(alertEvent.factKey, "code_scanning_alert:acme/app:97");
  assert.equal(alertEvent.card.tone, "bad");
  assert.equal(alertEvent.card.link.url, "https://github.com/acme/app/security/code-scanning/97");
  assert.equal(JSON.stringify(alertEvent.card).includes("secret"), false);
});

test("dispatchProductMessageAppend prevents out-of-order lower xmatrixFactRank from regressing a fact block", async () => {
  let storedMeta;
  const load = await compileCommonJsSourceModule(new URL("../src/product-message-append.ts", import.meta.url));
  const { dispatchProductMessageAppend } = load((specifier) => {
    if (specifier === "./channel-messages") {
      return {
        appendChannelMessage: async () => ({}),
        channelMessageResult: async (fn) => ({ ok: true, payload: await fn() }),
        upsertChannelAppFact: async (_env, input) => {
          const outcome = input.merge(storedMeta);
          if (!outcome.unchanged) storedMeta = outcome.appMetadata;
          return { ok: true, mode: outcome.unchanged ? "unchanged" : "edited", messageId: input.messageId, outcome };
        },
      };
    }
    return {};
  });

  const makeCmd = (eventId, rank, body) => ({
    commandId: `cmd:${eventId}`,
    messageId: "app:github:fact:release:acme/app:1:ch-1",
    appAuthorId: "github",
    principal: { kind: "user", id: "u-1" },
    upsertFact: true,
    body,
    residual: { appMetadata: { xmatrixFactKey: "release:acme/app:1", xmatrixFactEventId: eventId, xmatrixFactRank: rank } },
  });

  const first = await (await dispatchProductMessageAppend({}, "ch-1", makeCmd("evt-pub", 30, "published"))).json();
  assert.equal(first.mode, "edited");
  assert.equal(storedMeta.xmatrixFactRank, 30);

  const stale = await (await dispatchProductMessageAppend({}, "ch-1", makeCmd("evt-pre", 20, "prereleased"))).json();
  assert.equal(stale.mode, "unchanged");
  assert.equal(storedMeta.xmatrixFactRank, 30);
  assert.equal(storedMeta.xmatrixFactEventId, "evt-pub");
});
