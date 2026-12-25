import assert from "node:assert/strict";
import { createCipheriv, createHash, createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import {
  RETIRED_AGENT_CONTROL_NOTICE,
  RETIRED_AGENT_LAUNCH_NOTICE,
  createInstanceMentions,
  extractCollaboratorDeclarationBlocks,
  filterOperationalMentions,
  hasBirthplaceDeclarationCandidates,
  hasRetiredAgentLaunchMention,
  isAutoLaunchSummonText,
  isAutoSummonCandidateBody,
  isNonDocumentRuntimeRecord,
  isXDurableAction,
  messagePublicationEvidence,
  pageReferencesIn,
  pageShortIdReferencesIn,
  parseAutoLaunchMentions,
  parseConnectorActionCommand,
  parseHarnessCapabilityMentions,
  parseMessageInteraction,
  summonMentions,
} from "@xmatrix/protocol";
const protocol = {
  RETIRED_AGENT_CONTROL_NOTICE,
  RETIRED_AGENT_LAUNCH_NOTICE,
  createInstanceMentions,
  extractCollaboratorDeclarationBlocks,
  filterOperationalMentions,
  hasBirthplaceDeclarationCandidates,
  hasRetiredAgentLaunchMention,
  isAutoLaunchSummonText,
  isAutoSummonCandidateBody,
  isNonDocumentRuntimeRecord,
  isXDurableAction,
  messagePublicationEvidence,
  pageReferencesIn,
  pageShortIdReferencesIn,
  parseAutoLaunchMentions,
  parseConnectorActionCommand,
  parseHarnessCapabilityMentions,
  parseMessageInteraction,
  summonMentions,
};
import { EVENT_CARD_METADATA_KEY } from "@xmatrix/protocol";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import * as connectorDelivery from "../src/connector-message-delivery.ts";
import { receiveCloudflareDelivery } from "../src/connectors/cloudflare-events.ts";
import { deliveryProven, GITHUB_SIGNATURE, STRIPE_SIGNATURE } from "../src/connectors/delivery-proof.ts";
import { connectorEvent } from "../src/connectors/event-format.ts";
import { appendToRoutes, connectorFactMessageId, handleAppConnectorDelivery, handleConnectorDelivery } from "../src/connectors/event-ingress.ts";
import { receiveFeishuDelivery } from "../src/connectors/feishu-events.ts";
import { receiveGitLabDelivery } from "../src/connectors/gitlab-events.ts";
import { receiveJiraDelivery } from "../src/connectors/jira-events.ts";
import { receiveLinearDelivery } from "../src/connectors/linear-events.ts";
import { exchangeOAuthGrant, oauthClient } from "../src/connectors/oauth.ts";
import { receivePagerDutyDelivery } from "../src/connectors/pagerduty-events.ts";
import { connectorForCommand, connectorProvider } from "../src/connectors/registry.ts";
import { receiveSentryDelivery } from "../src/connectors/sentry-events.ts";
import { receiveSlackDelivery } from "../src/connectors/slack-events.ts";
import { stripeEvent } from "../src/connectors/stripe-event.ts";
import { parseConnectorSubscription } from "../src/connectors/subscription-parse.ts";
import { receiveVercelDelivery } from "../src/connectors/vercel-events.ts";
import * as wave2 from "../src/connectors/wave2-events.ts";
import * as deploymentOrigins from "../src/deployment-origins.ts";
import { githubRepositoryWebhookEvent } from "../src/github-subscription-domain.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { compileCommonJsSourceModule, loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak, hmacHex } from "./support/connector-contract.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

const delivery = (body, headers = {}, credentials = {}) => ({
  rawBody: typeof body === "string" ? body : JSON.stringify(body),
  headers: new Headers(headers),
  url: new URL("https://hub.test/ingress"),
  credentials,
});
const manifestOf = id => APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === id);

function assertEventsMatchManifest(id, result) {
  assert.equal(result.ok, true, id);
  const events = manifestOf(id).events;
  for (const event of result.events) {
    assert.ok(events.features.some(f => f.id === event.feature), `${id}:${event.feature}`);
    const source = event.sourceRef.slice(id.length + 1);
    assert.ok(event.sourceRef.startsWith(`${id}:`) && (source === "*" || new RegExp(events.source.pattern, "u").test(source)));
    assert.ok(event.eventId.length <= 160);
    assert.doesNotMatch(event.body, /@[A-Za-z]/u);
  }
}

