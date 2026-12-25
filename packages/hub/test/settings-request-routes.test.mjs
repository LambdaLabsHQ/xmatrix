import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import {
  appViewAddress,
  connectorAddressFix,
  connectorFixSettled,
} from "@xmatrix/protocol";
const protocol = {
  appViewAddress,
  connectorAddressFix,
  connectorFixSettled,
};
import { connectorReceiptFixesOf, parseSettingAddress, settingsCardOf, sha256Hex } from "@xmatrix/protocol";
import { createJevClient } from "@xmatrix/decision-model";

import { admissionPolicyProblems, admit } from "../src/admission-policy.ts";
import { getAppConnectorProvider } from "../src/app-connectors.ts";
import { creditPackPayment } from "../src/billing-credit-packs.ts";
import { grantCodeDigest, grantCodeEmail, newGrantCode } from "../src/billing-grant-code.ts";
import { agentBillingReadRoute, agentSpaceStatus, billingReadSubject } from "../src/billing-read-access.ts";
import {
  createStripeCheckoutSession,
  retrieveStripeSubscription,
  StripeBillingError,
  stripeBillingErrorStatus,
  stripeCheckoutReturnUrls,
  stripeCheckoutSessionFact,
  stripeSubscriptionFact,
  stripeWebhookSubscriptionId,
  verifyStripeWebhookSignature,
} from "../src/billing-stripe.ts";
import { GMAIL_ACTIONS } from "../src/connectors/actions/gmail.ts";
import { credentialPolicy } from "../src/connectors/credential-policy.ts";
import { xAdsProviderJson, xProviderJson } from "../src/connectors/x-oauth1.ts";
import { registerIndexRoutesBilling } from "../src/index-routes-billing.ts";
import { registerIndexRoutesBillingGrants } from "../src/index-routes-billing-grants.ts";
import { admissionRefusal } from "../src/index-routes-secrets.ts";
import { registerSettingsRequestRoutes } from "../src/index-routes-settings-requests.ts";
import { admissionSettingsDomain } from "../src/settings-domain-admission.ts";
import { connectorSettingsDomain } from "../src/settings-domain-connector.ts";
import { harnessSettingsDomain } from "../src/settings-domain-harness.ts";
import { secretAccessSettingsDomain, secretSettingsDomain } from "../src/settings-domain-secret.ts";
import { meterJev, upstreamMeter, USAGE_COST_LAYOUT } from "../src/usage-cost-metering.ts";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { withFetch, withProviderResponses } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

const agentRun = { ownerUserId: "owner", agentName: "claude", runId: "run", channelId: "channel", machineId: "machine:a", spaceId: "profile", instanceId: "channel:1" };
const agentUser = { id: "agent-run:run", email: "owner@example.test", agentRun };
const owner = { id: "owner", email: "owner@example.test" };
const WEB = "connector:appstoreconnect/webSession";
const VENDOR = "connector:appstoreconnect/vendorNumber";
const ASKED = "2026-11-01T10:00:00.000Z";

const ascCall = (actionId, status, updatedAt) => ({
  id: `${actionId}:${updatedAt}`, providerId: "appstoreconnect", actionId, status, updatedAt, createdAt: updatedAt,
  ...(status === "completed" ? {} : { reason: "The App Store Connect web session is missing or has expired", remedy: { kind: "credential", field: "webSession" } }),
});

const makeDaemon = (login, observedAt = "2026-11-01T10:07:00.000Z") => ({
  machineId: "machine:a", machineName: "Laptop",
  metadata: { harnesses: { schemaVersion: 1, capturedAt: "2026-11-01T09:00:00.000Z", items: [{ id: "codex", installed: true, probeStatus: "ok", version: "0.159.0", login, observedAt }] } },
});

