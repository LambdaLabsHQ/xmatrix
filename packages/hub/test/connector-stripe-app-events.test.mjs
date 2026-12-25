import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { AppControlError } from "@xmatrix/db";
import {
  HUB_ROUTES,
  connectorPermission,
} from "@xmatrix/protocol";
const protocol = {
  HUB_ROUTES,
  connectorPermission,
};
import { connectorActionCatalog } from "../src/connectors/action-catalog.ts";
import { STRIPE_ACTIONS } from "../src/connectors/actions/stripe.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { exchangeOAuthGrant, grantFieldsForgottenOnDisconnect, oauthAuthorizeUrl, oauthClient, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { stripeActionCapability } from "../src/connectors/stripe-accounts.ts";
import { handleStripeAppDelivery } from "../src/connectors/stripe-app-ingress.ts";
import { stripeEvent } from "../src/connectors/stripe-event.ts";
import { stripeAuthorizeEndpoint, stripeConnectOffered, verifyStripe } from "../src/connectors/stripe-oauth.ts";
import { handleStripePublisherDelivery } from "../src/connectors/stripe-publisher-ingress.ts";
import { usageOf } from "../src/connectors/usage.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak, hmacHex } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const secret = ["sk", "live", "fixtureNotARealKey"].join("_");
const signing = "whsec_fixtureNotARealSecret";
const publisherSigning = "whsec_fixturePublisherSecret";
const account = "acct_fixtureA";
const env = { CONNECTOR_STRIPE_CLIENT_ID: "ca_fixtureClient", CONNECTOR_STRIPE_CLIENT_SECRET: secret, CONNECTOR_STRIPE_SIGNING_SECRET: signing };
const publisherEnv = { ...env, CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID: account, CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET: publisherSigning };

const sign = (raw, key = signing, at = Math.floor(Date.now() / 1000)) => ({ header: `t=${at},v1=${hmacHex(key, `${at}.${raw}`)}`, at });
const publisherEvent = () => ({
  id: "evt_publisher1", object: "event", type: "invoice.payment_failed",
  created: Math.floor(Date.now() / 1000), livemode: true, data: { object: { id: "in_publisher1", amount: 500, currency: "usd" } },
});

function deliveryFixture(t, reply) {
  const queries = [], appends = [], retirements = [], automations = [], reads = [];
  const state = {
    connections: [{ connectionId: "space-a:stripe", spaceId: "space-a", credentialVersion: 2, grantGeneration: "11111111-1111-4111-8111-111111111111" }],
    beforeRoutes: () => {}, spaceMetadata: {},
  };
  const dependencies = {
    apps: () => ({
      async connectorEventRoutes(input) {
        state.beforeRoutes();
        return [{ channelId: `${input.connectionId}:ch`, authorityRootUserId: "owner", features: ["events"], spaceMetadata: state.spaceMetadata }];
      },
    }),
    accounts: () => ({
      async eventConnections(input) { queries.push(input); return state.connections.map(c => ({ ...c })); },
      async retireAccount(input) { retirements.push(input); return 1; },
    }),
    credentials: () => ({ async resolve() { throw new Error("platform delivery must not read a Space secret"); } }),
    grant: async (_e, _spaceId, accountId) => ({ accountId, appClientId: env.CONNECTOR_STRIPE_CLIENT_ID, generation: state.connections[0]?.grantGeneration, accessToken: "retained-account-token" }),
    async append(_e, _ch, input) { appends.push(input); return Response.json({}); },
    async events(_e, input) { automations.push(input); },
  };
  if (t && reply) {
    t.mock.restoreAll();
    t.mock.method(globalThis, "fetch", async (url, init) => {
      reads.push({ url: String(url), headers: new Headers(init.headers) });
      return reply(url, init);
    });
  }
  return { queries, appends, retirements, automations, reads, dependencies, state };
}

