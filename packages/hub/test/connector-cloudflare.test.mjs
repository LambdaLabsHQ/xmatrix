import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { CLOUDFLARE_ACTIONS, CLOUDFLARE_SUBSCRIPTIONS, cloudflareGrantContext, readOnlySql } from "../src/connectors/cloudflare-api.ts";
import { receiveCloudflareDelivery } from "../src/connectors/cloudflare-events.ts";
import { addCloudflareLogin, parseCloudflareLogins } from "../src/connectors/cloudflare-logins.ts";
import { refreshOAuthFields } from "../src/connectors/oauth.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { withFetch, withRouteDouble } from "./support/fetch-responses.mjs";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";
const ZONE = "abcdefabcdefabcdefabcdefabcdefab";
const LOGIN_A = "11111111-1111-4111-8111-111111111111";
const LOGIN_B = "22222222-2222-4222-8222-222222222222";
const SPACE = "space-1";
const INGRESS = `https://hub.test/api/connectors/cloudflare/events/${SPACE}/ingress-key`;
const credentials = { oauthToken: "cf-token", webhookSecret: "cf-secret", ingressKey: "ingress-key" };
const env = { HUB_URL: "https://hub.test" };

function withApi(routes, work) {
  return withRouteDouble(routes, {
    pathPrefix: "/client/v4/",
    onMissing: (call) => Response.json({ success: false, errors: [{ code: 7003, message: `no route ${call.method} ${call.path}` }] }, { status: 404 }),
    toResponse: (result) => result instanceof Response ? result : Response.json({ success: true, errors: [], result }),
  }, work);
}

const parseCmd = (body) => { const p = parseActionCommand("cloudflare", body); return { action: CLOUDFLARE_ACTIONS[p.actionId], input: CLOUDFLARE_ACTIONS[p.actionId].parse(p.statement) }; };
const actWith = (creds, body, routes) => { const { action, input } = parseCmd(body); assert.equal(typeof input, "object", String(input)); return withApi(routes, () => action.execute({ credentials: creds }, input)); };
const oneAccount = { "GET accounts": [{ id: ACCOUNT, name: "Acme" }] };
const act = (body, routes) => actWith(credentials, body, { ...oneAccount, ...routes });
const delivery = (body, secret = "cf-secret") => ({ rawBody: JSON.stringify(body), headers: new Headers({ "cf-webhook-auth": secret }), url: new URL("https://hub.test/ingress"), credentials: { webhookSecret: "cf-secret" } });
const storedLogin = (id, accessToken, accounts) => ({ id, accessToken, refreshToken: `${accessToken}-refresh`, expiresAt: Date.now() + 3_600_000, accounts, connectedBy: "user-1", connectedAt: "2026-10-17T00:00:00.000Z" });
const twoLogins = { webhookSecret: "cf-secret", ingressKey: "ingress-key", accountId: ACCOUNT, logins: JSON.stringify([storedLogin(LOGIN_A, "token-a", [{ id: ACCOUNT, name: "Acme" }]), storedLogin(LOGIN_B, "token-b", [{ id: OTHER, name: "Side project" }])]) };
const perToken = { "GET accounts": (c) => c.authorization === "Bearer token-a" ? [{ id: ACCOUNT, name: "Acme" }] : [{ id: OTHER, name: "Side project" }] };
const expectReconnect = (fn, pat) => withFetch(async (u) => new URL(String(u)).pathname.endsWith("/accounts") ? Response.json({ success: true, result: [{ id: ACCOUNT, name: "Acme" }] }) : Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }), () => assert.rejects(fn(), pat));