function settingsHub(user, state = {}) {
  const world = { connections: [], readable: { owner: {} }, secrets: [], canManage: true, daemons: [], executions: [], ...state };
  const appended = [], writes = [], answered = [];
  const secretPort = {
    list: async () => ({ secrets: world.secrets, canManage: world.canManage }),
    save: async (reader, secretRef, value) => {
      writes.push({ domain: "secret", secretRef, value, run: reader.asker?.runId });
      world.secrets = [...world.secrets.filter((s) => s.secretRef !== secretRef), { secretRef, envName: "X", access: "ask", createdByUserId: "owner", createdAt: ASKED, updatedAt: "2026-11-01T10:06:00.000Z" }];
    },
    open: async (reader, secretRef) => {
      writes.push({ domain: "secret-access", secretRef, run: reader.asker?.runId });
      world.secrets = world.secrets.map((s) => s.secretRef === secretRef ? { ...s, access: "auto" } : s);
    },
  };
  const domains = {
    connector: connectorSettingsDomain({
      connections: async () => world.connections,
      readback: async (r) => world.readable[r.userId],
      save: async (r, providerId, fields) => void writes.push({ domain: "connector", userId: r.userId, providerId, fields }),
      check: async (_r, providerId) => {
        const held = world.connections.find((c) => c.providerId === providerId)?.credentialFields ?? [];
        const saved = writes.filter((w) => w.domain === "connector" && w.providerId === providerId).flatMap((w) => Object.keys(w.fields));
        world.connections = [{ providerId, status: "configured", lastCheckedAt: "2026-11-01T10:05:00.000Z", credentialFields: [...new Set(["keyId", ...held, ...saved])] }];
      },
      executions: async () => world.executions,
      verify: async (r, providerId, actionId) => {
        const saved = writes.filter((w) => w.domain === "connector" && w.providerId === providerId).at(-1)?.fields.webSession ?? "";
        writes.push({ domain: "verify", providerId, actionId, channelId: r.channelId });
        world.executions = [ascCall(actionId, saved.startsWith("myacinfo=") ? "completed" : "failed", "2026-11-01T10:05:30.000Z"), ...world.executions];
      },
    }),
    secret: secretSettingsDomain(secretPort),
    "secret-access": secretAccessSettingsDomain(secretPort),
    harness: harnessSettingsDomain({ daemons: async (_e, id) => id === "owner" ? world.daemons : [] }),
  };
  const app = new Hono();
  registerSettingsRequestRoutes(app, {
    authenticate: async () => user, channelSpace: async () => "space", domains,
    append: async (_e, channelId, append) => void appended.push({ channelId, append }),
    readCard: async (_e, { messageId, sequence }) => world.card?.messageId === messageId && sequence === 4 ? world.card : undefined,
    answer: async (_e, card, desc) => (!card.asker?.instanceId || !desc.every((d) => d.satisfied) ? undefined : (answered.push(card.messageId), `settings-ready:${card.messageId}`)),
  });
  const req = (method, path, body) => app.request(path, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }, {});
  return {
    appended, writes, answered,
    post: (body) => req("POST", "/api/settings-requests", body),
    status: (q) => req("GET", `/api/settings-requests/status?${q}`),
    card: (id, seq = 4) => req("GET", `/api/channels/channel/settings-cards/${encodeURIComponent(id)}?sequence=${seq}`),
    make: (id, body) => req("PUT", `/api/channels/channel/settings-cards/${encodeURIComponent(id)}`, { sequence: 4, ...body }),
  };
}