const sendPlatform = (payload, f, sig = sign(JSON.stringify(payload)), reqEnv = env) =>
  handleStripeAppDelivery({ env: reqEnv, request: new Request("https://hub.test/api/connectors/stripe/events", { method: "POST", body: JSON.stringify(payload), headers: { "stripe-signature": sig.header } }) }, f.dependencies);
const sendPublisher = (payload, f, sig = sign(JSON.stringify(payload), publisherSigning), reqEnv = publisherEnv) =>
  handleStripePublisherDelivery({ env: reqEnv, request: new Request("https://hub.test/api/connectors/stripe/publisher/events", { method: "POST", body: JSON.stringify(payload), headers: { "stripe-signature": sig.header } }) }, f.dependencies);

test("Stripe OAuth audience gating, code exchange, refresh rotation, and verification", async () => {
  const external = "/oauth/v2/chnlink_fixturePath/authorize";
  const acceptance = { ...env, CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH: external, CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID: "space-accept" };
  const grant = { access_token: "fixture-access", refresh_token: "fixture-refresh", stripe_user_id: account, scope: "stripe_apps", livemode: true, token_type: "bearer" };

  assert.equal(oauthClient(env, "stripe")?.clientId, "ca_fixtureClient");
  assert.equal(oauthClient({ ...env, CONNECTOR_STRIPE_SIGNING_SECRET: "" }, "stripe"), undefined);
  assert.deepEqual([stripeConnectOffered(env, "space-accept"), stripeConnectOffered(acceptance, "space-other"), stripeConnectOffered(acceptance, undefined)], [false, false, false]);
  assert.equal(stripeAuthorizeEndpoint(acceptance, "space-accept"), `https://marketplace.stripe.com${external}`);
  assert.equal(stripeAuthorizeEndpoint({ ...acceptance, CONNECTOR_STRIPE_OAUTH_PUBLIC: "marketplace" }, "space-other"), "https://marketplace.stripe.com/oauth/v2/authorize");

  const client = oauthClient(env, "stripe");
  assert.equal(client.manifest.oauth.flow, "stripe-app");
  const authUrl = new URL(await oauthAuthorizeUrl(client, {
    spaceId: "space-accept", userId: "admin-1", redirectUri: "https://xmatrix-hub.xmatrix.sh/api/connectors/oauth/callback",
    connectionSnapshot: { connectionVersion: 2, credentialVersion: 0, connectionGeneration: "generation-1" },
    authorizeUrl: `https://marketplace.stripe.com${external}`,
  }));
  assert.equal(authUrl.pathname, external);
  assert.deepEqual([...authUrl.searchParams.keys()].sort(), ["client_id", "redirect_uri", "state"]);
  const verified = await verifyOAuthState(env, authUrl.searchParams.get("state"));
  assert.equal(verified.connectionSnapshot.connectionVersion, 2);
  assert.ok(verified.authorizationStartedAt <= Date.now());
  await assert.rejects(oauthAuthorizeUrl(client, { spaceId: "s", userId: "u", redirectUri: "https://hub.test/cb", authorizeUrl: "https://example.com/oauth/v2/authorize" }), /not configured/);

  const decodeBody = b => (b instanceof URLSearchParams ? Object.fromEntries(b) : undefined);
  let stub = stubFetchResponses([{ body: grant }], { decodeBody });
  try {
    const ex = await exchangeOAuthGrant(client, "code-1", "https://hub.test/cb");
    assert.equal(stub.calls[0].headers.get("authorization"), `Basic ${btoa(`${secret}:`)}`);
    assert.deepEqual(stub.calls[0].body, { grant_type: "authorization_code", code: "code-1" });
    assert.deepEqual([ex.fields.oauthToken, ex.fields.stripeUserId, ex.installation.installationId], ["fixture-access", account, account]);
    assert.ok(Math.abs(Number(ex.fields.oauthExpiresAt) - Date.now() - 3_600_000) < 5_000);
  } finally { stub.restore(); }
  assert.deepEqual(Object.keys(grantFieldsForgottenOnDisconnect("stripe")).sort(),
    ["oauthExpiresAt", "oauthRefreshToken", "oauthToken", "stripeAccounts", "stripeUserId"]);

  const now = Date.now();
  const stored = { oauthToken: "old-access", oauthRefreshToken: "old-refresh", stripeUserId: account, oauthExpiresAt: String(now + 30_000) };
  stub = stubFetchResponses([{ body: { ...grant, refresh_token: "rotated-refresh" } }], { decodeBody });
  try {
    const fields = await refreshOAuthFields(env, "stripe", stored, now);
    assert.deepEqual([stub.calls[0].body.grant_type, fields.oauthRefreshToken, fields.stripeUserId], ["refresh_token", "rotated-refresh", undefined]);
  } finally { stub.restore(); }
  stub = stubFetchResponses([{ body: { ...grant, stripe_user_id: "acct_other" } }], { decodeBody });
  try { await assert.rejects(refreshOAuthFields(env, "stripe", stored, now), /expiring Stripe App grant/); } finally { stub.restore(); }

  stub = stubFetchResponses([], { allowUnexpected: false });
  try { await verifyStripe({ signingSecret: "whsec_fixture" }); assert.equal(stub.calls.length, 0); } finally { stub.restore(); }
  stub = stubFetchResponses([{ body: { object: "list", data: [] } }]);
  try {
    await verifyStripe({ oauthToken: "fixture-access", stripeUserId: account });
    assert.deepEqual([stub.calls[0].headers.get("authorization"), stub.calls[0].url], [`Basic ${btoa("fixture-access:")}`, "https://api.stripe.com/v1/events?limit=1"]);
  } finally { stub.restore(); }
  for (const [resp, pattern] of [[{ body: { id: "acct_other" } }, /did not confirm event access/], [{ status: 403, body: { error: { message: "denied" } } }, /Stripe refused/]]) {
    stub = stubFetchResponses([resp]);
    try { await assert.rejects(verifyStripe({ oauthToken: "fixture-access", stripeUserId: account }), pattern); } finally { stub.restore(); }
  }
});