test("Cloudflare alerts & subscriptions: routing, secret check, policy lifecycle, and multi-account routing", async () => {
  const alert = { name: "xMatrix · workers_observability_real_time_issue", text: "New issue @admin", data: { service: "xmatrix-hub", count: 42, nested: { ignored: true } }, ts: 1, account_id: ACCOUNT, alert_type: "workers_observability_real_time_issue", alert_correlation_id: "corr-1", alert_event: "ALERT_STATE_EVENT_START" };
  const fired = await receiveCloudflareDelivery(delivery(alert));
  assert.deepEqual([fired.events[0].sourceRef, fired.events[0].feature, fired.events[0].eventId], ["cloudflare:workers_observability_real_time_issue", "fired", "cloudflare:corr-1:start"]);
  assert.doesNotMatch(fired.events[0].body, /@admin|ignored/u);
  const resolved = await receiveCloudflareDelivery(delivery({ ...alert, alert_event: "ALERT_STATE_EVENT_END" }));
  assert.deepEqual([resolved.events[0].feature, resolved.events[0].eventId], ["resolved", "cloudflare:corr-1:end"]);
  assert.deepEqual(APP_CONNECTOR_PROVIDER_MANIFESTS.find((m) => m.id === "cloudflare").events.features.map((f) => f.id), ["fired", "resolved"]);
  assert.equal((await receiveCloudflareDelivery(delivery({ text: "Hello World! This is a test message" }))).events[0].sourceRef, "cloudflare:test");
  assert.equal((await receiveCloudflareDelivery(delivery({ text: "x" }, "wrong"))).status, 401);

  const alerts = { [`GET accounts/${ACCOUNT}/alerting/v3/available_alerts`]: { Obs: [{ type: "workers_observability_real_time_issue" }], Status: [{ type: "incident_alert" }] } };
  const created = await withApi({ ...oneAccount, ...alerts, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [], [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [], [`POST accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: { id: "hook-1" }, [`POST accounts/${ACCOUNT}/alerting/v3/policies`]: { id: "policy-1" } },
    () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "workers_observability_real_time_issue", subscribed: true }));
  assert.equal(created.calls.find((c) => c.method === "POST" && c.path.endsWith("/webhooks")).body.url, INGRESS);

  // Rotate secret in place, replace stale ingress URL, reject unknown alert, unsubscribe only own policy.
  const rotated = await withApi({ ...oneAccount, ...alerts, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [{ id: "p1", name: `xMatrix · workers_observability_real_time_issue · ${SPACE}`, alert_type: "workers_observability_real_time_issue", mechanisms: { webhooks: [{ id: "hook-1" }] } }], [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [{ id: "hook-1", url: INGRESS }], [`PUT accounts/${ACCOUNT}/alerting/v3/destinations/webhooks/hook-1`]: { id: "hook-1" } },
    () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials: { ...credentials, webhookSecret: "rotated" }, source: "workers_observability_real_time_issue", subscribed: true }));
  assert.deepEqual(rotated.calls.filter((c) => c.method !== "GET").map((c) => [c.method, c.body.secret]), [["PUT", "rotated"]]);

  const replaced = await withApi({ ...oneAccount, ...alerts, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [{ id: "stale", name: `xMatrix · incident_alert · ${SPACE}`, alert_type: "incident_alert", mechanisms: { webhooks: [{ id: "old" }] } }], [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [{ id: "old", url: "https://hub.test/old" }], [`POST accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: { id: "h2" }, [`DELETE accounts/${ACCOUNT}/alerting/v3/policies/stale`]: {}, [`POST accounts/${ACCOUNT}/alerting/v3/policies`]: { id: "fresh" } },
    () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "incident_alert", subscribed: true }));
  assert.deepEqual(replaced.calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path.split("/").at(-1)}`), ["POST webhooks", "DELETE stale", "POST policies"]);

  assert.match((await withApi({ ...oneAccount, ...alerts, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [] }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "notification", subscribed: true }))).value, /not a Cloudflare alert type/u);
  assert.equal((await withApi({}, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "*", subscribed: true }))).calls.length, 0);
  const unsub = await withApi({ ...oneAccount, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [{ id: "p1", name: `xMatrix · incident_alert · ${SPACE}`, alert_type: "incident_alert" }, { id: "p2", name: "Team pager", alert_type: "incident_alert" }], [`DELETE accounts/${ACCOUNT}/alerting/v3/policies/p1`]: {} },
    () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "incident_alert", subscribed: false }));
  assert.deepEqual(unsub.calls.filter((c) => c.method === "DELETE").map((c) => c.path), [`accounts/${ACCOUNT}/alerting/v3/policies/p1`]);

  // Multi-account delivery routing & default-account subscription rule
  assert.equal((await receiveCloudflareDelivery({ ...delivery({ ...alert, account_id: OTHER, alert_type: "incident_alert" }), credentials: twoLogins })).events[0].sourceRef, `cloudflare:${OTHER}/incident_alert`);
  assert.equal((await receiveCloudflareDelivery({ ...delivery({ ...alert, account_id: ACCOUNT, alert_type: "incident_alert" }), credentials: twoLogins })).events[0].sourceRef, "cloudflare:incident_alert");
  assert.match((await withApi(perToken, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials: twoLogins, source: `${ACCOUNT}/incident_alert`, subscribed: true }))).value, /default account/u);
});

test("Cloudflare logins, multi-login refresh, verify, Workers logs/deployments/rollback/secrets, and D1 SQL guard", async () => {
  const two = { "GET accounts": [{ id: ACCOUNT }, { id: OTHER }] };
  await withApi(two, () => connectorProvider("cloudflare").verify(credentials));
  await assert.rejects(withApi({ "GET accounts": [] }, () => connectorProvider("cloudflare").verify(credentials)), /reaches no account/u);
  assert.deepEqual((await withApi(oneAccount, () => cloudflareGrantContext("t"))).value, { accountId: ACCOUNT });

  // Login management, size cap, and selective expiring-grant refresh.
  const first = addCloudflareLogin({}, { accessToken: "a1", refreshToken: "r1", expiresAt: 1, accounts: [{ id: ACCOUNT, name: "Acme" }], actorUserId: "u1" });
  const second = addCloudflareLogin({ ...first, accountId: ACCOUNT }, { accessToken: "b1", refreshToken: "r2", expiresAt: 1, accounts: [{ id: OTHER, name: "Side" }], actorUserId: "u2" });
  assert.equal(parseCloudflareLogins(second.logins).length, 2);
  assert.throws(() => parseCloudflareLogins('[{"id":"x"}]'), /unreadable/u);
  const stale = { ...storedLogin(LOGIN_A, "token-a", [{ id: ACCOUNT, name: "Acme" }]), expiresAt: Date.now() - 1 };
  const fresh = storedLogin(LOGIN_B, "token-b", [{ id: OTHER, name: "Side" }]);
  const used = [];
  await withFetch(async (_u, init) => { used.push(new URLSearchParams(String(init.body)).get("refresh_token")); return Response.json({ access_token: "token-a2", refresh_token: "r2", expires_in: 3600 }); }, async () => {
    const fields = await refreshOAuthFields({ CONNECTOR_CLOUDFLARE_CLIENT_ID: "id", CONNECTOR_CLOUDFLARE_CLIENT_SECRET: "sec" }, "cloudflare", { logins: JSON.stringify([stale, fresh]) });
    assert.deepEqual(used, ["token-a-refresh"]);
    assert.equal(parseCloudflareLogins(fields.logins)[0].accessToken, "token-a2");
  });

  // query_logs, list_deployments, rollback, list_worker_secrets, put_worker_secret.
  const logs = await act("@cloudflare:query_logs:xmatrix-hub 30", { [`POST accounts/${ACCOUNT}/workers/observability/telemetry/query`]: { calculations: [{ aggregates: [{ count: 5, groups: [{ key: "$metadata.message", value: "fail" }] }, { count: 900, groups: [{ key: "$metadata.message", value: "hibernation" }] }] }] } });
  assert.match(logs.value.summary, /905 error events[\s\S]*900 ×.*5 ×/su);
  const history = { [`GET accounts/${ACCOUNT}/workers/scripts/xmatrix-web/deployments`]: { deployments: [{ id: "d1", created_on: "2026-10-04T17:00:00Z", versions: [{ version_id: LOGIN_A, percentage: 100 }] }, { id: "d2", created_on: "2026-10-04T19:00:00Z", versions: [{ version_id: LOGIN_B, percentage: 100 }], annotations: { "workers/message": "v2" } }] } };
  assert.match((await act("@cloudflare:list_deployments:xmatrix-web", history)).value.summary, /2 recent deployments/u);
  const rb = await act("@cloudflare:rollback:xmatrix-web errors", { ...history, [`POST accounts/${ACCOUNT}/workers/scripts/xmatrix-web/deployments`]: { id: "d3" } });
  assert.deepEqual(rb.calls.find((c) => c.method === "POST").body.versions, [{ version_id: LOGIN_A, percentage: 100 }]);

  const secVal = "https://0123456789abcdef0123456789abcdef@o12345.ingest.us.sentry.io/999";
  const secRes = await withApi({ ...oneAccount, [`GET accounts/${ACCOUNT}/workers/scripts/api/secrets`]: [{ name: "SENTRY_DSN", type: "secret_text" }], [`PUT accounts/${ACCOUNT}/workers/scripts/api/secrets`]: { name: "SENTRY_DSN", type: "secret_text" } },
    () => CLOUDFLARE_ACTIONS.put_worker_secret.execute({ credentials: { apiToken: "cf-token", accountId: ACCOUNT } }, { script: "api", name: "SENTRY_DSN", value: secVal }));
  assertNoSecretLeak(secRes.value.summary, [secVal]);

  // D1 read-only SQL guard (verified against real SQLite!) + bounded rows + reconnect error.
  for (const sql of ["WITH /* ' */ c AS (SELECT 1) DELETE FROM victims RETURNING * -- '", "SELECT 1 /* ' */; DELETE FROM victims; -- '", "DELETE FROM users", "PRAGMA table_info(users)"]) {
    if (sql.includes("victims")) {
      const db = new DatabaseSync(":memory:");
      try { db.exec("CREATE TABLE victims(id INTEGER); INSERT INTO victims VALUES (1)"); db.exec(sql); assert.equal(db.prepare("SELECT count(*) AS n FROM victims").get().n, 0); } finally { db.close(); }
    }
    assert.equal(typeof readOnlySql(sql), "string", sql);
  }
  assert.equal(readOnlySql("SELECT 'DELETE; DROP' AS note FROM \"update\" -- ; DROP\n;"), undefined);
  const dbId = "ec3c5545-4bb5-42e3-b86a-4935cdf85dba";
  const d1 = await actWith(twoLogins, `@cloudflare:query_database:${OTHER}/stockpulse-db SELECT source, views FROM PageViews`, { ...perToken, [`GET accounts/${OTHER}/d1/database`]: [{ name: "stockpulse-db", uuid: dbId }], [`POST accounts/${OTHER}/d1/database/${dbId}/query`]: [{ results: Array.from({ length: 60 }, (_, i) => ({ source: i ? "direct" : "pod\tcast", views: i })), success: true, meta: { rows_read: 60 } }] });
  assert.equal(d1.value.data.rows.length, 50);
  await expectReconnect(() => CLOUDFLARE_ACTIONS.list_databases.execute({ credentials: { oauthToken: "old" } }, {}), /grant D1 read access/u);
});

test("Cloudflare zones, DNS CRUD/upsert/delete/prepare, registrar, zone settings, multi-login fallback, and Email Sending", async () => {
  const zone = { "GET zones": [{ id: ZONE, name: "xmatrix.page", status: "active" }] };
  const dnsId = "99999999999999999999999999999999";
  const dnsRoute = `zones/${ZONE}/dns_records`;
  const alias = { id: dnsId, type: "CNAME", name: "beta.xmatrix.page", content: "before.example.org", ttl: 60, proxied: false };
  const dnsRoutes = (...recs) => ({ ...zone, [`GET ${dnsRoute}`]: recs });
  const settingRoute = `zones/${ZONE}/settings/http3`;
  const h3 = { id: "http3", value: "on", editable: true };

  assert.match((await act("@cloudflare:list_zones:*", zone)).value.summary, /xmatrix\.page/u);
  assert.match((await act("@cloudflare:list_dns:xmatrix.page CNAME beta", dnsRoutes(alias))).value.summary, new RegExp(dnsId, "u"));
  assert.equal((await act("@cloudflare:put_dns:xmatrix.page A @ 192.0.2.1", { ...zone, [`GET ${dnsRoute}`]: [{ type: "A", name: "xmatrix.page", content: "192.0.2.1" }] })).calls.some((c) => c.method === "POST"), false);
  const mx = await act("@cloudflare:put_dns:xmatrix.page MX @ 10 mail.xmatrix.page", { ...dnsRoutes(), [`POST ${dnsRoute}`]: { id: "mx" } });
  assert.equal(mx.calls.find((c) => c.method === "POST").body.priority, 10);
  assert.equal((await act("@cloudflare:create_zone:example.dev", { "GET zones": [], "POST zones": { id: ZONE, name: "example.dev" } })).calls.find((c) => c.method === "POST").body.name, "example.dev");
  assert.match((await act("@cloudflare:attach_domain:www.xmatrix.page xmatrix-web", { ...zone, [`PUT accounts/${ACCOUNT}/workers/domains`]: { hostname: "www.xmatrix.page", service: "xmatrix-web" } })).value.summary, /Attached www\.xmatrix\.page/u);

  // Registrar check & register
  const standard = { name: "xmatrix.page", registrable: true, tier: "standard", pricing: { currency: "USD", registration_cost: "10.20", renewal_cost: "10.20" } };
  assert.match((await act("@cloudflare:check_domain:xmatrix.page", { [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [standard] } })).value.summary, /USD 10\.20/u);
  assert.match((await act("@cloudflare:register_domain:xmatrix.page", { [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [standard] }, [`POST accounts/${ACCOUNT}/registrar/registrations`]: { state: "in_progress", context: { domain_name: "xmatrix.page" } } })).value.summary, /registration in_progress/u);
  await assert.rejects(act("@cloudflare:register_domain:premium.page", { [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [{ ...standard, name: "premium.page", tier: "premium" }] } }), /premium/u);

  // DNS update, upsert, delete prepare/snapshot/revocation, and zone settings
  const patch = await act(`@cloudflare:update_dns:${ACCOUNT}/xmatrix.page CNAME beta ${dnsId} {"ttl":300}`, { ...dnsRoutes(alias), [`PATCH ${dnsRoute}/${dnsId}`]: { ...alias, ttl: 300 } });
  assert.deepEqual(patch.calls.at(-1).body, { ttl: 300 });
  const upsertCmd = '@cloudflare:upsert_dns:xmatrix.page CNAME beta {"content":"new.example.org","proxied":true}';
  assert.equal((await act(upsertCmd, { ...dnsRoutes(), [`POST ${dnsRoute}`]: { ...alias, content: "new.example.org", ttl: 1, proxied: true } })).calls.at(-1).method, "POST");
  assert.equal((await act(upsertCmd, { ...dnsRoutes(alias), [`PATCH ${dnsRoute}/${dnsId}`]: { ...alias, content: "new.example.org", ttl: 1, proxied: true } })).calls.at(-1).method, "PATCH");
  await assert.rejects(act(upsertCmd, dnsRoutes(alias, { ...alias, id: ACCOUNT })), /multiple|ambiguous/iu);
  const { action: upAct, input: upIn } = parseCmd('@cloudflare:upsert_dns:xmatrix.page CNAME beta {"content":"new.example.org"}');
  const frozenCreate = (await withApi({ ...oneAccount, ...dnsRoutes() }, () => upAct.prepare({ credentials }, upIn))).value;
  await assert.rejects(withApi({ ...oneAccount, ...dnsRoutes(alias) }, () => upAct.execute({ credentials }, frozenCreate)), /changed/iu);

  const delCmd = `@cloudflare:delete_dns:xmatrix.page A beta ${dnsId}`;
  const recA = { ...alias, type: "A", content: "192.0.2.1" };
  const delRoutes = { ...oneAccount, ...dnsRoutes(recA), [`DELETE ${dnsRoute}/${dnsId}`]: { id: dnsId } };
  const { action: delAct, input: delIn } = parseCmd(delCmd);
  const frozenDel = (await withApi(delRoutes, () => delAct.prepare({ credentials }, delIn))).value;
  await assert.rejects(withApi(delRoutes, () => delAct.execute({ credentials, authorizeWrite: async () => { throw new Error("access changed"); } }, frozenDel)), /access changed/u);
  assert.deepEqual((await withApi(delRoutes, () => delAct.execute({ credentials }, frozenDel))).calls.filter((c) => c.method === "DELETE").map((c) => c.path), [`${dnsRoute}/${dnsId}`]);

  const setRoutes = { ...zone, [`GET ${settingRoute}`]: h3, [`PATCH ${settingRoute}`]: { ...h3, value: "off" } };
  assert.match((await act(`@cloudflare:read_zone_setting:${ACCOUNT}/xmatrix.page http3`, setRoutes)).value.summary, /http3.*on/iu);
  assert.deepEqual((await act("@cloudflare:update_zone_setting:xmatrix.page http3 off", setRoutes)).calls.at(-1).body, { value: "off" });

  // Multi-login 403 fallback vs non-retryable 502 write
  const sameAcc = { accountId: ACCOUNT, logins: JSON.stringify([storedLogin(LOGIN_A, "t1", oneAccount["GET accounts"]), storedLogin(LOGIN_B, "t2", oneAccount["GET accounts"])]) };
  for (const status of [403, 502]) {
    let attempts = 0;
    const run = () => actWith(sameAcc, "@cloudflare:update_zone_setting:xmatrix.page http3 off", { ...oneAccount, ...zone, [`GET ${settingRoute}`]: h3, [`PATCH ${settingRoute}`]: () => ++attempts === 1 ? Response.json({ message: "Auth" }, { status }) : { ...h3, value: "off" } });
    if (status === 403) await run(); else await assert.rejects(run(), /502/u);
    assert.equal(attempts, status === 403 ? 2 : 1);
  }

  // send_email parsing, prepare, send, bounce refusal, and reconnect error
  const emailCmd = `@cloudflare:send_email:${OTHER}/alice@example.com from:hello@madebyrobot.net reply_to:support@madebyrobot.net Update\nHello.`;
  assert.equal(parseCmd(emailCmd).input.replyTo, "support@madebyrobot.net");
  let auths = 0;
  const sent = await withApi({ ...perToken, [`POST accounts/${OTHER}/email/sending/send`]: { delivered: ["alice@example.com"], queued: [], permanent_bounces: [], message_id: "m-1" } },
    () => CLOUDFLARE_ACTIONS.send_email.execute({ credentials: twoLogins, authorizeWrite: async () => { auths++; } }, parseCmd(emailCmd).input));
  assert.equal(auths, 1);
  assert.match(sent.value.summary, /delivered, message m-1/u);
  await assert.rejects(act("@cloudflare:send_email:alice@example.com from:hello@madebyrobot.net Hi\nBody", { [`POST accounts/${ACCOUNT}/email/sending/send`]: { delivered: [], queued: [], permanent_bounces: ["alice@example.com"] } }), /permanently bounced/u);
  await expectReconnect(() => CLOUDFLARE_ACTIONS.send_email.execute({ credentials: { oauthToken: "old" } }, { to: "a@b.co", from: "c@d.co", subject: "Hi", body: "B" }), /Email Sending write access/u);

  for (const bad of ['upsert_dns:xmatrix.page A beta {"content":"1.2.3.4","ttl":59}', 'upsert_dns:xmatrix.page TXT beta {"content":"x","proxied":false}', 'delete_dns:xmatrix.page CNAME beta', 'update_zone_setting:xmatrix.page ssl off', 'put_dns:xmatrix.page SRV www host']) {
    assert.equal(typeof parseCmd(`@cloudflare:${bad}`).input, "string", bad);
  }
});