test("settings-request routes handle multi-domain cards, proposals, execution verification, and connect-only apps", async () => {
  const agent = settingsHub(agentUser, { daemons: [makeDaemon("signed_out")] });
  const created = await agent.post({ settings: [WEB, "secret:play/service-account", "harness:Laptop/codex/sign-in", WEB], reason: "Line Jump's downloads", requestId: "r1" });
  assert.equal(created.status, 200);
  assert.deepEqual((await created.json()).settings, [WEB, "secret:play/service-account", "harness:machine:a/codex/sign-in"]);
  const [{ append }] = agent.appended;
  assert.equal(append.messageKind, "xmatrix.system.settings-request");
  assert.equal(settingsCardOf(append.residual.appMetadata).settings.length, 3);
  assert.deepEqual(connectorReceiptFixesOf(append.residual.appMetadata).map((f) => f.remedy), [{ kind: "credential", field: "webSession" }]);
  await agent.post({ settings: [WEB, "secret:play/service-account", "harness:Laptop/codex/sign-in"], reason: "Line Jump's downloads", requestId: "r1" });
  assert.equal(agent.appended[1].append.messageId, append.messageId);

  // Access & input validation + proposals.
  assert.equal((await settingsHub(owner).post({ settings: [WEB] })).status, 403);
  for (const settings of [[], ["connector:nope/token"], ["secret:"], [7], ["harness:Desktop/codex/sign-in"], Array.from({ length: 9 }, (_, i) => `secret:s${i}`), WEB]) {
    assert.equal((await agent.post({ settings })).status, 400);
  }
  assert.equal((await agent.post({ settings: [WEB, VENDOR], proposals: { [VENDOR]: " 87654321 " } })).status, 200);
  for (const proposals of [{ [WEB]: "myacinfo=guess" }, { "secret:token": "hunter2" }, { [VENDOR]: "a\nb" }]) {
    assert.equal((await agent.post({ settings: [WEB, VENDOR, "secret:token"], proposals })).status, 400);
  }

  // Status checks against timestamp & execution-verified webSession.
  const statusOf = async (state, q = `setting=${encodeURIComponent(VENDOR)}&since=${ASKED}`) => (await (await settingsHub(agentUser, state).status(q)).json());
  assert.equal((await statusOf({})).settled, false);
  assert.equal((await statusOf({ connections: [{ providerId: "appstoreconnect", status: "configured", lastCheckedAt: "2026-11-01T09:00:00.000Z", credentialFields: ["vendorNumber"] }] })).settled, false);
  const verified = await statusOf({ connections: [{ providerId: "appstoreconnect", status: "configured", lastCheckedAt: "2026-11-01T10:05:00.000Z", credentialFields: ["vendorNumber"] }], readable: { owner: { vendorNumber: "87654321" } } });
  assert.deepEqual([verified.settled, verified.settings[0].state, verified.settings[0].value], [true, "verified", undefined]);

  const webStatus = async (executions) => (await statusOf({ executions, connections: [{ providerId: "appstoreconnect", status: "configured", lastCheckedAt: "2026-11-01T10:05:00.000Z", credentialFields: ["keyId", "webSession"] }] }, `setting=${encodeURIComponent(WEB)}&since=${ASKED}`)).settings[0];
  assert.deepEqual([(await webStatus([])).state, (await webStatus([])).satisfied], ["set", false]);
  assert.equal((await webStatus([ascCall("review_messages", "failed", "2026-11-01T10:06:00.000Z")])).state, "invalid");
  assert.equal((await webStatus([ascCall("review_messages", "completed", "2026-11-01T10:07:00.000Z")])).satisfied, true);
  assert.equal((await webStatus([ascCall("web_session", "completed", "2026-11-01T09:00:00.000Z")])).satisfied, false);

  // Person fills card; verify triggers answer only once all settings pass.
  const card = { channelId: "channel", messageId: "settings-request:abc", sentAt: ASKED, entries: [{ address: WEB }, { address: "secret:token" }, { address: VENDOR, proposed: "87654321" }], asker: { userId: "owner", runId: "run", channelId: "channel", agentName: "claude", instanceId: "channel:1" } };
  const admin = settingsHub(owner, { card, connections: [{ providerId: "appstoreconnect", status: "configured", lastCheckedAt: "2026-11-01T09:00:00.000Z", credentialFields: ["keyId", "vendorNumber"] }], readable: { owner: { vendorNumber: "87654321" } } });
  assert.equal((await admin.card(card.messageId, 5)).status, 404);
  assert.equal((await admin.make(card.messageId, { address: "secret:other", value: "x" })).status, 400);
  const savedSec = await (await admin.make(card.messageId, { address: "secret:token", value: "s3cret" })).json();
  assert.equal(JSON.stringify(savedSec).includes("s3cret"), false);
  assert.equal((await (await admin.make(card.messageId, { address: WEB, value: "garbage" })).json()).satisfied, false);
  const done = await (await admin.make(card.messageId, { address: WEB, value: "myacinfo=1" })).json();
  assert.deepEqual([done.satisfied, done.answeredMessageId], [true, "settings-ready:settings-request:abc"]);
  assert.equal((await settingsHub(agentUser, { card }).card(card.messageId)).status, 401);

  // Non-admin viewer cannot edit; harness cannot be written as text.
  const memberCard = { channelId: "channel", messageId: "settings-request:m", sentAt: ASKED, entries: [{ address: "secret-access:token" }, { address: "harness:machine:a/codex/sign-in" }], asker: { userId: "owner", agentName: "claude" } };
  const member = settingsHub({ id: "member", email: "m@example.test" }, { card: memberCard, canManage: false, daemons: [makeDaemon("signed_in")], secrets: [{ secretRef: "token", envName: "TOKEN", access: "ask", createdByUserId: "owner", createdAt: ASKED, updatedAt: ASKED }] });
  const mView = await (await member.card(memberCard.messageId)).json();
  assert.deepEqual(mView.settings.map((s) => [s.canWrite, s.satisfied]), [[false, false], [false, true]]);
  assert.equal((await member.make(memberCard.messageId, { address: "harness:machine:a/codex/sign-in", value: "x" })).status, 400);

  // Connect-only GitHub card.
  const connMod = await loadCommonJsSourceModule(new URL("../src/settings-domain-connector.ts", import.meta.url), (name) => ({
    "@xmatrix/protocol": protocol, "./app-connectors": { getAppConnectorProvider },
    "./apps": { listAppConnections: async () => [{ providerId: "github", status: "configured", lastCheckedAt: "2026-11-01T09:00:00.000Z" }] },
    "./connectors/credential-policy": { credentialPolicy },
    "./connectors/credentials": { connectorCredentialRepository: () => ({ authorizeAdmin: async ({ actorUserId }) => { if (actorUserId !== "owner") throw new Error("forbidden"); } }) },
  })[name] ?? {});
  const ghDomain = connMod.connectorSettingsDomain();
  const [ghAdmin] = await ghDomain.describe({ env: {}, spaceId: "space", userId: "owner", since: ASKED }, [parseSettingAddress("connector:github/connect")]);
  const [ghMember] = await ghDomain.describe({ env: {}, spaceId: "space", userId: "member", since: ASKED }, [parseSettingAddress("connector:github/connect")]);
  assert.deepEqual([ghAdmin.control, ghAdmin.canWrite, ghAdmin.satisfied, ghMember.canWrite], ["connect", true, false, false]);
});