test("Stripe read-only REPL actions, 5-resource allowlist, select projection, and capability boundaries", async () => {
  const acct = "acct_1SbH3vRMzTj9NjJj";
  const catalog = connectorActionCatalog("stripe", STRIPE_ACTIONS);
  assert.deepEqual([...catalog.keys()].sort(), ["accounts", "api_read", "api_schema"]);
  for (const { definition, executor } of catalog.values()) assert.deepEqual([definition.effect, executor.effect], ["read", "read"]);
  const [usage] = usageOf(new Set(["stripe"]));
  assert.ok(usage.actions.length === 3 && usage.actions.every(a => a.effect === "read" && a.via === "call"));
  assert.equal(connectorForCommand("@stripe:accounts:*")?.id, "stripe");
  assert.equal(connectorForCommand(`@stripe:api_read:${acct}:/v1/invoices?status=open`)?.id, "stripe");

  const calls = [];
  let connected = [acct, "acct_1UMQgmRDtGNQEz6l"];
  const context = {
    credentials: { neverExpose: "stripe-secret-fixture" },
    stripe: {
      accounts: async () => connected,
      request: async (accountId, path) => {
        calls.push({ accountId, path });
        return path.startsWith("/v1/invoices")
          ? { object: "list", has_more: false, data: [{ id: "in_1", amount_due: 1000, status: "open", client_secret: "secret_strip" }] }
          : { id: "pi_1", object: "payment_intent", amount: 500, status: "requires_payment_method" };
      },
    },
  };
  const parse = (action, target, text = "") => {
    const input = STRIPE_ACTIONS[action].parse({ target, text });
    assert.equal(typeof input, "object", String(input));
    return input;
  };
  const listed = await STRIPE_ACTIONS.accounts.execute(context, parse("accounts", "*"));
  assert.match(listed.summary, /Connected Stripe accounts \(2\):\nacct_1SbH3vRMzTj9NjJj\nacct_1UMQgmRDtGNQEz6l/u);
  assertNoSecretLeak(listed.summary, [/stripe-secret-fixture/]);
  connected = [];
  assert.match((await STRIPE_ACTIONS.accounts.execute(context, {})).summary, /No active OAuth-connected Stripe accounts/u);
  assert.match((await STRIPE_ACTIONS.api_schema.execute(context, parse("api_schema", "*", "invoices"))).summary, /\/v1\/invoices/u);

  const inv = await STRIPE_ACTIONS.api_read.execute(context, parse("api_read", `${acct}:/v1/invoices?status=open&limit=5`, "select=data[].{id,amount_due}"));
  assert.deepEqual(calls[0], { accountId: acct, path: "/v1/invoices?limit=5&status=open" });
  assert.deepEqual(inv.data, { body: [{ id: "in_1", amount_due: 1000 }] });
  assertNoSecretLeak(inv.summary, [/secret_strip/]);

  for (const [target, text] of [["/v1/invoices", ""], ["bad_acct:/v1/invoices", ""], [`${acct}:/v1/customers`, ""],
    [`${acct}:POST:/v1/invoices`, "{}"], [`${acct}:/v1/payment_intents/cs_live_123`, ""], [`${acct}:/v1/events/../charges`, ""]]) {
    const parsed = STRIPE_ACTIONS.api_read.parse({ target, text });
    if (typeof parsed !== "string") await assert.rejects(STRIPE_ACTIONS.api_read.execute(context, parsed));
  }

  const cap = stripeActionCapability({}, { spaceId: "space-1", channelId: "ch-1", actorUserId: "user-1" });
  await assert.rejects(cap.request("bad_account", "/v1/events?limit=1"), /valid Stripe account ID/u);
  for (const forbidden of ["/v1/checkout/sessions", "/v1/customers", "/v1/charges/ch_123", "/v1/payment_intents/pi_123?expand[]=latest_charge", "/v1/events/../charges", "https://evil.example/v1/events"]) {
    await assert.rejects(cap.request(acct, forbidden), /endpoint is unavailable/u, forbidden);
  }
});