test("event provider registration, connectorEvent formatting, deliveryProven, and signed-receiver invariant", async () => {
  for (const id of ["webhook", "sentry", "linear", "pagerduty", "gitlab", "slack", "jira", "vercel", "cloudflare", "appstoreconnect", "feishu",
    "bitbucket", "circleci", "buildkite", "stripe", "grafana", "opsgenie", "netlify", "telegram"]) {
    assert.ok(connectorProvider(id)?.events && manifestOf(id)?.events && manifestOf(id).credentials?.length, id);
    assert.equal(connectorForCommand(`@${id}:subscribe:*`)?.id, id);
    assert.equal(parseConnectorSubscription(manifestOf(id), `@${id}:subscribe:*`)?.sourceRef, `${id}:*`);
  }

  // connectorEvent bounds & optional URL
  const ev = connectorEvent({ eventId: "x:1", sourceRef: "x:*", feature: "f", summary: "s".repeat(250), provider: "X", title: "Title", url: "https://example.test/1", details: ["detail", undefined] });
  assert.deepEqual([ev.summary.length, ev.body, ev.url], [200, "**X** — Title\nhttps://example.test/1\ndetail", "https://example.test/1"]);
  assert.equal("url" in connectorEvent({ eventId: "x:2", sourceRef: "x:*", feature: "f", summary: "s", provider: "X", title: "T" }), false);

  // deliveryProven primitives
  const body = '{"a":1}';
  const now = 1_800_000_000_000;
  const sig = hmacHex("s", body);
  assert.equal(await deliveryProven(GITHUB_SIGNATURE, new Headers({ "x-hub-signature-256": `sha256=${sig}` }), body, "s"), true);
  assert.equal(await deliveryProven(GITHUB_SIGNATURE, new Headers({ "x-hub-signature-256": sig }), body, "s"), false);
  assert.equal(await deliveryProven(GITHUB_SIGNATURE, new Headers({ "x-hub-signature-256": `sha256=${sig}` }), body, undefined), false);
  assert.equal(await deliveryProven({ header: "x-sig", prefix: "v1=" }, new Headers({ "x-sig": `v1=00, V1=${sig.toUpperCase()}` }), body, "s"), true);
  const ts = String(now / 1_000);
  const stSig = hmacHex("s", `${ts}.${body}`);
  assert.equal(await deliveryProven(STRIPE_SIGNATURE, new Headers({ "stripe-signature": `t=${ts},v1=${stSig}` }), body, "s", now), true);
  assert.equal(await deliveryProven(STRIPE_SIGNATURE, new Headers({ "stripe-signature": `t=${ts},v1=${stSig}` }), body, "s", now + 301_000), false);
  assert.equal(await deliveryProven(STRIPE_SIGNATURE, new Headers({ "stripe-signature": `v1=${stSig}` }), body, "s", now), false);
  const bearer = { header: "authorization", token: true, bearer: true };
  assert.equal(await deliveryProven(bearer, new Headers({ authorization: "Bearer tk" }), body, "tk"), true);
  assert.equal(await deliveryProven(bearer, new Headers({ authorization: "tk" }), body, "tk"), false);

  // Static check: all webhook receivers go through deliveryProven / createSignedJsonReceiver
  const srcRoot = new URL("../src/", import.meta.url);
  const signers = new Set(["index-shared.ts", "connectors/delivery-proof.ts", "connectors/oauth-pkce.ts",
    "connectors/oauth-state.ts", "connectors/actions/chat-webhooks.ts", "connectors/wave2-events.ts",
    "connectors/x-media.ts", "connectors/x-oauth1.ts", "email-unsubscribe-token.ts"]);
  for (const file of readdirSync(srcRoot, { recursive: true }).filter(f => String(f).endsWith(".ts"))) {
    const text = readFileSync(new URL(String(file), srcRoot), "utf8");
    if (/\bhmac(?:Hex|Bytes)\(/u.test(text)) assert.ok(signers.has(String(file).replaceAll("\\", "/")), `${file}`);
    for (const [, name, form] of text.matchAll(/^export (?:async function|const) (receive\w+Delivery)\b(.*)$/gmu)) {
      if (name === "receiveFeishuDelivery" || name === "receiveWebhookDelivery") continue;
      assert.match(form, /createSignedJsonReceiver\(/u, name);
    }
  }
});

test("wave-1 and wave-2 event receivers verify signatures, route sources, anonymize Jira, and hash Grafana alert groups", async () => {
  const now = Date.parse("2026-10-02T00:00:00Z");
  const ts = String(Math.floor(now / 1_000));

  // Sentry
  const senBody = JSON.stringify({ action: "created", data: { issue: { shortId: "WEB-1A", title: "TypeError @admin", culprit: "app/main.ts", level: "error", permalink: "https://sentry.io/issues/1/", project: { slug: "Web" } } } });
  const senOk = await receiveSentryDelivery(delivery(senBody, { "sentry-hook-resource": "issue", "request-id": "req-1", "sentry-hook-signature": hmacHex("cs", senBody) }, { clientSecret: "cs" }));
  assertEventsMatchManifest("sentry", senOk);
  assert.deepEqual([senOk.events[0].sourceRef, senOk.events[0].feature], ["sentry:web", "issue.created"]);
  assert.equal((await receiveSentryDelivery(delivery(senBody, { "sentry-hook-resource": "issue", "sentry-hook-signature": hmacHex("cs", senBody) }, { clientSecret: "other" }))).status, 401);
  const senAlert = JSON.stringify({ action: "critical", data: { description_title: "p95 high", web_url: "https://sentry.io/a" } });
  assert.equal((await receiveSentryDelivery(delivery(senAlert, { "sentry-hook-resource": "metric_alert", "sentry-hook-signature": hmacHex("cs", senAlert) }, { clientSecret: "cs" }))).events[0].sourceRef, "sentry:*");

  // Linear, PagerDuty, GitLab, Slack
  const linBody = JSON.stringify({ type: "Issue", action: "create", webhookTimestamp: now - 1_000, data: { id: "i1", identifier: "ENG-42", title: "Fix login", url: "https://linear.app/x/issue/ENG-42", team: { key: "ENG" }, state: { name: "Todo" } } });
  const linOk = await receiveLinearDelivery(delivery(linBody, { "linear-delivery": "d-1", "linear-signature": hmacHex("ls", linBody) }, { signingSecret: "ls" }), now);
  assertEventsMatchManifest("linear", linOk);
  assert.equal((await receiveLinearDelivery(delivery(linBody, { "linear-delivery": "d-1", "linear-signature": hmacHex("ls", linBody) }, { signingSecret: "ls" }), now + 120_000)).status, 401);

  const pdBody = JSON.stringify({ event: { id: "e1", event_type: "incident.triggered", occurred_at: "t", data: { id: "Q1", number: 7, title: "DB down", html_url: "https://pd.test/i/Q1", urgency: "high", service: { id: "P1ABC23", summary: "DB" } } } });
  assertEventsMatchManifest("pagerduty", await receivePagerDutyDelivery(delivery(pdBody, { "x-pagerduty-signature": `v1=deadbeef, v1=${hmacHex("pd", pdBody)}` }, { webhookSecret: "pd" })));
  assert.equal((await receivePagerDutyDelivery(delivery(pdBody, { "x-pagerduty-signature": "v1=deadbeef" }, { webhookSecret: "pd" }))).status, 401);

  const glBody = { object_kind: "merge_request", project: { path_with_namespace: "Group/App", web_url: "https://gl.test/g/a" }, object_attributes: { id: 1, iid: 5, title: "Add", action: "open", url: "https://gl.test/g/a/-/merge_requests/5", source_branch: "f", target_branch: "main" } };
  assertEventsMatchManifest("gitlab", await receiveGitLabDelivery(delivery(glBody, { "x-gitlab-token": "tok", "x-gitlab-event-uuid": "u1" }, { webhookToken: "tok" })));
  assert.deepEqual(await receiveGitLabDelivery(delivery({ object_kind: "pipeline", project: glBody.project, object_attributes: { id: 2, status: "running", ref: "main" } }, { "x-gitlab-token": "tok" }, { webhookToken: "tok" })), { ok: true, events: [] });

  const signSlack = body => ({ "x-slack-request-timestamp": ts, "x-slack-signature": `v0=${hmacHex("ss", `v0:${ts}:${body}`)}` });
  const slChal = JSON.stringify({ type: "url_verification", challenge: "abc" });
  const slHand = await receiveSlackDelivery(delivery(slChal, signSlack(slChal), { signingSecret: "ss" }), now);
  assert.deepEqual([slHand.ok, await slHand.response.json()], ["respond", { challenge: "abc" }]);
  const slMsg = JSON.stringify({ type: "event_callback", event_id: "Ev1", event: { type: "message", channel: "C0123ABCD", user: "U1", text: "@claude:1 deploy", ts: "1.2" } });
  assertEventsMatchManifest("slack", await receiveSlackDelivery(delivery(slMsg, signSlack(slMsg), { signingSecret: "ss" }), now));
  assert.deepEqual(await receiveSlackDelivery(delivery(JSON.stringify({ type: "event_callback", event_id: "Ev2", event: { type: "message", channel: "C0123ABCD", bot_id: "B1", text: "echo", ts: "1.3" } }), signSlack(JSON.stringify({ type: "event_callback", event_id: "Ev2", event: { type: "message", channel: "C0123ABCD", bot_id: "B1", text: "echo", ts: "1.3" } })), { signingSecret: "ss" }), now), { ok: true, events: [] });
  assert.equal((await receiveSlackDelivery(delivery(slMsg, signSlack(slMsg), { signingSecret: "ss" }), now + 600_000)).status, 401);

  // Jira anonymization, Vercel, Cloudflare, Feishu AES-CBC
  const jiraBody = JSON.stringify({
    webhookEvent: "comment_created", timestamp: 2,
    issue: { id: "10", key: "ENG-9", self: "https://acme.atlassian.net/rest/api/2/issue/10", fields: { summary: "Crash [~accountid:test-account-123]", project: { key: "ENG" }, assignee: { accountId: "test-account-123", displayName: "Sam Lee" } } },
    comment: { body: "[~accountid:5b10a2844c20165700ede21g] and [~jsmith] look", author: { accountId: "5b10a2844c20165700ede21g", displayName: "Jane Smith", emailAddress: "jane@acme.test" } },
  });
  const jiraRes = await receiveJiraDelivery(delivery(jiraBody, { "x-hub-signature": `sha256=${hmacHex("js", jiraBody)}` }, { webhookSecret: "js" }));
  assertEventsMatchManifest("jira", jiraRes);
  assertNoSecretLeak(jiraRes.events, ["5b10a2844c20165700ede21g", "test-account-123", "jsmith", "Jane Smith", "Sam Lee", "jane@acme.test"]);

  const vcBody = JSON.stringify({ id: "w1", type: "deployment.error", payload: { name: "web", target: "production", deployment: { id: "d1", url: "web-abc.vercel.app" }, links: { deployment: "https://vercel.com/acme/web/d1" } } });
  assertEventsMatchManifest("vercel", await receiveVercelDelivery(delivery(vcBody, { "x-vercel-signature": hmacHex("vs", vcBody, "sha1") }, { webhookSecret: "vs" })));
  assertEventsMatchManifest("cloudflare", await receiveCloudflareDelivery(delivery({ name: "Inc", text: "down", alert_type: "incident_alert", ts: 1 }, { "cf-webhook-auth": "cf" }, { webhookSecret: "cf" })));

  const feishuEvt = { schema: "2.0", header: { event_id: "f1", event_type: "im.message.receive_v1", token: "vt" }, event: { sender: { sender_type: "user", sender_id: { open_id: "ou_1" } }, message: { chat_id: "oc_abc123", message_id: "m1", message_type: "text", content: JSON.stringify({ text: "hi" }) } } };
  assertEventsMatchManifest("feishu", await receiveFeishuDelivery(delivery(feishuEvt, {}, { verificationToken: "vt" })));
  const iv = Buffer.alloc(16, 7);
  const cipher = createCipheriv("aes-256-cbc", createHash("sha256").update("ek").digest(), iv);
  const encrypted = Buffer.concat([iv, cipher.update(JSON.stringify(feishuEvt)), cipher.final()]).toString("base64");
  assert.equal((await receiveFeishuDelivery(delivery({ encrypt: encrypted }, {}, { verificationToken: "vt", encryptKey: "ek" }))).events[0].eventId, "feishu:f1");
  assert.equal((await receiveFeishuDelivery(delivery({ encrypt: encrypted }, {}, { verificationToken: "vt" }))).status, 401);
  assert.equal((await receiveFeishuDelivery(delivery({ type: "url_verification", token: "vt", challenge: "c1" }, {}, { verificationToken: "vt" }))).ok, "respond");

  // Wave-2 providers + Grafana alert group identity
  const bb = JSON.stringify({ repository: { full_name: "Acme/App" }, actor: { display_name: "Ann" }, pullrequest: { id: 3, title: "Add @feature", links: { html: { href: "https://bitbucket.org/acme/app/pull-requests/3" } } } });
  assertEventsMatchManifest("bitbucket", await wave2.receiveBitbucketDelivery(delivery(bb, { "x-event-key": "pullrequest:created", "x-request-uuid": "u", "x-hub-signature": `sha256=${hmacHex("bs", bb)}` }, { webhookSecret: "bs" })));
  const ci = JSON.stringify({ id: "c1", type: "workflow-completed", project: { slug: "gh/acme/app", name: "app" }, workflow: { name: "build", status: "failed", url: "https://app.circleci.com/x" }, pipeline: { vcs: { branch: "main" } } });
  assertEventsMatchManifest("circleci", await wave2.receiveCircleCiDelivery(delivery(ci, { "circleci-signature": `v1=${hmacHex("cs", ci)}` }, { webhookSecret: "cs" })));
  assertEventsMatchManifest("buildkite", await wave2.receiveBuildkiteDelivery(delivery({ event: "build.finished", build: { id: "b", number: 4, state: "passed", branch: "main", web_url: "https://buildkite.com/a/b/4" }, pipeline: { slug: "web", name: "Web" } }, { "x-buildkite-token": "bt" }, { webhookToken: "bt" })));
  const st = JSON.stringify({ id: "evt_1", type: "invoice.payment_failed", data: { object: { id: "in_1", amount: 500, currency: "usd" } } });
  assertEventsMatchManifest("stripe", await wave2.receiveStripeDelivery(delivery(st, { "stripe-signature": `t=${ts},v1=${hmacHex("whsec", `${ts}.${st}`)}` }, { signingSecret: "whsec" }), now));
  assertEventsMatchManifest("opsgenie", await wave2.receiveOpsgenieDelivery(delivery({ action: "Create", integrationName: "xmatrix", alert: { alertId: "a", tinyId: "12", message: "DB down" } }, { "x-xmatrix-token": "ot" }, { webhookToken: "ot" })));
  const nl = JSON.stringify({ id: "d1", name: "web", state: "error", branch: "main", error_message: "build failed" });
  const b64 = v => Buffer.from(v).toString("base64url");
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims = b64(JSON.stringify({ iss: "netlify", sha256: createHash("sha256").update(nl).digest("hex") }));
  const jws = `${head}.${claims}.${createHmac("sha256", "ns").update(`${head}.${claims}`).digest("base64url")}`;
  assertEventsMatchManifest("netlify", await wave2.receiveNetlifyDelivery(delivery(nl, { "x-webhook-signature": jws }, { webhookSecret: "ns" })));
  assert.equal((await wave2.receiveNetlifyDelivery(delivery(`${nl} `, { "x-webhook-signature": jws }, { webhookSecret: "ns" }))).status, 401);
  assertEventsMatchManifest("telegram", await wave2.receiveTelegramDelivery(delivery({ update_id: 9, message: { chat: { id: -1001234, title: "Ops" }, from: { username: "ann" }, text: "@bot deploy" } }, { "x-telegram-bot-api-secret-token": "ts" }, { webhookSecret: "ts" })));

  // Grafana order-independent alert group identity
  const gfBase = { receiver: "xmatrix-e2e", groupKey: `{}:{alertname="${"long-group-key-".repeat(40)}"}`, status: "firing", alerts: [{ fingerprint: "f-1", startsAt: "2026-10-03T20:00:00Z", status: "firing", labels: { alertname: "E2E" }, annotations: { summary: "First" } }] };
  const gfId = async p => (await wave2.receiveGrafanaDelivery(delivery(p, { authorization: "Bearer gt" }, { webhookToken: "gt" }))).events[0].eventId;
  const gfFiring = await gfId(gfBase);
  assert.match(gfFiring, /^grafana:[0-9a-f]{64}$/);
  assert.notEqual(await gfId({ ...gfBase, status: "resolved", alerts: [{ ...gfBase.alerts[0], status: "resolved" }] }), gfFiring);
  assert.notEqual(await gfId({ ...gfBase, alerts: [{ ...gfBase.alerts[0], startsAt: "2026-10-03T21:00:00Z" }] }), gfFiring);
  const gfAlerts = Array.from({ length: 8 }, (_, i) => ({ ...gfBase.alerts[0], fingerprint: `f-${i}` }));
  const gfGroup = await gfId({ ...gfBase, alerts: gfAlerts });
  assert.equal(await gfId({ ...gfBase, alerts: [...gfAlerts].reverse() }), gfGroup);
  assert.notEqual(await gfId({ ...gfBase, alerts: gfAlerts.map((a, i) => (i === 7 ? { ...a, startsAt: "later" } : a)) }), gfGroup);

  // Ingress dedupe & automation dispatch
  const appended = []; const fired = [];
  const res = await handleConnectorDelivery({
    env: {}, request: new Request("https://hub.test/x?source=deploys", { method: "POST", body: '{"title":"hi"}', headers: { "x-request-id": "e-9" } }),
    provider: connectorProvider("webhook"), spaceId: "s", ingressKey: "k",
  }, {
    credentials: () => ({ resolve: async () => ({ connectionId: "s:webhook", spaceId: "s", status: "configured", values: { ingressKey: "k" } }) }),
    apps: () => ({ connectorEventRoutes: async ({ sourceRef }) => ({ "webhook:deploys": [{ channelId: "a", authorityRootUserId: "u", features: ["delivery"] }], "webhook:*": [{ channelId: "a", authorityRootUserId: "u", features: ["delivery"] }, { channelId: "b", authorityRootUserId: "u", features: ["delivery"] }] }[sourceRef] ?? []) }),
    append: async (_e, ch) => { appended.push(ch); return new Response("{}"); },
    events: async (_e, inp) => { fired.push(inp); },
  });
  assert.deepEqual([await res.json(), appended.sort(), fired.length, fired[0].event.eventId], [{ ok: true, events: 1, delivered: 2 }, ["a", "b"], 1, "e-9"]);
});

test("Slack and Linear app-level OAuth delivery, workspace retirement, visibility fencing, and OAuth binding", async () => {
  const env = {
    CONNECTOR_SLACK_CLIENT_ID: "slack-app", CONNECTOR_SLACK_CLIENT_SECRET: "slack-client-secret", CONNECTOR_SLACK_SIGNING_SECRET: "slack-signing",
    CONNECTOR_LINEAR_CLIENT_ID: "linear-app", CONNECTOR_LINEAR_CLIENT_SECRET: "linear-client-secret", CONNECTOR_LINEAR_SIGNING_SECRET: "linear-signing",
  };
  const currentGrant = { credentialVersion: 3, grantGeneration: "grant-3" };
  const makeFixture = (bindings = [{ connectionId: "space-a:slack", spaceId: "space-a", ...currentGrant }], readable = () => currentGrant) => {
    const queries = [], routes = [], appends = [], automations = [], visibility = [], retirements = [];
    const apps = {
      async oauthEventConnections(q) { queries.push(q); return bindings; },
      async retireSlackWorkspace(i) { retirements.push(i); return 1; },
      async connectorEventRoutes(q) { routes.push(q); return [{ channelId: `${q.connectionId}:channel`, authorityRootUserId: "owner", features: ["messages", "issue"] }]; },
    };
    return {
      queries, routes, appends, automations, visibility, retirements, apps,
      dependencies: {
        credentials() { throw new Error("must not decrypt arbitrary Space tokens"); },
        apps: () => apps,
        async append(_e, _c, cmd) { appends.push(cmd); return new Response("{}"); },
        async events(_e, trig) { automations.push(trig); },
        async linearVisible(_e, spaceId, ev) { visibility.push({ spaceId, subject: ev.subject }); return readable(spaceId); },
      },
    };
  };
  const sendApp = (provider, payload, f, opts = {}) => {
    const body = JSON.stringify(payload);
    const sec = opts.secret ?? env[`CONNECTOR_${provider.toUpperCase()}_SIGNING_SECRET`];
    const t = String(Math.floor(Date.now() / 1000));
    const headers = provider === "slack"
      ? { "x-slack-request-timestamp": t, "x-slack-signature": `v0=${hmacHex(sec, `v0:${t}:${body}`)}` }
      : { "linear-signature": hmacHex(sec, body), "linear-delivery": "delivery-1" };
    return handleAppConnectorDelivery({ env: opts.env ?? env, provider: connectorProvider(provider), request: new Request(`https://hub.test/api/connectors/${provider}/events?spaceId=attacker`, { method: "POST", headers, body }) }, f.dependencies);
  };
  const slackMsg = (team = "T1") => ({ type: "event_callback", team_id: team, event_id: "Ev1", event_time: 1760000000, event: { type: "message", channel: "C1", user: "U1", text: "hello", ts: "1.2" } });

  // Slack challenge, multi-Space routing, redelivery dedupe, retirement, oversized & 503 failure
  const f1 = makeFixture([{ connectionId: "space-a:slack", spaceId: "space-a" }, { connectionId: "space-b:slack", spaceId: "space-b" }]);
  assert.deepEqual(await (await sendApp("slack", { type: "url_verification", challenge: "c1" }, f1)).json(), { challenge: "c1" });
  assert.equal((await sendApp("slack", { type: "url_verification", challenge: "c1" }, f1, { secret: "wrong" })).status, 401);
  assert.deepEqual(await (await sendApp("slack", slackMsg(), f1)).json(), { ok: true, events: 1, delivered: 2 });
  assert.ok(f1.queries.every(q => q.eventAt === "2025-10-09T08:53:20.000Z") && f1.appends.every(a => !a.channelId.includes("attacker")));
  await sendApp("slack", slackMsg(), f1);
  assert.equal(f1.appends[0].commandId, f1.appends[2].commandId);
  assert.equal((await sendApp("slack", { ...slackMsg(), padding: "x".repeat(256 * 1024) }, makeFixture())).status, 413);
  const f503 = makeFixture(); f503.dependencies.append = async () => new Response("{}", { status: 503 });
  await assert.rejects(sendApp("slack", slackMsg(), f503), /Channel delivery failed/);
  assert.equal(f503.automations.length, 0);

  const fRet = makeFixture();
  const uninst = { type: "event_callback", team_id: "T1", event_id: "Ev2", event_time: 1760000000, event: { type: "app_uninstalled" } };
  assert.deepEqual(await (await sendApp("slack", uninst, fRet)).json(), { ok: true, events: 0, delivered: 0, retired: 1 });
  assert.equal(fRet.retirements[0].uninstalled, true);
  await sendApp("slack", { ...uninst, event: { type: "tokens_revoked", tokens: { bot: ["B1"] } } }, fRet);
  assert.equal(fRet.retirements[1].uninstalled, false);
  await sendApp("slack", { ...uninst, event: { type: "tokens_revoked", tokens: { oauth: ["U1"] } } }, fRet);
  assert.equal(fRet.retirements.length, 2);

  // Linear visibility isolation, reconnect fence, legacy null grantGeneration
  const linEvt = { type: "Issue", action: "create", organizationId: "org-a", webhookTimestamp: Date.now(), data: { id: "issue-private", identifier: "SEC-1", title: "Private", team: { key: "SEC" } } };
  const fLin = makeFixture([{ connectionId: "space-a:linear", spaceId: "space-a", ...currentGrant }, { connectionId: "space-b:linear", spaceId: "space-b", credentialVersion: 5, grantGeneration: "grant-5" }], sid => (sid === "space-a" ? currentGrant : undefined));
  assert.deepEqual(await (await sendApp("linear", linEvt, fLin)).json(), { ok: true, events: 1, delivered: 1 });
  assert.deepEqual([fLin.appends.map(a => a.channelId), fLin.automations.map(a => a.spaceId)], [["space-a:linear:channel"], ["space-a"]]);
  assert.equal((await sendApp("linear", { ...linEvt, webhookTimestamp: Date.now() - 120000 }, fLin)).status, 401);

  const fFence = makeFixture([{ connectionId: "space-a:linear", spaceId: "space-a", ...currentGrant }]);
  let reads = 0;
  fFence.apps.oauthEventConnections = async () => [{ connectionId: "space-a:linear", spaceId: "space-a", credentialVersion: 3, grantGeneration: ++reads === 1 ? "grant-3" : "recreated" }];
  await assert.rejects(sendApp("linear", linEvt, fFence), /Connector Channel delivery failed/u);
  assert.deepEqual([fFence.appends.length, fFence.automations.length], [0, 0]);

  const legacy = { credentialVersion: 3, grantGeneration: null };
  const fLegacy = makeFixture([{ connectionId: "space-a:linear", spaceId: "space-a", ...legacy }], () => legacy);
  assert.deepEqual(await (await sendApp("linear", linEvt, fLegacy)).json(), { ok: true, events: 1, delivered: 1 });

  // OAuth installation extraction
  const origFetch = globalThis.fetch;
  try {
    const mockExchange = async (provider, responses) => {
      globalThis.fetch = async () => Response.json(responses.shift());
      return exchangeOAuthGrant(oauthClient(env, provider), "code", "https://hub.test/cb");
    };
    const slGrant = await mockExchange("slack", [{ ok: true, access_token: "bot", team: { id: "T2", name: "Untrusted" } }]);
    assert.deepEqual(slGrant.installation, { appClientId: "slack-app", installationId: "T2" });
    assertNoSecretLeak(slGrant, [/Untrusted/]);
    const linGrant = await mockExchange("linear", [{ access_token: "lt" }, { data: { organization: { id: "org-2" } } }]);
    assert.deepEqual(linGrant.installation, { appClientId: "linear-app", installationId: "org-2" });
    await assert.rejects(mockExchange("slack", [{ access_token: "t", team: { id: "T1" }, is_enterprise_install: true }]), /workspace/);
  } finally { globalThis.fetch = origFetch; }
});

test("stateful factKey/factRank upserts (Stripe, Vercel, GitHub) and committed message wakeups", async () => {
  // 1. Stripe & Vercel factKey + monotonic factRank
  const calls = [];
  const route = { channelId: "ch-fact-1", authorityRootUserId: "user-1" };
  const inv1 = stripeEvent({ id: "evt_1", type: "invoice.payment_failed", data: { object: { id: "in_123", amount_due: 2000, currency: "usd", status: "open" } }, livemode: true });
  const inv2 = stripeEvent({ id: "evt_2", type: "invoice.paid", data: { object: { id: "in_123", amount_paid: 2000, currency: "usd", status: "paid" } }, livemode: true });
  await appendToRoutes({}, async (_e, _c, cmd) => { calls.push(cmd); return Response.json({ ok: true }); }, "stripe", inv1, [route]);
  await appendToRoutes({}, async (_e, _c, cmd) => { calls.push(cmd); return Response.json({ ok: true }); }, "stripe", inv2, [route]);
  assert.deepEqual([calls[0].messageId, calls[1].messageId, calls[0].upsertFact, calls[0].residual.appMetadata.xmatrixFactKey],
    [connectorFactMessageId("stripe", "object:in_123", "ch-fact-1"), connectorFactMessageId("stripe", "object:in_123", "ch-fact-1"), true, "object:in_123"]);

  const vBody = type => JSON.stringify({ id: type, type, payload: { name: "xmatrix-web", target: "production", deployment: { id: "dpl_999", url: "xmatrix-999.vercel.app" } } });
  const v1 = await receiveVercelDelivery(delivery(vBody("deployment.created"), { "x-vercel-signature": hmacHex("s", vBody("deployment.created"), "sha1") }, { webhookSecret: "s" }));
  const v2 = await receiveVercelDelivery(delivery(vBody("deployment.ready"), { "x-vercel-signature": hmacHex("s", vBody("deployment.ready"), "sha1") }, { webhookSecret: "s" }));
  assert.ok(v1.events[0].factKey === "deployment:dpl_999" && v2.events[0].factKey === "deployment:dpl_999" && v2.events[0].factRank > v1.events[0].factRank);

  // 2. GitHub release fact upsert + lower-rank guard + code scanning card
  const { appended, woken, append } = createInMemoryGitHubFactStore();
  const ghRoute = { relationId: "r-rel", installationId: "42", sourceRef: "github:repo:lambdalabshq/xmatrix", sourceKind: "repository", createdAt: "2026-01-01T00:00:00.000Z", spaceId: "space-1", channelId: "ch-rel-1", connectionId: "conn-1", authorityRootUserId: "user-1", features: ["releases"] };
  for (const [del, action, tag] of [["d-pub", "published", "v5.0.5"], ["d-pre", "prereleased", "untagged"], ["d-cre", "created", "untagged"]]) {
    await dispatchProductGitHubWebhook({
      env: {}, event: "release", delivery: del,
      payload: { installation: { id: 42 }, action, repository: { name: "xmatrix", owner: { login: "LambdaLabsHQ" }, private: false, visibility: "public" }, release: { id: 777001, name: "Rel", tag_name: tag, html_url: `https://github.com/LambdaLabsHQ/xmatrix/releases/tag/${tag}` } },
    }, { exposure: { channel: async () => ({ id: "ch-rel-1", spaceId: "space-1", mode: "open" }), openParticipation: async () => true }, resolveRoutes: async () => [ghRoute], delegated: async () => true, append });
  }
  const expId = connectorFactMessageId("github", "release:lambdalabshq/xmatrix:777001", "ch-rel-1");
  assert.deepEqual(appended.map(a => [a.messageId, a.residual.appMetadata.xmatrixFactRank]), [[expId, 30], [expId, 20], [expId, 10]]);
  assert.equal(appended[0].residual.appMetadata[EVENT_CARD_METADATA_KEY].tone, "good");
  assert.deepEqual(woken.map(w => w.sourceMessageId), [expId]);
  const alert = githubRepositoryWebhookEvent("code_scanning_alert", { action: "created", alert: { number: 97, html_url: "https://attacker.invalid/", rule: { description: "secret" } } }, { owner: "acme", repo: "app", url: "https://github.com/acme/app" });
  assert.deepEqual([alert.factKey, alert.card.tone, alert.card.link.url, JSON.stringify(alert.card).includes("secret")], ["code_scanning_alert:acme/app:97", "bad", "https://github.com/acme/app/security/code-scanning/97", false]);

  let storedMeta;
  const loadAppend = await compileCommonJsSourceModule(new URL("../src/product-message-append.ts", import.meta.url));
  const { dispatchProductMessageAppend } = loadAppend(spec => spec === "./channel-messages" ? {
    appendChannelMessage: async () => ({}), channelMessageResult: async fn => ({ ok: true, payload: await fn() }),
    upsertChannelAppFact: async (_e, inp) => { const out = inp.merge(storedMeta); if (!out.unchanged) storedMeta = out.appMetadata; return { ok: true, mode: out.unchanged ? "unchanged" : "edited", messageId: inp.messageId, outcome: out }; },
  } : {});
  const factCmd = (eid, rank, body) => ({ commandId: `cmd:${eid}`, messageId: "app:github:fact:release:acme/app:1:ch-1", appAuthorId: "github", principal: { kind: "user", id: "u-1" }, upsertFact: true, body, residual: { appMetadata: { xmatrixFactKey: "release:acme/app:1", xmatrixFactEventId: eid, xmatrixFactRank: rank } } });
  assert.equal((await (await dispatchProductMessageAppend({}, "ch-1", factCmd("evt-pub", 30, "pub"))).json()).mode, "edited");
  assert.equal((await (await dispatchProductMessageAppend({}, "ch-1", factCmd("evt-pre", 20, "pre"))).json()).mode, "unchanged");
  assert.equal(storedMeta.xmatrixFactEventId, "evt-pub");

  // 3. Committed connector message wakeups & post-commit Instance ID / retired control notices / all_live stamp
  const wakes = [], deliveries = [], aboutSchedules = [];
  let rejected = false;
  const blockWake = await loadCommonJsSourceModule(new URL("../src/unified-block-wake.ts", import.meta.url), () => ({ wakeRestingInstances: async (_e, inp) => { wakes.push(inp); } }));
  const appendMod = await loadCommonJsSourceModule(new URL("../src/product-message-append.ts", import.meta.url), name => ({
    "@xmatrix/protocol": protocol, "./channel-about-schedule": { scheduleChannelAbout: async (_e, i) => { aboutSchedules.push(i); } },
    "./connector-message-delivery": connectorDelivery, "./message-sender-presentation": { productMessageSenderPresentation: s => s }, "./unified-block-wake": blockWake,
    "./channel-messages": {
      appendChannelMessage: async (_e, _c, cmd) => ({ sequence: 7, senderSnapshot: { kind: cmd.appAuthorId ? "app" : "system", identityId: cmd.appAuthorId } }),
      channelMessageResult: async run => (rejected ? { ok: false, response: new Response(null, { status: 403 }) } : { ok: true, payload: await run() }),
      committedLiveRouting: () => ({}), publishChannelLiveDelivery: async (_e, _w, _c, p) => { deliveries.push(p); },
    },
  })[name]);
  const cmd = { commandId: "receipt", messageId: "receipt", appAuthorId: "github", body: "@auto /stop all", residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "instance" } } };
  await appendMod.dispatchProductMessageAppend({}, "channel", cmd);
  await appendMod.dispatchProductMessageAppend({}, "channel", { ...cmd, messageId: "event", residual: {} });
  await appendMod.dispatchProductMessageAppend({}, "channel", { ...cmd, residual: { appMetadata: { xmatrixProvenance: "system_fact" } } });
  await appendMod.dispatchProductMessageAppend({}, "channel", { ...cmd, appAuthorId: undefined });
  rejected = true;
  assert.equal((await appendMod.dispatchProductMessageAppend({}, "channel", cmd)).status, 403);
  assert.deepEqual([wakes.length, wakes[0].targetInstanceId, wakes[1].targetInstanceId, deliveries.length, aboutSchedules.length], [2, "instance", undefined, 4, 4]);

  const commands = [], notices = [], postWakes = [];
  const loadPost = overrides => loadCommonJsSourceModule(new URL("../src/product-message-post-commit.ts", import.meta.url), name => {
    if (name === "@xmatrix/core-mbt") return coreMbt;
    if (name === "@xmatrix/protocol") return protocol;
    if (name === "./deployment-origins") return deploymentOrigins;
    return overrides(name);
  });
  const pc1 = await loadPost(name => name === "./connectors/registry" ? { connectorForCommand: () => ({ id: "gmail", commands: { run: async i => { commands.push(i); } } }) }
    : name === "./registration-launch-dispatch" ? { wakeRestingInstances: async () => ({}) } : {});
  await pc1.dispatchProductMessagePostCommit({ env: {}, channelId: "channel", messageId: "command", body: "@gmail:read:id", senderKind: "agent", senderId: "registration", senderInstanceId: "instance", actorUserId: "owner" });
  assert.deepEqual([commands[0].senderId, commands[0].actorUserId], ["instance", "owner"]);

  const pc2 = await loadPost(name => ({
    "./product-agent-mention-authority-adapter": { dispatchProductAgentSystemNotice: async i => { notices.push(i.body); } },
    "./registration-launch-dispatch": { wakeRestingInstances: async (_e, i) => { postWakes.push(i); }, dispatchRegistrationLaunchesAfterMessage: async () => false },
    "./postgres-observability": { recordAgentLaunchStage: () => {} },
    "./connectors/registry": { connectorForCommand: () => undefined },
    "./server-error-diagnostic": { captureServerErrorDiagnostic: () => ({ diagnosticId: "diag", causes: [] }) },
  })[name] ?? {});
  assert.deepEqual((await pc2.dispatchProductMessagePostCommit({ env: {}, channelId: "channel", messageId: "c", body: "@deepseek:45789d7f:1:stop", senderKind: "agent", senderId: "reg", actorUserId: "owner" })).refusals, [protocol.RETIRED_AGENT_CONTROL_NOTICE]);
  assert.deepEqual((await pc2.dispatchProductMessagePostCommit({ env: {}, channelId: "channel", messageId: "c", body: "@deepseek:45789d7f:3:reborn", senderKind: "agent", senderId: "reg", actorUserId: "owner" })).refusals, [protocol.RETIRED_AGENT_CONTROL_NOTICE]);
  assert.equal(notices.length, 2);
  for (const mode of ["all_live", "none"]) {
    await pc2.dispatchProductMessagePostCommit({ env: {}, channelId: "channel", messageId: mode, body: "review", senderKind: "agent", senderId: "reg", actorUserId: "owner", workTarget: { mode, targetInstanceId: null } });
  }
  assert.deepEqual(postWakes.map(w => [w.sourceMessageId, w.targetInstanceId]), [["all_live", undefined]]);
});