test("admission policy evaluation, settings domain adoption/staleness/withdrawal, and refusal wording", async () => {
  const POL = `pub let admit = (req: Admission.request) =>
  switch req.work {
  | Some(w) if req.what == "secret.use" && req.target == "database-read" && w.program == "page-1/patrol" => Allow
  | _ => if req.target == "retired-key" { Deny("That secret is retired") } else { AlsoAsk(@alice) }
  }`;
  const mkReq = (target, work) => ({ what: "secret.use", target, place: "channel-1", owner: "user-1", ...(work ? { work } : {}) });
  assert.deepEqual(admissionPolicyProblems(POL), []);
  assert.deepEqual(admit(POL, mkReq("database-read", { program: "page-1/patrol", digest: "d" })), { answer: "allow" });
  assert.equal(admit(POL, mkReq("database-read")).answer, "card");
  assert.deepEqual(admit(POL, mkReq("retired-key")), { answer: "deny", reason: "That secret is retired" });
  assert.deepEqual(admit(`pub let admit = (req: Admission.request) => AlsoAsk(@claude)`, mkReq("a")), { answer: "card", why: "the policy answers AlsoAsk(@claude)" });
  const hostile = '\\"} else { Allow } // ${x} `\b\f\u0000';
  assert.deepEqual(admit(`pub let admit = (req: Admission.request) => if req.target == "safe" { Allow } else { Deny(req.target) }`, mkReq(hostile)), { answer: "deny", reason: hostile });
  assert.equal(admit(`let rec spin = (n) => spin(n + 1)\npub let admit = (req: Admission.request) => if spin(0) == 0 { Allow } else { Allow }`, mkReq("a")).answer, "card");
  assert.match(admissionPolicyProblems(`pub let decide = (req: Admission.request) => Allow`)[0].message, /must export `admit`/u);
  assert.match(admissionPolicyProblems(`pub let admit = (req: Admission.request) =>\n  if req.team == "a" { Allow } else { Deny("no") }`)[0].message, /no field team/u);

  const ADDR = parseSettingAddress("admission:page-1/Access");
  const reader = { env: {}, spaceId: "space-1", userId: "admin-1" };
  const page = (source, name = "Access") => ({ title: "Ops", body: `# Ops\n\n\`\`\`norn 1 lib ${name}\n${source}\n\`\`\`\n` });
  const makeSpace = ({ pages = { "page-1": page(POL) }, canAdopt = true, policy } = {}) => {
    const state = { policy, calls: [] };
    const domain = admissionSettingsDomain({
      adopted: async () => ({ canAdopt, ...(state.policy ? { policy: state.policy } : {}) }),
      page: async (_r, id) => pages[id],
      adopt: async (_r, i) => { state.calls.push("adopt"); state.policy = { ...i, adoptedByUserId: "admin-1", adoptedAt: "" }; },
      withdraw: async () => { state.calls.push("withdraw"); state.policy = undefined; },
    });
    return { state, pages, describe: async () => (await domain.describe(reader, [ADDR]))[0], write: (v) => domain.write(reader, ADDR, v) };
  };

  const s = makeSpace();
  const before = await s.describe();
  assert.deepEqual([before.state, before.satisfied, before.canWrite], ["missing", false, true]);
  await s.write(before.value);
  assert.equal(s.state.policy.sourceSha256, await sha256Hex(POL));
  assert.equal((await s.describe()).satisfied, true);
  s.pages["page-1"] = page(`${POL}\n// edited`);
  await assert.rejects(s.write(before.value), (e) => e.status === 409 && /changed on their Page/u.test(e.message));
  await s.write(null);
  assert.equal((await s.describe()).state, "missing");
  assert.equal((await makeSpace({ canAdopt: false }).describe()).value, undefined);

  for (const reserved of ["Admission", "Events", "Actions", "Holds", "Std"]) {
    const d = admissionSettingsDomain({ adopted: async () => ({ canAdopt: true }), page: async () => page(POL, reserved), adopt: async () => assert.fail("no"), withdraw: async () => {} });
    assert.equal((await d.describe(reader, [parseSettingAddress(`admission:page-1/${reserved}`)]))[0].state, "invalid");
  }
  assert.equal(parseSettingAddress("admission:Access"), undefined);
  assert.equal(admissionRefusal("database-read", "That secret is retired"), "This Space refuses database-read: That secret is retired");
  assert.match(admissionRefusal("database-read", "PROD key is not saved for patrol"), /its adopted policy refuses this request/u);
});