test("Stripe platform & publisher ingress verification, isolation, fencing, and HTTP error sanitization", async t => {
  // Platform signature + account checks + deauth
  const p = deliveryFixture();
  const created = Math.floor(Date.now() / 1000);
  const platEvt = { id: "evt_1", type: "invoice.payment_failed", account, created, data: { object: { id: "in_1", amount: 500, currency: "usd" } } };
  assert.equal((await sendPlatform(platEvt, p, sign(JSON.stringify(platEvt), "other"))).status, 401);
  assert.equal((await sendPlatform(platEvt, p, sign(JSON.stringify(platEvt)), { ...env, CONNECTOR_STRIPE_SIGNING_SECRET: "" })).status, 404);
  assert.deepEqual(await (await sendPlatform({ ...platEvt, account: undefined }, p)).json(), { ok: true, events: 0, delivered: 0 });
  assert.equal((await sendPlatform({ ...platEvt, account: "not-an-account" }, p)).status, 400);
  assert.equal(p.queries.length + p.appends.length + p.retirements.length, 0);

  assert.deepEqual(await (await sendPlatform(platEvt, p)).json(), { ok: true, events: 1, delivered: 1 });
  assert.equal(p.queries[0].accountId, account);
  const deauth = { id: "evt_2", type: "account.application.deauthorized", account, created, data: { object: { id: account } } };
  assert.deepEqual(await (await sendPlatform(deauth, p)).json(), { ok: true, events: 0, delivered: 0, retired: 1 });
  assert.equal(p.retirements[0].accountId, account);
  assert.equal((await sendPlatform({ ...deauth, id: "evt_3", created: undefined }, deliveryFixture())).status, 400);

  // Publisher config, signature, payload guards
  const payload = publisherEvent();
  let f = deliveryFixture(t, () => { throw new Error("must not call Stripe"); });
  for (const ch of [{ CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID: "" }, { CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET: "" }, { CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET: signing }, { STRIPE_WEBHOOK_SECRET: publisherSigning }]) {
    assert.equal((await sendPublisher(payload, f, undefined, { ...publisherEnv, ...ch })).status, 404);
  }
  for (const proof of [sign(JSON.stringify(payload)), sign(JSON.stringify(payload), publisherSigning, Math.floor(Date.now() / 1000) - 600), sign(JSON.stringify({ ...payload, id: "evt_tampered" }), publisherSigning)]) {
    assert.equal((await sendPublisher(payload, f, proof)).status, 401);
  }
  for (const ch of [{ account }, { account: null }, { account: "acct_other" }, { id: "../anything" }, { livemode: false }, { created: undefined }]) {
    assert.equal((await sendPublisher({ ...payload, ...ch }, f)).status, 400);
  }
  assert.equal(f.queries.length + f.reads.length + f.appends.length + f.automations.length, 0);

  // Publisher delivery, replay stability, API account:null confirmation
  f = deliveryFixture(t, () => Response.json({ ...payload, account: null, data: { object: { id: "in_publisher1", amount: 900, currency: "usd" } } }));
  for (let i = 0; i < 2; i++) assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 1, delivered: 1 });
  assert.deepEqual([f.reads[0].url, f.reads[0].headers.get("authorization"), f.reads[0].headers.get("stripe-account")],
    ["https://api.stripe.com/v1/events/evt_publisher1", `Basic ${btoa("retained-account-token:")}`, null]);
  assert.match(f.appends[0].body, /— 9\.00 USD\n[\s\S]*acct_fixtureA/);
  assert.equal(f.appends[0].messageId, f.appends[1].messageId);

  // Unreadable / mismatched events, fencing, and Space isolation
  let reply;
  f = deliveryFixture(t, () => reply());
  for (const status of [401, 403, 404]) {
    reply = () => Response.json({ error: { message: "not readable" } }, { status });
    assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  }
  for (const ch of [{ id: "evt_other" }, { object: "invoice" }, { livemode: false }, { account: "acct_other" }, { type: "charge.dispute.created" }, { created: payload.created - 1 }]) {
    reply = () => Response.json({ ...payload, ...ch });
    assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  }
  f.dependencies.grant = async () => { throw new ProviderRequestError(403, "removed"); };
  assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  assert.equal(f.appends.length + f.automations.length, 0);

  let duringRead = () => {};
  f = deliveryFixture(t, () => { duringRead(); return Response.json(payload); });
  duringRead = () => { f.state.connections[0].grantGeneration = "22222222-2222-4222-8222-222222222222"; };
  assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  duringRead = () => {}; f.state.beforeRoutes = () => { f.state.connections = []; };
  await assert.rejects(sendPublisher(payload, f), /Connector Channel delivery failed/);
  const readCount = f.reads.length;
  assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  assert.equal(f.reads.length, readCount);

  f = deliveryFixture(t, (_u, init) => new Headers(init.headers).get("authorization") === `Basic ${btoa("space-a-token:")}` ? Response.json(payload) : Response.json({}, { status: 403 }));
  f.state.connections.push({ connectionId: "space-b:stripe", spaceId: "space-b", credentialVersion: 1, grantGeneration: "22222222-2222-4222-8222-222222222222" });
  f.dependencies.grant = async (_e, sid) => ({ accountId: account, appClientId: env.CONNECTOR_STRIPE_CLIENT_ID, generation: f.state.connections.find(c => c.spaceId === sid).grantGeneration, accessToken: `${sid}-token` });
  assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 1, delivered: 1 });
  assert.deepEqual([f.reads.length, f.appends.map(a => a.channelId), f.automations.map(a => a.spaceId)], [2, ["space-a:stripe:ch"], ["space-a"]]);
  f.dependencies.grant = async () => ({ accountId: "acct_other", appClientId: env.CONNECTOR_STRIPE_CLIENT_ID, generation: f.state.connections[0].grantGeneration, accessToken: "other" });
  assert.deepEqual(await (await sendPublisher(payload, f)).json(), { ok: true, events: 0, delivered: 0 });
  assert.equal(f.reads.length, 2);

  // Real HTTP route sanitizes transient/refused errors
  const route = await compileCommonJsSourceModule(new URL("../src/index-routes-connectors.ts", import.meta.url));
  let mode; let refusal;
  f = deliveryFixture(t, () => {
    if (mode === "503") throw new ProviderRequestError(503, "private-provider-response");
    if (mode === "transport") throw new TypeError("private-network-failure");
    if (mode === "rate-limit") return Response.json({ error: { message: "private-rate-limit" } }, { status: 429 });
    return Response.json(payload);
  });
  const baseGrant = f.dependencies.grant;
  f.dependencies.grant = async (...args) => {
    if (mode === "lease") throw new AppControlError("stripe_refresh_in_progress", 503, "private-refresh-lease", true);
    if (refusal) throw new AppControlError("stripe_account_refused", refusal, "private-account-refusal");
    return baseGrant(...args);
  };
  const app = new Hono();
  const noop = () => {};
  route(name => ({ "@xmatrix/protocol": protocol, "./connectors/stripe-publisher-ingress": { handleStripePublisherDelivery: inp => handleStripePublisherDelivery(inp, f.dependencies) } })[name] ?? new Proxy({}, { get: () => noop })).registerConnectorRoutes(app);
  const req = sig => new Request("https://hub.test/api/connectors/stripe/publisher/events", { method: "POST", body: JSON.stringify(payload), headers: { "stripe-signature": sig } });
  const validSig = sign(JSON.stringify(payload), publisherSigning).header;
  assert.equal((await app.fetch(req("forged"), publisherEnv)).status, 401);
  assert.equal((await app.fetch(req(validSig), publisherEnv)).status, 200);
  for (mode of ["503", "lease", "transport", "rate-limit"]) {
    const res = await app.fetch(req(validSig), publisherEnv);
    assert.equal(res.status, 503, mode);
    assertNoSecretLeak(await res.text(), [/private-/, /retained-account-token/]);
  }
  mode = undefined;
  for (refusal of [401, 403, 404]) {
    const res = await app.fetch(req(validSig), publisherEnv);
    assert.deepEqual([res.status, await res.json()], [200, { ok: true, events: 0, delivered: 0 }]);
  }
});