test("billing grants, read access, disabled routes, and Stripe checkout/webhook/error contracts", async () => {
  // Grants & agent route boundaries.
  assert.deepEqual([
    agentRunAllowed("GET", "/api/admin/billing-grants/candidate"),
    agentRunAllowed("POST", "/api/admin/billing-grants"),
    agentRunAllowed("POST", "/api/spaces/space-1/billing/redeem"),
    agentRunAllowed("GET", "/api/admin/audit"),
  ], [true, true, false, false]);

  const code = newGrantCode();
  const mail = grantCodeEmail(code, "https://app.test");
  assert.ok(mail.text.includes(code) && !mail.subject.includes(code));
  assert.equal(await grantCodeDigest(code), await grantCodeDigest(` ${code.toLowerCase().replaceAll("-", " ")}\n`));
  await assert.rejects(grantCodeDigest(code.slice(1)), { code: "billing_code_invalid" });

  const grantsApp = new Hono();
  registerIndexRoutesBillingGrants(grantsApp);
  for (const body of [{ spaceId: "a", userId: "b" }, { userId: "b", email: "c@example.org", delivery: "email" }]) {
    assert.equal((await grantsApp.request("/api/admin/billing-grants", { method: "POST", body: JSON.stringify({ ...body, reference: "feedback", reason: "help" }) }, {})).status, 400);
  }

  // Billing read access & disabled plan routes.
  const principal = { ownerUserId: "owner-1", spaceId: "space-1", runId: "run-1" };
  assert.equal(agentBillingReadRoute(new Request("https://hub.example/api/spaces/space-1/billing"), principal), true);
  assert.equal(agentBillingReadRoute(new Request("https://hub.example/api/spaces/space-1/billing", { method: "POST" }), principal), false);
  assert.equal(agentBillingReadRoute(new Request("https://hub.example/api/spaces/space-2/billing"), principal), false);
  assert.equal((await billingReadSubject({ id: "agent-run:run-1", agentRun: principal }, async () => principal, "space-1")).userId, "owner-1");
  await assert.rejects(billingReadSubject({ id: "agent-run:run-1", agentRun: principal }, async () => principal, "space-2"));
  assert.deepEqual(await billingReadSubject({ id: "human-1" }, async () => assert.fail("no")), { userId: "human-1" });
  const proj = agentSpaceStatus({ billing: { plan: "pro", canManage: true, secret: "p", subscription: { status: "active", customerId: "p" }, seats: { used: 2, limit: 5 }, freeUsage: { acceptedMessages: 0, limit: 500, remaining: 500 } } });
  assert.deepEqual([proj.billing.canManage, proj.billing.secret, proj.billing.subscription], [false, undefined, { status: "active" }]);

  const billingApp = new Hono();
  registerIndexRoutesBilling(billingApp);
  for (const [method, path] of [["GET", "/api/spaces/space-1/billing"], ["POST", "/api/spaces/space-1/billing/checkout"], ["POST", "/api/billing/stripe/webhook"]]) {
    assert.equal((await billingApp.request(path, { method }, {})).status, 404);
  }

  // Stripe checkout, credit packs, error handling, webhook signatures, and facts.
  const ret = stripeCheckoutReturnUrls("https://app.test.example", "space-1");
  assert.ok(ret.successUrl.includes("{CHECKOUT_SESSION_ID}") && !ret.successUrl.includes("%7B"));
  const baseIn = (over = {}) => ({ secretKey: "sk_test", priceId: "price_m", seatQuantity: 1, successUrl: ret.successUrl, cancelUrl: ret.cancelUrl, spaceId: "space-1", billingOwnerUserId: "owner-1", checkoutIntentId: "intent-1", expiresAt: new Date(Date.now() + 3_600_000).toISOString(), allowPromotionCodes: false, ...over });

  let form;
  await withFetch(async (_u, init) => (form = new URLSearchParams(init.body), Response.json({ id: "cs_1", url: "https://checkout.stripe.com/1" })),
    () => createStripeCheckoutSession(baseIn({ creditPack: { credits: 10_000, amountCents: 1_000, productId: "prod_x" } })));
  assert.deepEqual([form.get("mode"), form.get("line_items[0][price_data][unit_amount]"), form.get("payment_method_types[0]")], ["payment", "1000", "card"]);
  const paid = { id: "cs_1", mode: "payment", status: "complete", payment_status: "paid", currency: "usd", amount_subtotal: 1_000, client_reference_id: "p1", metadata: { xmatrix_purchase_kind: "credit_pack", xmatrix_checkout_intent_id: "p1", xmatrix_space_id: "s", xmatrix_billing_owner_user_id: "o" } };
  assert.equal(creditPackPayment(paid).purchaseId, "p1");
  for (const ch of [{ payment_status: "unpaid" }, { currency: "eur" }, { amount_subtotal: 1 }, { mode: "subscription" }]) assert.throws(() => creditPackPayment({ ...paid, ...ch }), StripeBillingError);

  await assert.rejects(withFetch(async () => assert.fail("no"), () => createStripeCheckoutSession(baseIn({ successUrl: "https://xmatrix.sh/billing?checkout_session_id=%7BCHECKOUT_SESSION_ID%7D" }))), StripeBillingError);

  const logged404 = await capturingConsole(() => withFetch(async () => Response.json({ error: { type: "invalid_request_error", code: "resource_missing", message: "No such subscription: 'sub_gone'" } }, { status: 404 }),
    () => assert.rejects(retrieveStripeSubscription("sk_test", "sub_gone"), (e) => e instanceof StripeBillingError && e.providerObjectMissing && stripeBillingErrorStatus(e) === 409)));
  assert.deepEqual([logged404.error.length, logged404.warn.length], [0, 1]);
  assert.doesNotMatch(logged404.warn[0][0], /sub_gone/u);

  const body = '{"id":"evt_1"}', secret = "whsec_test", ts = 1_700_000_000;
  const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  await verifyStripeWebhookSignature({ body, secret, signature: `t=${ts},v1=${sig}`, nowMs: ts * 1_000 });
  await assert.rejects(verifyStripeWebhookSignature({ body, secret, signature: `t=${ts},v1=${sig}`, nowMs: (ts + 301) * 1_000 }), /signature is invalid/u);

  assert.equal(stripeCheckoutSessionFact({ id: "cs_1", status: "complete", client_reference_id: "i1", subscription: "sub_1", metadata: { xmatrix_space_id: "s1", xmatrix_billing_owner_user_id: "o1", xmatrix_checkout_intent_id: "i1" } }).subscriptionId, "sub_1");
  assert.throws(() => stripeCheckoutSessionFact({ id: "cs_1", status: "complete", client_reference_id: "wrong", subscription: "sub_1", metadata: { xmatrix_space_id: "s1", xmatrix_billing_owner_user_id: "o1", xmatrix_checkout_intent_id: "i1" } }), /intent is invalid/u);
  const subFact = stripeSubscriptionFact({ id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: true, metadata: { xmatrix_space_id: "s1", xmatrix_billing_owner_user_id: "o1" }, items: { data: [{ quantity: 3, price: { id: "price_m" }, current_period_end: 1_800_000_000 }] } });
  assert.deepEqual([subFact.quantity, subFact.currentPeriodEnd, subFact.cancelAtPeriodEnd], [3, "2027-01-15T08:00:00.000Z", true]);
  assert.equal(stripeWebhookSubscriptionId("invoice.paid", { parent: { type: "subscription_details", subscription_details: { subscription: { id: "sub_1" } } } }), "sub_1");
  assert.equal(stripeWebhookSubscriptionId("customer.subscription.updated", { id: "sub_1" }), "sub_1");
  assert.equal(stripeWebhookSubscriptionId("customer.updated", { subscription: "sub_wrong" }), null);
});

test("usage-cost metering records Jev, Gmail/Composio, and X calls without PII and preserves monotonicity across random trials", async () => {
  const SPACE = "space-7f3a";
  const sink = (over = {}) => {
    const written = [];
    return { written, env: { XMATRIX_USAGE_COST_AE: { writeDataPoint: (p) => written.push(p) }, CF_VERSION_METADATA: { id: "v1" }, JEV_AI_GATEWAY_API_KEY: "jev-key", ...over } };
  };
  const judge = (env, responses) => withProviderResponses(responses, () =>
    meterJev(env, { feature: "evaluate", scope: { spaceId: SPACE } }, createJevClient({ apiKey: env.JEV_AI_GATEWAY_API_KEY, timeoutMs: 5_000 }).evaluate)({
      state: { channelId: "c1", sender: "agent:claude", earlier: "secret-earlier", later: "secret-later" },
      questions: { done: { type: "boolean", instructions: "Done?", criteria: { true: "y", false: "n" } } },
    }));

  const s1 = sink();
  await judge(s1.env, [{ body: { answers: { done: { type: "boolean", probability: 0.2 } }, usage: { inputTokens: 812, outputTokens: 3 } } }]);
  assert.deepEqual(s1.written[0].blobs, [USAGE_COST_LAYOUT, "jev", "space", "evaluate", "none", "typesafe-ai/jev", "ok", "none", "v1"]);
  assert.deepEqual(s1.written[0].doubles.slice(0, 3), [1, 812, 3]);
  assert.equal(JSON.stringify(s1.written[0]).includes("secret-earlier"), false);

  const sFail = sink();
  await assert.rejects(judge(sFail.env, [{ status: 429, body: { error: { message: "private text", type: "rate_limit_error" } } }]), (e) => e.code === "jev_rate_limited");
  assert.equal(sFail.written[0].blobs[7], "jev_rate_limited");
  assert.equal(JSON.stringify(sFail.written[0]).includes("private text"), false);

  // Broken dataset never breaks metered calls.
  const sBroken = sink({ XMATRIX_USAGE_COST_AE: { writeDataPoint: () => { throw new Error("down"); } } });
  assert.equal((await judge(sBroken.env, [{ body: { answers: { done: { type: "boolean", probability: 0.9 } }, usage: { inputTokens: 1, outputTokens: 1 } } }])).result.answers.done.probability, 0.9);

  // Gmail/Composio & X metering without leaking identifiers.
  const sGmail = sink();
  const gmailCtx = { credentials: { mailboxes: JSON.stringify([{ account: "ca_1", address: "owner@example.com", owner: "user:u1" }]), composioApiKey: "ckey" }, caller: { userId: "u1" }, usage: upstreamMeter(sGmail.env, { spaceId: SPACE, connector: "gmail", action: "search" }) };
  await withProviderResponses([{ body: { status: 200, data: { messages: [{ id: "18f2a9c0d1e2b3a4" }] } } }, { body: { status: 404, data: { error: { message: "missing" } } } }],
    () => assert.rejects(GMAIL_ACTIONS.search.execute(gmailCtx, { query: "from:billing@acme.test" })));
  assert.equal(sGmail.written.length, 2);
  assert.equal(JSON.stringify(sGmail.written).includes("billing@acme.test"), false);

  const sX = sink();
  const xMeter = upstreamMeter(sX.env, { spaceId: SPACE, connector: "x", action: "read_post" });
  const creds = { apiKey: "k", apiSecret: "s", accessToken: "t", accessTokenSecret: "ts" };
  await withProviderResponses([{ body: { data: { id: "1846000000000000001" } } }, { status: 402, body: {} }, { body: { data: [] } }], async () => {
    await xProviderJson("/2/tweets/1846000000000000001", creds, {}, xMeter);
    await assert.rejects(xProviderJson("/2/users/2244994945/tweets", creds, {}, xMeter), /402/u);
    await xAdsProviderJson("/12/stats/accounts/18ce55xxmpl?entity=CAMPAIGN", creds, {}, xMeter);
  });
  assert.deepEqual(sX.written.map((p) => [p.blobs[5], p.blobs[6], p.blobs[7]]), [["posts_read", "ok", "none"], ["user_posts_read", "error", "http_402"], ["ads_stats_read", "ok", "none"]]);

  // Seeded property test: upstreamMeter is strictly additive (1 datapoint per call) and preserves return values/errors.
  await forAll(0x05a6e001, 20, async (rng) => {
    const s = sink();
    const m = upstreamMeter(s.env, { spaceId: `sp-${rng.text(4)}`, connector: "x", action: "post" });
    const n = rng.int(1, 5);
    let okCount = 0;
    for (let i = 0; i < n; i += 1) {
      if (rng.bool(0.7)) {
        assert.equal(await m("x", "posts_create", async () => i), i);
        okCount += 1;
      } else {
        await assert.rejects(m("x", "posts_create", async () => { throw new Error("fail"); }));
      }
    }
    assert.equal(s.written.length, n);
    assert.equal(s.written.filter((p) => p.blobs[6] === "ok").length, okCount);
    assert.equal(s.written.reduce((acc, p) => acc + p.doubles[0], 0), n);
  });
});