test("Stripe event rendering: currencies, links, mention escaping, Chinese localization, and bilingual cards", async t => {
  const created = Math.floor(Date.now() / 1000);
  for (const [index, [type, object, label, amount]] of [
    ["invoice.paid", { id: "in_paid", amount_paid: 1200, amount_due: 9999, currency: "usd", status: "paid" }, "Invoice paid", "12.00 USD"],
    ["payment_intent.succeeded", { id: "pi_paid", amount: 2400, currency: "usd", status: "succeeded" }, "Payment succeeded", "24.00 USD"],
    ["customer.subscription.created", { id: "sub_new", status: "incomplete" }, "Subscription created", undefined],
  ].entries()) {
    const payload = { id: `evt_s${index}`, object: "event", type, created, livemode: true, data: { object } };
    const f = deliveryFixture(t, () => Response.json(payload));
    await sendPlatform({ ...payload, account }, f);
    await sendPublisher(payload, f);
    for (const posted of f.appends) {
      assert.equal(posted.body.split("\n")[0], `**${label}**${amount ? ` — ${amount}` : ""}`);
      assert.ok(posted.body.includes(`](https://dashboard.stripe.com/${account}/`));
      assert.equal(posted.body.includes(" · incomplete"), object.status === "incomplete");
      assert.doesNotMatch(posted.body, /minor units|Event:|Status:| · (paid|succeeded)/);
    }
  }

  const body = (type, object, extra = {}) => stripeEvent({ id: "evt_x", type, account, data: { object }, ...extra }).body;
  assert.equal(body("payment_intent.payment_failed", { id: "pi_1", amount: 2000, currency: "usd", status: "requires_payment_method", last_payment_error: { message: "Your card was declined. @someone" } }, { livemode: false }),
    `**Payment failed** — 20.00 USD\n[pi_1](https://dashboard.stripe.com/${account}/test/payments/pi_1) · ${account} · requires payment method\nReason: Your card was declined. @\u200bsomeone`);
  assert.equal(body("customer.subscription.deleted", { id: "sub_1", status: "canceled", cancellation_details: { reason: "payment_failed" } }),
    `**Subscription canceled**\n[sub_1](https://dashboard.stripe.com/${account}/subscriptions/sub_1) · ${account}\nReason: payment failed`);
  assert.match(body("payment_intent.succeeded", { id: "pi_2", amount: 1500, currency: "jpy" }), /— 1,500 JPY\n/);
  assert.match(body("payment_intent.succeeded", { id: "pi_3", amount: 1500, currency: "kwd" }), /— 1\.500 KWD\n/);
  assert.equal(body("charge.refunded", { id: "weird id" }), `**charge.refunded**\nweird id · ${account}`);

  // Chinese localization & bilingual card
  const f = deliveryFixture();
  f.state.spaceMetadata = { locale: { defaultLocale: "zh-CN" } };
  const cardPayload = { id: "evt_zh", type: "payment_intent.payment_failed", account, created, data: { object: { id: "pi_3UafOfRMzTj9NjJj1umQQqnb", amount: 2000, currency: "usd", status: "requires_payment_method", last_payment_error: { message: "Your card was declined." } } } };
  await sendPlatform(cardPayload, f);
  assert.equal(f.appends[0].body, `**付款失败** — 20.00 USD\n[pi_3UafOfRMzTj9NjJj1umQQqnb](https://dashboard.stripe.com/${account}/payments/pi_3UafOfRMzTj9NjJj1umQQqnb) · ${account} · 需要付款方式\n原因：Your card was declined.`);
  assert.deepEqual(f.appends[0].residual.appMetadata.xmatrixEventCard, {
    tone: "bad", title: { en: "Payment failed", zh: "付款失败" }, value: "20.00 USD",
    note: { en: "Your card was declined.", zh: "Your card was declined." },
    meta: [{ en: "Requires payment method", zh: "需要付款方式" }, { en: account, zh: account }],
    link: { url: `https://dashboard.stripe.com/${account}/payments/pi_3UafOfRMzTj9NjJj1umQQqnb`, label: { en: "Open in Stripe", zh: "在 Stripe 中查看" } },
  });
  const zh = (type, object) => stripeEvent({ id: "evt_y", type, account, data: { object } }).localizedBody.zh;
  assert.match(zh("customer.subscription.deleted", { id: "sub_1", status: "canceled", cancellation_details: { reason: "cancellation_requested" } }), /^\*\*订阅已取消\*\*\n.*acct_fixtureA\n原因：客户取消$/u);
  assert.match(zh("charge.dispute.created", { id: "dp_1", amount: 500, currency: "eur", status: "needs_response", reason: "brand_new_reason" }), /^\*\*收到争议\*\* — 5\.00 EUR\n.* · 待回应\n原因：brand new reason$/u);
  assert.deepEqual(["invoice.paid", "charge.dispute.created", "customer.subscription.updated"].map(t => stripeEvent({ id: "evt_t", type: t, account, data: { object: { id: "sub_1" } } }).card.tone), ["good", "bad", "plain"]);
});
