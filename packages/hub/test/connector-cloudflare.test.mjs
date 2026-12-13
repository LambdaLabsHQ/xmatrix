import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";

import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { receiveCloudflareDelivery } from "../src/connectors/cloudflare-events.ts";
import { CLOUDFLARE_ACTIONS, CLOUDFLARE_SUBSCRIPTIONS, cloudflareGrantContext } from "../src/connectors/cloudflare-api.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { addCloudflareLogin, parseCloudflareLogins } from "../src/connectors/cloudflare-logins.ts";
import { refreshOAuthFields } from "../src/connectors/oauth.ts";
import { readOnlySql } from "../src/connectors/cloudflare-api.ts";
import { withFetch, withRouteDouble } from "./support/fetch-responses.mjs";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const SPACE = "space-1";
const INGRESS = `https://hub.test/api/connectors/cloudflare/events/${SPACE}/ingress-key`;
const credentials = { oauthToken: "cf-token", webhookSecret: "cf-secret", ingressKey: "ingress-key" };
const env = { HUB_URL: "https://hub.test" };

/* A Cloudflare API double keyed by "METHOD path"; every call is recorded. */
function withApi(routes, work) {
  return withRouteDouble(routes, {
    pathPrefix: "/client/v4/",
    onMissing: (call) => Response.json({ success: false, errors: [{ code: 7003, message: `no route ${call.method} ${call.path}` }] }, { status: 404 }),
    toResponse: (result) => result instanceof Response ? result : Response.json({ success: true, errors: [], result }),
  }, work);
}

function parseCommand(body) {
  const parsed = parseActionCommand("cloudflare", body);
  assert.ok(parsed, body);
  return { action: CLOUDFLARE_ACTIONS[parsed.actionId], input: CLOUDFLARE_ACTIONS[parsed.actionId].parse(parsed.statement) };
}

const oneAccount = { "GET accounts": [{ id: ACCOUNT, name: "Acme" }] };
const alerts = { [`GET accounts/${ACCOUNT}/alerting/v3/available_alerts`]: {
  "Workers Observability": [{ type: "workers_observability_real_time_issue" }],
  "Cloudflare Status": [{ type: "incident_alert" }],
} };

function delivery(body, secret = "cf-secret") {
  return { rawBody: JSON.stringify(body), headers: new Headers({ "cf-webhook-auth": secret }),
    url: new URL("https://hub.test/ingress"), credentials: { webhookSecret: "cf-secret" } };
}

test("Cloudflare alerts route by alert type and report whether they fired or resolved", async () => {
  const alert = { name: "xMatrix · workers_observability_real_time_issue", text: "New issue on xmatrix-hub @admin",
    data: { service: "xmatrix-hub", count: 42, nested: { ignored: true } }, ts: 1, account_id: ACCOUNT,
    alert_type: "workers_observability_real_time_issue", alert_correlation_id: "corr-1", alert_event: "ALERT_STATE_EVENT_START" };
  const fired = await receiveCloudflareDelivery(delivery(alert));
  assert.equal(fired.ok, true);
  const [event] = fired.events;
  assert.equal(event.sourceRef, "cloudflare:workers_observability_real_time_issue");
  assert.equal(event.feature, "fired");
  assert.equal(event.eventId, "cloudflare:corr-1:start");
  assert.equal(event.url, `https://dash.cloudflare.com/${ACCOUNT}/notifications`);
  assert.match(event.body, /🔴 Fired/u);
  assert.match(event.body, /service: xmatrix-hub · count: 42/u);
  assert.doesNotMatch(event.body, /ignored/u, "nested data stays out of the message");
  assert.doesNotMatch(event.body, /@admin/u, "mentions in the payload never address anyone");

  const resolved = await receiveCloudflareDelivery(delivery({ ...alert, alert_event: "ALERT_STATE_EVENT_END" }));
  assert.equal(resolved.events[0].feature, "resolved");
  assert.equal(resolved.events[0].eventId, "cloudflare:corr-1:end", "the two edges of one alert are distinct events");

  const features = APP_CONNECTOR_PROVIDER_MANIFESTS.find((manifest) => manifest.id === "cloudflare").events.features.map((feature) => feature.id);
  assert.deepEqual(features, ["fired", "resolved"]);
});

test("the destination test message reaches only * and a wrong secret is refused", async () => {
  const test = await receiveCloudflareDelivery(delivery({ text: "Hello World! This is a test message" }));
  assert.equal(test.events[0].sourceRef, "cloudflare:test");
  assert.equal(test.events[0].url, undefined);
  assert.equal((await receiveCloudflareDelivery(delivery({ text: "x" }, "wrong"))).status, 401);
});

test("subscribing creates the account's xMatrix destination and alert policy once", async () => {
  const created = await withApi({
    ...oneAccount, ...alerts,
    [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [],
    [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [],
    [`POST accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: { id: "hook-1" },
    [`POST accounts/${ACCOUNT}/alerting/v3/policies`]: { id: "policy-1" },
  }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials,
    source: "workers_observability_real_time_issue", subscribed: true }));
  assert.equal(created.value, undefined);
  const hook = created.calls.find((call) => call.method === "POST" && call.path.endsWith("/webhooks"));
  assert.deepEqual(hook.body, { name: `xMatrix · ${SPACE}`, url: INGRESS, secret: "cf-secret" });
  const policy = created.calls.find((call) => call.method === "POST" && call.path.endsWith("/policies"));
  assert.equal(policy.body.name, `xMatrix · workers_observability_real_time_issue · ${SPACE}`);
  assert.equal(policy.body.alert_type, "workers_observability_real_time_issue");
  assert.deepEqual(policy.body.mechanisms, { webhooks: [{ id: "hook-1" }] });
  assert.ok(created.calls.every((call) => call.authorization === "Bearer cf-token"));

  const again = await withApi({
    ...oneAccount, ...alerts,
    [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [{ id: "policy-1", name: `xMatrix · workers_observability_real_time_issue · ${SPACE}`,
      alert_type: "workers_observability_real_time_issue", mechanisms: { webhooks: [{ id: "hook-1" }] } }],
    [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [{ id: "hook-1", url: INGRESS }],
    [`PUT accounts/${ACCOUNT}/alerting/v3/destinations/webhooks/hook-1`]: { id: "hook-1" },
  }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials: { ...credentials, webhookSecret: "rotated" },
    source: "workers_observability_real_time_issue", subscribed: true }));
  assert.equal(again.value, undefined);
  assert.deepEqual(again.calls.filter((call) => call.method !== "GET").map((call) => [call.method, call.body.secret]),
    [["PUT", "rotated"]], "the destination is reused with the current secret and the policy is kept");
});

test("a policy of ours that sends to a retired ingress URL is replaced, not duplicated", async () => {
  const { calls } = await withApi({
    ...oneAccount, ...alerts,
    [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [{ id: "stale", name: `xMatrix · incident_alert · ${SPACE}`,
      alert_type: "incident_alert", mechanisms: { webhooks: [{ id: "old-hook" }] } }],
    [`GET accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: [{ id: "old-hook", url: "https://hub.test/old" }],
    [`POST accounts/${ACCOUNT}/alerting/v3/destinations/webhooks`]: { id: "hook-2" },
    [`DELETE accounts/${ACCOUNT}/alerting/v3/policies/stale`]: {},
    [`POST accounts/${ACCOUNT}/alerting/v3/policies`]: { id: "fresh" },
  }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "incident_alert", subscribed: true }));
  assert.deepEqual(calls.filter((call) => call.method !== "GET").map((call) => `${call.method} ${call.path.split("/").at(-1)}`),
    ["POST webhooks", "DELETE stale", "POST policies"]);
  assert.deepEqual(calls.at(-1).body.mechanisms, { webhooks: [{ id: "hook-2" }] });
});

test("an unknown alert type is refused with examples, and * configures nothing", async () => {
  const refused = await withApi({ ...oneAccount, ...alerts, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [] },
    () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "notification", subscribed: true }));
  assert.match(refused.value, /notification is not a Cloudflare alert type/u);
  assert.match(refused.value, /workers_observability_real_time_issue/u);
  assert.ok(refused.calls.every((call) => call.method === "GET"));

  const wildcard = await withApi({}, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "*", subscribed: true }));
  assert.equal(wildcard.value, undefined);
  assert.equal(wildcard.calls.length, 0);
});

test("the last unsubscribe deletes only this Space's policy for that alert type", async () => {
  const removed = await withApi({
    ...oneAccount,
    [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [
      { id: "policy-1", name: `xMatrix · incident_alert · ${SPACE}`, alert_type: "incident_alert" },
      { id: "policy-2", name: "Team pager", alert_type: "incident_alert" },
      { id: "policy-3", name: "xMatrix · incident_alert · space-2", alert_type: "incident_alert",
        mechanisms: { webhooks: [{ id: "other-space-hook" }] } },
    ],
    [`DELETE accounts/${ACCOUNT}/alerting/v3/policies/policy-1`]: {},
  }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials, source: "incident_alert", subscribed: false }));
  assert.deepEqual(removed.calls.filter((call) => call.method === "DELETE").map((call) => call.path),
    [`accounts/${ACCOUNT}/alerting/v3/policies/policy-1`]);
});

test("a login with several accounts connects, and subscribing asks for its Account ID", async () => {
  const two = { "GET accounts": [{ id: ACCOUNT }, { id: "fedcba9876543210fedcba9876543210" }] };
  await withApi(two, () => connectorProvider("cloudflare").verify(credentials));
  await assert.rejects(withApi({ "GET accounts": [] }, () => connectorProvider("cloudflare").verify(credentials)), /reaches no account/u);
  await assert.rejects(withApi({ ...two, [`GET accounts/${ACCOUNT}/alerting/v3/policies`]: [] }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({
    env, spaceId: SPACE, credentials, source: "incident_alert", subscribed: true })), /reaches 2 accounts; set Account ID/u);
  await withApi(two, () => connectorProvider("cloudflare").verify({ ...credentials, accountId: ACCOUNT }));
  await assert.rejects(withApi(oneAccount, () => connectorProvider("cloudflare").verify({ ...credentials,
    accountId: "fedcba9876543210fedcba9876543210" })), /cannot reach the configured Account ID/u);
  assert.deepEqual((await withApi(oneAccount, () => cloudflareGrantContext("t"))).value, { accountId: ACCOUNT });
  assert.deepEqual((await withApi(two, () => cloudflareGrantContext("t"))).value, {});
});

async function actWith(credentialsValue, body, routes) {
  const { action, input } = parseCommand(body);
  assert.equal(typeof input, "object", String(input));
  return withApi(routes, () => action.execute({ credentials: credentialsValue }, input));
}

const act = (body, routes) => actWith(credentials, body, { ...oneAccount, ...routes });

/* An old grant answers Authentication error; the command names the reconnect that fixes it. */
function expectReconnect(action, pattern) {
  return withFetch(async (url) => new URL(String(url)).pathname.endsWith("/accounts")
    ? Response.json({ success: true, result: [{ id: ACCOUNT, name: "Acme" }] })
    : Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }),
  () => assert.rejects(action(), pattern));
}

test("query_logs counts a Worker's log messages over a bounded window", async () => {
  const { value, calls } = await act("@cloudflare:query_logs:xmatrix-hub 30", {
    [`POST accounts/${ACCOUNT}/workers/observability/telemetry/query`]: { calculations: [{ aggregates: [
      { count: 5, groups: [{ key: "$metadata.message", value: "runtime session failure" }] },
      { count: 900, groups: [{ key: "$metadata.message", value: "hibernation attachment" }] },
    ] }] },
  });
  const query = calls.find((call) => call.method === "POST").body;
  assert.equal(query.chartType, "aggregate");
  assert.equal(query.ignoreSeries, true);
  assert.equal(query.timeframe.to - query.timeframe.from, 30 * 60_000);
  assert.deepEqual(query.parameters.filters.map((filter) => filter.value), ["xmatrix-hub", "error"]);
  assert.match(value.summary, /xmatrix-hub: 905 error events in 30 min/u);
  assert.ok(value.summary.indexOf("900 ×") < value.summary.indexOf("5 ×"), "largest group first");
  assert.deepEqual(value.data, { counts: [
    { count: 900, message: "hibernation attachment" },
    { count: 5, message: "runtime session failure" },
  ] });
  assert.equal(typeof CLOUDFLARE_ACTIONS.query_logs.parse({ target: "x", text: "99999" }), "string", "window is bounded");
  assert.equal(typeof CLOUDFLARE_ACTIONS.query_logs.parse({ target: "../x", text: "" }), "string");
});

const history = { [`GET accounts/${ACCOUNT}/workers/scripts/xmatrix-web/deployments`]: { deployments: [
  { id: "d1", created_on: "2026-10-04T17:00:00Z", versions: [{ version_id: "11111111-1111-4111-8111-111111111111", percentage: 100 }] },
  { id: "d2", created_on: "2026-10-04T19:00:00Z", versions: [{ version_id: "22222222-2222-4222-8222-222222222222", percentage: 100 }],
    annotations: { "workers/message": "release v2" } },
] } };

test("list_deployments shows the newest deployments first", async () => {
  const { value } = await act("@cloudflare:list_deployments:xmatrix-web", history);
  assert.match(value.summary, /2 recent deployments/u);
  assert.ok(value.summary.indexOf("22222222") < value.summary.indexOf("11111111"));
  assert.match(value.summary, /release v2/u);
});

test("rollback deploys the previous deployment, or the named version, at 100%", async () => {
  const route = `POST accounts/${ACCOUNT}/workers/scripts/xmatrix-web/deployments`;
  const previous = await act("@cloudflare:rollback:xmatrix-web errors after v2", { ...history, [route]: { id: "d3" } });
  const posted = previous.calls.find((call) => call.method === "POST").body;
  assert.deepEqual(posted.versions, [{ version_id: "11111111-1111-4111-8111-111111111111", percentage: 100 }]);
  assert.equal(posted.annotations["workers/message"], "xMatrix rollback: errors after v2");

  const named = await act("@cloudflare:rollback:xmatrix-web 33333333-3333-4333-8333-333333333333", { ...history, [route]: { id: "d4" } });
  assert.deepEqual(named.calls.find((call) => call.method === "POST").body.versions,
    [{ version_id: "33333333-3333-4333-8333-333333333333", percentage: 100 }]);
  assert.equal(CLOUDFLARE_ACTIONS.rollback.effect, "write");
});

test("a Cloudflare refusal reaches the subscriber with its reason", async () => {
  await withFetch(
    async () => Response.json({ success: false, errors: [{ code: 17000, message: "filters are required for this alert type" }] }),
    () => assert.rejects(connectorProvider("cloudflare").verify(credentials), /Cloudflare refused the request: filters are required/u),
  );
});

/* Several logins: each reaches its own accounts, and commands name the account they act on. */
const OTHER = "fedcba9876543210fedcba9876543210";
const LOGIN_A = "11111111-1111-4111-8111-111111111111";
const LOGIN_B = "22222222-2222-4222-8222-222222222222";
function storedLogin(id, accessToken, accounts) {
  return { id, accessToken, refreshToken: `${accessToken}-refresh`, expiresAt: Date.now() + 3_600_000,
    accounts, connectedBy: "user-1", connectedAt: "2026-10-17T00:00:00.000Z" };
}
const twoLogins = { webhookSecret: "cf-secret", ingressKey: "ingress-key", accountId: ACCOUNT,
  logins: JSON.stringify([storedLogin(LOGIN_A, "token-a", [{ id: ACCOUNT, name: "Acme" }]),
    storedLogin(LOGIN_B, "token-b", [{ id: OTHER, name: "Side project" }])]) };
/* Each token sees only its own account, as two Cloudflare users would. */
const perToken = { "GET accounts": (call) => call.authorization === "Bearer token-a"
  ? [{ id: ACCOUNT, name: "Acme" }] : [{ id: OTHER, name: "Side project" }] };

test("a command naming another account runs with the login that reaches it", async () => {
  const route = `GET accounts/${OTHER}/workers/scripts/side-web/deployments`;
  const { value, calls } = await actWith(twoLogins, `@cloudflare:list_deployments:${OTHER}/side-web`,
    { ...perToken, [route]: { deployments: [] } });
  assert.match(value.summary, /side-web: 0 recent deployments/u);
  assert.equal(calls.find((call) => call.path.includes("/workers/scripts/")).authorization, "Bearer token-b");
  assert.match(value.url, new RegExp(`/${OTHER}/workers/`, "u"));

  const plain = await actWith(twoLogins, "@cloudflare:list_deployments:xmatrix-web", { ...perToken, ...history });
  assert.equal(plain.calls.find((call) => call.path.includes("/workers/scripts/")).authorization, "Bearer token-a",
    "without an account the default account and its login are used");

  await assert.rejects(actWith(twoLogins, "@cloudflare:list_deployments:0000000000000000000000000000000a/web", perToken),
    /No connected Cloudflare login reaches account 0000000000000000000000000000000a/u);
});

test("a refused login does not hide the accounts other logins reach, and list_accounts marks the default", async () => {
  const revoked = { "GET accounts": (call) => call.authorization === "Bearer token-a" ? [{ id: ACCOUNT, name: "Acme" }] : undefined };
  const { value } = await actWith(twoLogins, "@cloudflare:list_accounts:*", revoked);
  assert.match(value.summary, /1 Cloudflare accounts reachable; a connected login was refused/u);
  assert.match(value.summary, new RegExp(`${ACCOUNT}  Acme  \\(default\\)`, "u"));
  await assert.rejects(actWith(twoLogins, `@cloudflare:list_deployments:${OTHER}/side-web`, revoked),
    /No connected Cloudflare login reaches account .*a connected login was refused/u);
  await assert.rejects(withApi(revoked, () => connectorProvider("cloudflare").verify(twoLogins)), /404/u,
    "Check reports the refused login so an admin can reconnect it");
});

test("alerts from a non-default account route to that account's source, and subscriptions follow the same rule", async () => {
  const alert = { name: "issue", account_id: OTHER, alert_type: "incident_alert", alert_correlation_id: "c2",
    alert_event: "ALERT_STATE_EVENT_START" };
  const routed = await receiveCloudflareDelivery({ ...delivery(alert), credentials: twoLogins });
  assert.equal(routed.events[0].sourceRef, `cloudflare:${OTHER}/incident_alert`);
  const own = await receiveCloudflareDelivery({ ...delivery({ ...alert, account_id: ACCOUNT }), credentials: twoLogins });
  assert.equal(own.events[0].sourceRef, "cloudflare:incident_alert");
  const legacy = await receiveCloudflareDelivery(delivery({ ...alert, account_id: OTHER }));
  assert.equal(legacy.events[0].sourceRef, "cloudflare:incident_alert", "a single-account connection keeps bare alert types");

  const otherAlerts = { [`GET accounts/${OTHER}/alerting/v3/available_alerts`]: { Status: [{ type: "incident_alert" }] } };
  const created = await withApi({ ...perToken, ...otherAlerts,
    [`GET accounts/${OTHER}/alerting/v3/policies`]: [],
    [`GET accounts/${OTHER}/alerting/v3/destinations/webhooks`]: [],
    [`POST accounts/${OTHER}/alerting/v3/destinations/webhooks`]: { id: "hook-b" },
    [`POST accounts/${OTHER}/alerting/v3/policies`]: { id: "policy-b" },
  }, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials: twoLogins,
    source: `${OTHER}/incident_alert`, subscribed: true }));
  assert.equal(created.value, undefined);
  const policy = created.calls.find((call) => call.method === "POST" && call.path.endsWith("/policies"));
  assert.equal(policy.body.alert_type, "incident_alert");
  assert.equal(policy.authorization, "Bearer token-b");

  const refused = await withApi(perToken, () => CLOUDFLARE_SUBSCRIPTIONS.sync({ env, spaceId: SPACE, credentials: twoLogins,
    source: `${ACCOUNT}/incident_alert`, subscribed: true }));
  assert.match(refused.value, /is this connection's default account; subscribe to incident_alert/u,
    "a source no delivery would carry is refused instead of silently never firing");
});

test("each Connect adds a login; the same login connecting again replaces itself", () => {
  const acme = [{ id: ACCOUNT, name: "Acme" }];
  const first = addCloudflareLogin({}, { accessToken: "a1", refreshToken: "r1", expiresAt: 1, accounts: acme, actorUserId: "user-1" });
  assert.equal(first.accountId, ACCOUNT, "the first login's only account becomes the default");
  assert.deepEqual([first.oauthToken, first.oauthRefreshToken, first.oauthExpiresAt], [null, null, null]);
  const second = addCloudflareLogin({ ...first, accountId: ACCOUNT }, { accessToken: "b1", refreshToken: "r2", expiresAt: 1,
    accounts: [{ id: OTHER, name: "Side" }], actorUserId: "user-2" });
  assert.equal(second.accountId, undefined, "adding a login never moves the default account");
  assert.equal(parseCloudflareLogins(second.logins).length, 2);
  const again = addCloudflareLogin({ logins: second.logins, accountId: ACCOUNT }, { accessToken: "a2", refreshToken: "r3",
    expiresAt: 1, accounts: acme, actorUserId: "user-1" });
  assert.deepEqual(parseCloudflareLogins(again.logins).map((login) => login.accessToken).sort(), ["a2", "b1"]);

  const folded = addCloudflareLogin({ oauthToken: "old", oauthRefreshToken: "old-r", oauthExpiresAt: "5", accountId: ACCOUNT },
    { accessToken: "b1", refreshToken: "r2", expiresAt: 1, accounts: [{ id: OTHER, name: "Side" }], legacyAccounts: acme, actorUserId: "user-2" });
  assert.deepEqual(parseCloudflareLogins(folded.logins).map((login) => [login.accessToken, login.refreshToken]),
    [["old", "old-r"], ["b1", "r2"]], "the single grant from before logins keeps working as a login");
  assert.throws(() => addCloudflareLogin({}, { accessToken: "a", refreshToken: "", expiresAt: 1, accounts: acme, actorUserId: "u" }),
    /refresh token/u);
  assert.throws(() => parseCloudflareLogins("[{\"id\":\"x\"}]"), /unreadable/u, "a malformed list fails closed");
});

test("only a list that exceeds the stored bound is refused", () => {
  const bulky = { accessToken: "a".repeat(2048), refreshToken: "r".repeat(2048), expiresAt: 1, actorUserId: "user-1" };
  assert.throws(() => {
    let next = {};
    for (let n = 0; n < 80; n += 1) {
      next = addCloudflareLogin(next, { ...bulky, accounts: [{ id: n.toString(16).padStart(32, "a"), name: "B" }] });
    }
  }, /exceed the 256 KiB this connection stores; remove one first/u);
});

test("only expiring login grants are renewed, and a refused renewal keeps that login's grant", async () => {
  const stale = { ...storedLogin(LOGIN_A, "token-a", [{ id: ACCOUNT, name: "Acme" }]), expiresAt: Date.now() - 1 };
  const fresh = storedLogin(LOGIN_B, "token-b", [{ id: OTHER, name: "Side" }]);
  const revoked = { ...stale, id: "33333333-3333-4333-8333-333333333333", refreshToken: "revoked", accounts: [] };
  const used = [];
  await withFetch(async (_url, init) => {
    const refresh = new URLSearchParams(String(init.body)).get("refresh_token");
    used.push(refresh);
    return refresh === "revoked" ? Response.json({ error: "invalid_grant" }, { status: 400 })
      : Response.json({ access_token: "token-a2", refresh_token: "token-a-refresh2", expires_in: 3600 });
  }, async () => {
    const fields = await refreshOAuthFields({ CONNECTOR_CLOUDFLARE_CLIENT_ID: "id", CONNECTOR_CLOUDFLARE_CLIENT_SECRET: "secret" },
      "cloudflare", { logins: JSON.stringify([stale, fresh, revoked]) });
    const next = parseCloudflareLogins(fields.logins);
    assert.deepEqual(used.sort(), ["revoked", "token-a-refresh"], "the unexpired login is not renewed");
    assert.deepEqual(next.map((login) => login.accessToken), ["token-a2", "token-b", "token-a"]);
    assert.equal(next[0].refreshToken, "token-a-refresh2");
  });
});

test("D1 queries run one read-only statement and show bounded rows", async () => {
  for (const sql of [
    "WITH /* ' */ c AS (SELECT 1) DELETE FROM victims RETURNING * -- '",
    'WITH /* " */ c AS (SELECT 1) DELETE FROM victims RETURNING * -- "',
    "WITH -- ' \n c AS (SELECT 1) DELETE FROM victims RETURNING * -- '",
    "SELECT 1 /* ' */; DELETE FROM victims; -- '",
  ]) {
    const database = new DatabaseSync(":memory:");
    try {
      database.exec("CREATE TABLE victims(id INTEGER); INSERT INTO victims VALUES (1)");
      database.exec(sql);
      assert.equal(database.prepare("SELECT count(*) AS n FROM victims").get().n, 0,
        "the rejected input really is a valid SQLite mutation");
    } finally { database.close(); }
    assert.equal(typeof CLOUDFLARE_ACTIONS.query_database.parse({ target: "fixture", text: sql }), "string",
      `a quote inside a comment cannot conceal a mutation: ${sql}`);
  }
  for (const sql of [
    "SELECT '/* not a comment */', '-- still a string', 'it''s DELETE'",
    'SELECT "a""--b", `a``/*b`, [a--b] FROM victims',
    "/* leading ' quote */ WITH c AS (SELECT 1) SELECT * FROM c; -- trailing ' quote",
  ]) assert.equal(readOnlySql(sql), undefined, sql);
  for (const sql of ["DELETE FROM users", "SELECT 1; DROP TABLE users", "WITH x AS (SELECT 1) DELETE FROM users",
    "PRAGMA table_info(users)", "SELECT 1 /* ; */; UPDATE users SET a=1", "SELECT 'unterminated", "SELECT 1 /* unterminated"]) {
    assert.equal(typeof readOnlySql(sql), "string", sql);
  }
  assert.equal(readOnlySql("SELECT 'DELETE; DROP' AS note, deleted_at FROM \"update\" -- ; DROP\n;"), undefined,
    "keywords and semicolons inside literals, identifiers or comments are not statements");
  assert.equal(readOnlySql("WITH recent AS (SELECT * FROM PageViews) SELECT COUNT(*) FROM recent"), undefined);

  const db = "ec3c5545-4bb5-42e3-b86a-4935cdf85dba";
  const rows = Array.from({ length: 60 }, (_, index) => ({ source: index ? "direct" : "pod\tcast", views: index }));
  const { value, calls } = await actWith(twoLogins, `@cloudflare:query_database:${OTHER}/stockpulse-db SELECT source, views FROM PageViews`, {
    ...perToken,
    [`GET accounts/${OTHER}/d1/database`]: [{ name: "stockpulse-db", uuid: db }],
    [`POST accounts/${OTHER}/d1/database/${db}/query`]: [{ results: rows, success: true, meta: { rows_read: 60 } }],
  });
  const query = calls.find((call) => call.method === "POST");
  assert.deepEqual(query.body, { sql: "SELECT source, views FROM PageViews" });
  assert.equal(query.authorization, "Bearer token-b");
  assert.match(value.summary, /stockpulse-db: 60 rows, first 50 shown \(60 rows read\)/u);
  assert.match(value.summary, /source    views\npod cast  0\ndirect    1\n/u, "columns line up and tabs in values cannot shift them");
  assert.doesNotMatch(value.summary, / 50\n| 59/u);
  assert.equal(value.data.rows.length, 50);
  assert.deepEqual(value.data.rows.slice(0, 2), [
    { source: "pod\tcast", views: 0 },
    { source: "direct", views: 1 },
  ]);

  const listed = await actWith(twoLogins, `@cloudflare:list_databases:${OTHER}`, { ...perToken,
    [`GET accounts/${OTHER}/d1/database`]: [{ name: "stockpulse-db", uuid: db, num_tables: 0, file_size: 3 * 1_048_576 }] });
  assert.match(listed.value.summary, new RegExp(`stockpulse-db  ${db}  3\\.0 MiB`, "u"));
  assert.doesNotMatch(listed.value.summary, /tables/u, "Cloudflare's list reports 0 tables for every database");

  await expectReconnect(() => CLOUDFLARE_ACTIONS.list_databases.execute({ credentials: { oauthToken: "old-grant" } }, {}),
    /Reconnect Cloudflare in Apps to grant D1 read access/u);
  assert.equal(CLOUDFLARE_ACTIONS.query_database.effect, "read");
});

test("logins are not counted, and every page of accounts is read", async () => {
  let stored = {};
  for (let index = 0; index < 12; index++) {
    const id = index.toString(16).padStart(32, "0");
    stored = { ...stored, ...addCloudflareLogin(stored, { accessToken: `t${index}`, refreshToken: `r${index}`, expiresAt: 1,
      accounts: [{ id, name: `Account ${index}` }], actorUserId: "user-1" }) };
  }
  assert.equal(parseCloudflareLogins(stored.logins).length, 12, "a Space adds as many logins as it has Cloudflare users");

  const page = (from, count) => Array.from({ length: count }, (_, index) =>
    ({ id: (from + index).toString(16).padStart(32, "a"), name: `A${from + index}` }));
  await withFetch(async (url) => {
    const number = Number(new URL(String(url)).searchParams.get("page"));
    return Response.json({ success: true, result: number === 1 ? page(0, 50) : page(50, 3),
      result_info: { page: number, total_pages: 2 } });
  }, async () => {
    const value = await CLOUDFLARE_ACTIONS.list_accounts.execute({ credentials: { oauthToken: "t" } }, {});
    assert.match(value.summary, /^53 Cloudflare accounts reachable/u, "accounts past the first page are reachable");
  });
});

const ZONE = "abcdefabcdefabcdefabcdefabcdefab";
const zone = { [`GET zones`]: [{ id: ZONE, name: "xmatrix.page", status: "active" }] };
const standard = { name: "xmatrix.page", registrable: true, tier: "standard",
  pricing: { currency: "USD", registration_cost: "10.20", renewal_cost: "10.20" } };

test("zones, DNS, registrar and Worker hostnames are named reads and writes", async () => {
  const listed = await act("@cloudflare:list_zones:*", zone);
  assert.match(listed.value.summary, new RegExp(`Acme: 1 zones\\n\`\`\`\\nxmatrix\\.page  ${ZONE}  active\\n\`\`\``, "u"));
  assert.equal(CLOUDFLARE_ACTIONS.list_zones.effect, "read");

  const records = await act("@cloudflare:list_dns:xmatrix.page", { ...zone,
    [`GET zones/${ZONE}/dns_records`]: [{ type: "A", name: "xmatrix.page", content: "192.0.2.1" }] });
  assert.match(records.value.summary, /xmatrix\.page: 1 DNS records/u);
  assert.match(records.value.summary, /A  xmatrix\.page  192\.0\.2\.1/u);

  const kept = await act("@cloudflare:put_dns:xmatrix.page A @ 192.0.2.1", { ...zone,
    [`GET zones/${ZONE}/dns_records`]: [{ type: "A", name: "xmatrix.page", content: "192.0.2.1" }] });
  assert.match(kept.value.summary, /A xmatrix\.page already has that content/u);
  assert.equal(kept.calls.some((call) => call.method === "POST"), false, "an identical record is not replaced");

  const added = await act("@cloudflare:put_dns:xmatrix.page TXT www v=spf1 -all", { ...zone,
    [`GET zones/${ZONE}/dns_records`]: [{ type: "TXT", name: "www.xmatrix.page", content: "v=spf1 ~all" }],
    [`POST zones/${ZONE}/dns_records`]: { id: "rec" } });
  assert.deepEqual(added.calls.find((call) => call.method === "POST").body,
    { type: "TXT", name: "www.xmatrix.page", content: "v=spf1 -all", ttl: 1 });
  const mail = await act("@cloudflare:put_dns:xmatrix.page MX @ 10 mail.xmatrix.page", { ...zone,
    [`GET zones/${ZONE}/dns_records`]: [],
    [`POST zones/${ZONE}/dns_records`]: { id: "mx" } });
  assert.deepEqual(mail.calls.find((call) => call.method === "POST").body,
    { type: "MX", name: "xmatrix.page", content: "mail.xmatrix.page", ttl: 1, priority: 10 });

  const present = await act("@cloudflare:create_zone:xmatrix.page", zone);
  assert.match(present.value.summary, new RegExp(`already has zone ${ZONE}`, "u"));
  assert.equal(present.calls.some((call) => call.method === "POST"), false);
  const created = await act("@cloudflare:create_zone:example.dev", { "GET zones": [],
    "POST zones": { id: ZONE, name: "example.dev" } });
  assert.deepEqual(created.calls.find((call) => call.method === "POST").body,
    { name: "example.dev", account: { id: ACCOUNT }, type: "full" });

  const workers = await act("@cloudflare:list_workers:*", { [`GET accounts/${ACCOUNT}/workers/scripts`]: [{ id: "xmatrix-web" }] });
  assert.match(workers.value.summary, /1 Workers/u);
  assert.match(workers.value.summary, /xmatrix-web/u);
  const attached = await act("@cloudflare:attach_domain:www.xmatrix.page xmatrix-web", { ...zone,
    [`PUT accounts/${ACCOUNT}/workers/domains`]: { hostname: "www.xmatrix.page", service: "xmatrix-web" } });
  assert.deepEqual(attached.calls.find((call) => call.method === "PUT").body, {
    hostname: "www.xmatrix.page", service: "xmatrix-web", environment: "production", enabled: true,
    zone_id: ZONE, zone_name: "xmatrix.page" });
  assert.match(attached.value.summary, /Attached www\.xmatrix\.page to xmatrix-web/u);

  const owned = await act(`@cloudflare:list_domains:${ACCOUNT}`, {
    [`GET accounts/${ACCOUNT}/registrar/registrations`]: [{ domain_name: "searchwire.dev", status: "active",
      expires_at: "2027-10-09T00:00:00Z", auto_renew: true }] });
  assert.match(owned.value.summary, /1 registered domains/u);
  assert.match(owned.value.summary, /searchwire\.dev  active  expires 2027-10-09T00:00:00Z  auto-renew/u);

  const price = await act("@cloudflare:check_domain:xmatrix.page", {
    [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [standard] } });
  assert.match(price.value.summary, /xmatrix\.page: registrable standard, USD 10\.20 to register, USD 10\.20 to renew/u);

  const bought = await act("@cloudflare:register_domain:xmatrix.page", {
    [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [standard] },
    [`POST accounts/${ACCOUNT}/registrar/registrations`]: { state: "in_progress", context: { domain_name: "xmatrix.page" } } });
  assert.deepEqual(bought.calls.find((call) => call.path.endsWith("/registrations")).body,
    { domain_name: "xmatrix.page", auto_renew: true });
  assert.equal(bought.calls.filter((call) => call.path.endsWith("/registrations")).length, 1);
  assert.match(bought.value.summary, /registration in_progress, USD 10\.20 now, renews at USD 10\.20, auto-renew on/u);

  await assert.rejects(act("@cloudflare:register_domain:premium.page", {
    [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [{ ...standard, name: "premium.page", tier: "premium" }] } }),
    /premium/u);
  await assert.rejects(act("@cloudflare:register_domain:missing.page", {
    [`POST accounts/${ACCOUNT}/registrar/domain-check`]: { domains: [{ name: "missing.page", registrable: false,
      reason: "extension_not_supported_via_api" }] } }), /extension_not_supported_via_api/u);

  for (const command of ["@cloudflare:register_domain:xmatrix.page extra", "@cloudflare:put_dns:xmatrix.page SRV www host",
    "@cloudflare:attach_domain:xmatrix.page Not A Worker", "@cloudflare:list_zones:not-an-account"]) {
    const parsed = parseActionCommand("cloudflare", command);
    assert.ok(parsed, command);
    assert.equal(typeof CLOUDFLARE_ACTIONS[parsed.actionId].parse(parsed.statement), "string", command);
  }
  assert.equal(CLOUDFLARE_ACTIONS.register_domain.effect, "write");
  assert.equal(CLOUDFLARE_ACTIONS.check_domain.effect, "read");

  await expectReconnect(() => CLOUDFLARE_ACTIONS.list_zones.execute({ credentials: { oauthToken: "old-grant" } }, {}),
    /Reconnect Cloudflare in Apps to grant zone, DNS and registrar access/u);
});

test("a login without DNS access does not hide another login that reaches the same account", async () => {
  /* token-a was granted before DNS scopes existed; token-b, connected later, holds them. */
  const sameAccount = { webhookSecret: "cf-secret", ingressKey: "ingress-key", accountId: ACCOUNT,
    logins: JSON.stringify([storedLogin(LOGIN_A, "token-a", [{ id: ACCOUNT, name: "Acme" }]),
      storedLogin(LOGIN_B, "token-b", [{ id: ACCOUNT, name: "Acme" }])]) };
  const authDenied = () => Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }, { status: 403 });
  const routesFor = (allowed) => {
    const guard = (value) => (call) => (allowed && call.authorization !== `Bearer ${allowed}` ? authDenied() : value);
    return {
      ...oneAccount,
      "GET zones": guard([{ id: ZONE, name: "xmatrix.page", status: "active" }]),
      [`GET zones/${ZONE}/dns_records`]: guard([{ type: "A", name: "xmatrix.page", content: "192.0.2.1" }]),
      [`POST zones/${ZONE}/dns_records`]: guard({ id: "rec" }),
    };
  };

  const listed = await actWith(sameAccount, "@cloudflare:list_dns:xmatrix.page", routesFor("token-b"));
  assert.match(listed.value.summary, /xmatrix\.page: 1 DNS records/u);
  const added = await actWith(sameAccount, "@cloudflare:put_dns:xmatrix.page CNAME beta beta.example.pages.dev proxied", routesFor("token-b"));
  assert.match(added.value.summary, /Added CNAME beta\.xmatrix\.page \(proxied\)/u);
  const posts = added.calls.filter((call) => call.method === "POST");
  assert.deepEqual(posts.map((call) => call.authorization), ["Bearer token-a", "Bearer token-b"],
    "the refused write changed nothing, so it is retried with the login that holds DNS access");
  assert.deepEqual(posts.at(-1).body, { type: "CNAME", name: "beta.xmatrix.page", content: "beta.example.pages.dev", ttl: 1, proxied: true });

  await assert.rejects(actWith(sameAccount, "@cloudflare:list_dns:xmatrix.page", routesFor("token-c")),
    /Reconnect Cloudflare in Apps to grant zone, DNS and registrar access on Acme \(none of the 2 connected logins that reach it \(connected 2026-10-17; connected 2026-10-17\) holds it\): sign in as a Cloudflare user of that account/u);
});

test("put_dns proxies only A, AAAA and CNAME records, and only when asked", () => {
  const parse = (body) => parseCommand(body).input;
  assert.equal(parse("@cloudflare:put_dns:xmatrix.page CNAME beta beta.example.pages.dev proxied").proxied, "1");
  assert.equal(parse("@cloudflare:put_dns:xmatrix.page CNAME beta beta.example.pages.dev").proxied, undefined);
  assert.equal(parse("@cloudflare:put_dns:xmatrix.page TXT www says proxied").content, "says proxied",
    "a TXT record keeps the word as content");
  assert.equal(typeof parse("@cloudflare:put_dns:xmatrix.page CNAME beta two words"), "string");
});

test("list_worker_secrets and put_worker_secret manage Worker secrets without echoing values", async () => {
  const parse = (body) => parseCommand(body).input;
  assert.deepEqual(parse("@cloudflare:list_worker_secrets:billing-api"), { script: "billing-api" });
  assert.deepEqual(parse("@cloudflare:put_worker_secret:billing-api SENTRY_DSN https://pub@o1.ingest.sentry.io/42"), {
    script: "billing-api", name: "SENTRY_DSN", value: "https://pub@o1.ingest.sentry.io/42",
  });
  for (const bad of ["@cloudflare:put_worker_secret:billing-api 1BAD val", "@cloudflare:put_worker_secret:billing-api SENTRY_DSN",
    "@cloudflare:put_worker_secret:billing-api SENTRY_DSN line1\nline2"]) {
    assert.equal(typeof parse(bad), "string", bad);
  }

  const secretValue = "https://0123456789abcdef0123456789abcdef@o12345.ingest.us.sentry.io/999";
  const secretRoute = `accounts/${ACCOUNT}/workers/scripts/billing-api/secrets`;
  const creds = { apiToken: "cf-token", accountId: ACCOUNT };
  const secretRoutes = { ...oneAccount, [`GET ${secretRoute}`]: [{ name: "SENTRY_DSN", type: "secret_text" }],
    [`PUT ${secretRoute}`]: { name: "SENTRY_DSN", type: "secret_text" } };
  const { value: listed } = await withApi(secretRoutes, () => CLOUDFLARE_ACTIONS.list_worker_secrets.execute({ credentials: creds }, { script: "billing-api" }));
  assert.match(listed.summary, /billing-api: 1 secret/u);
  assert.match(listed.summary, /SENTRY_DSN\s+secret_text/u);

  const { value: put, calls } = await withApi(secretRoutes, () => CLOUDFLARE_ACTIONS.put_worker_secret.execute({ credentials: creds }, {
    script: "billing-api", name: "SENTRY_DSN", value: secretValue,
  }));
  assert.equal(put.summary, `Set secret SENTRY_DSN on Worker billing-api (${secretValue.length} chars).`);
  assert.ok(!put.summary.includes(secretValue), "receipt never echoes the secret value");
  assert.deepEqual(calls.find((c) => c.method === "PUT")?.body, { name: "SENTRY_DSN", text: secretValue, type: "secret_text" });
});

test("send_email validates addresses, freezes account in prepare, sends via Email Sending, and retries missing scope", async () => {
  const parse = (body) => parseCommand(body).input;
  assert.deepEqual(parse(`@cloudflare:send_email:${OTHER}/alice@example.com from:hello@madebyrobot.net reply_to:support@madebyrobot.net Quarterly update\nHello Alice,\nLine 2.`), {
    account: OTHER,
    to: "alice@example.com",
    from: "hello@madebyrobot.net",
    replyTo: "support@madebyrobot.net",
    subject: "Quarterly update",
    body: "Hello Alice,\nLine 2.",
  });
  assert.deepEqual(parse("@cloudflare:send_email:alice@example.com reply_to:reply@madebyrobot.net from:hello@madebyrobot.net Hi\nBody"), {
    to: "alice@example.com",
    from: "hello@madebyrobot.net",
    replyTo: "reply@madebyrobot.net",
    subject: "Hi",
    body: "Body",
  });
  for (const invalid of [
    "@cloudflare:send_email:not-an-email from:hello@madebyrobot.net Hi\nBody",
    "@cloudflare:send_email:alice@example.com Missing sender\nBody",
    "@cloudflare:send_email:alice@example.com from:bad-sender Hi\nBody",
    "@cloudflare:send_email:alice@example.com from:hello@madebyrobot.net reply_to:bad Hi\nBody",
    "@cloudflare:send_email:alice@example.com from:a@b.co from:c@d.co Hi\nBody",
    "@cloudflare:send_email:alice@example.com from:hello@madebyrobot.net Subject only",
  ]) {
    assert.equal(typeof parse(invalid), "string", invalid);
  }
  assert.equal(CLOUDFLARE_ACTIONS.send_email.effect, "write");

  const prepared = await withApi(perToken, () =>
    CLOUDFLARE_ACTIONS.send_email.prepare({ credentials: twoLogins }, {
      account: OTHER, to: "alice@example.com", from: "hello@madebyrobot.net", subject: "Hi", body: "Body",
    }));
  assert.deepEqual(prepared.value, {
    account: OTHER, accountName: "Side project", to: "alice@example.com", from: "hello@madebyrobot.net", subject: "Hi", body: "Body",
  });

  let authorized = 0;
  const sent = await withApi({
    ...perToken,
    [`POST accounts/${OTHER}/email/sending/send`]: { delivered: ["alice@example.com"], queued: [], permanent_bounces: [], message_id: "msg-123" },
  }, () => CLOUDFLARE_ACTIONS.send_email.execute({
    credentials: twoLogins,
    authorizeWrite: async () => { authorized += 1; },
  }, {
    account: OTHER, to: "alice@example.com", from: "hello@madebyrobot.net", replyTo: "reply@madebyrobot.net", subject: "Hi", body: "Body",
  }));
  assert.equal(authorized, 1);
  assert.match(sent.value.summary, /Sent email via Cloudflare \(delivered, message msg-123\) from hello@madebyrobot\.net to alice@example\.com\./u);
  assert.equal(sent.value.url, `https://dash.cloudflare.com/${OTHER}/email/sending`);
  const post = sent.calls.find((call) => call.method === "POST");
  assert.equal(post.authorization, "Bearer token-b");
  assert.deepEqual(post.body, {
    from: "hello@madebyrobot.net", to: "alice@example.com", reply_to: "reply@madebyrobot.net", subject: "Hi", text: "Body",
  });

  await assert.rejects(act("@cloudflare:send_email:alice@example.com from:hello@madebyrobot.net Hi\nBody", {
    [`POST accounts/${ACCOUNT}/email/sending/send`]: { delivered: [], queued: [], permanent_bounces: ["alice@example.com"] },
  }), /Cloudflare did not accept email to alice@example\.com: permanently bounced/u);

  await expectReconnect(() => CLOUDFLARE_ACTIONS.send_email.execute({ credentials: { oauthToken: "old-grant" } }, {
    to: "alice@example.com", from: "hello@madebyrobot.net", subject: "Hi", body: "Body",
  }), /Reconnect Cloudflare in Apps to grant Email Sending write access/u);
});



const dnsId = "99999999999999999999999999999999";
const dnsRoute = `zones/${ZONE}/dns_records`;
const alias = { id: dnsId, type: "CNAME", name: "beta.xmatrix.page", content: "before.example.org", ttl: 60, proxied: false };
const dnsRoutes = (...records) => ({ ...zone, [`GET ${dnsRoute}`]: records });
const settingRoute = `zones/${ZONE}/settings/http3`;
const h3 = { id: "http3", value: "on", editable: true };

test("Cloudflare can select a DNS record from the listing and only patch requested fields", async () => {
  const listed = await act("@cloudflare:list_dns:xmatrix.page CNAME beta", dnsRoutes(alias));
  for (const part of [dnsId, "ttl=60", "proxied=false"]) assert.ok(listed.value.summary.includes(part));
  const change = { content: "edge.example.org", ttl: 3600, proxied: false };
  const edit = await act(`@cloudflare:update_dns:${ACCOUNT}/xmatrix.page CNAME beta ${dnsId} ${JSON.stringify(change)}`,
    { ...dnsRoutes(alias), [`PATCH ${dnsRoute}/${dnsId}`]: { ...alias, ...change } });
  assert.deepEqual(edit.calls.at(-1).body, change);
  assert.ok(edit.value.summary.includes(dnsId));
  const ttl = await act(`@cloudflare:update_dns:xmatrix.page CNAME beta ${dnsId} {"ttl":300}`,
    { ...dnsRoutes(alias), [`PATCH ${dnsRoute}/${dnsId}`]: { ...alias, ttl: 300 } });
  assert.deepEqual(ttl.calls.at(-1).body, { ttl: 300 });
  const kept = await act(`@cloudflare:update_dns:xmatrix.page CNAME beta ${dnsId} {"ttl":60}`, dnsRoutes(alias));
  assert.ok(kept.calls.every(call => call.method === "GET"));
});

test("DNS upsert distinguishes empty, unique and ambiguous sets and fails closed on malformed lists", async () => {
  const cmd = '@cloudflare:upsert_dns:xmatrix.page CNAME beta {"content":"new.example.org","proxied":true}';
  const created = await act(cmd, { ...dnsRoutes(), [`POST ${dnsRoute}`]: { ...alias, content: "new.example.org", ttl: 1, proxied: true } });
  assert.deepEqual(created.calls.at(-1).body, { type: "CNAME", name: alias.name, content: "new.example.org", ttl: 1, proxied: true });
  const patched = await act(cmd, { ...dnsRoutes(alias), [`PATCH ${dnsRoute}/${dnsId}`]: { ...alias, content: "new.example.org", ttl: 1, proxied: true } });
  assert.deepEqual(patched.calls.at(-1).body, { content: "new.example.org", proxied: true, ttl: 1 });
  await assert.rejects(act(cmd, dnsRoutes(alias, { ...alias, id: ACCOUNT })), /multiple|ambiguous/iu);
  await assert.rejects(act(cmd, { ...zone, [`GET ${dnsRoute}`]: {} }), /list/iu);
  await assert.rejects(act(cmd, dnsRoutes({ ...alias, name: "other.xmatrix.page" })), /record/iu);
  await assert.rejects(act(cmd, dnsRoutes({ ...alias, id: "../untrusted" })), /record/iu);
  await assert.rejects(act(cmd, { "GET zones": [{ name: "page", id: ZONE }] }), /zone/iu);
  await assert.rejects(act('@cloudflare:upsert_dns:sub.xmatrix.page CNAME beta {"content":"a.example.org"}',
    dnsRoutes()), /zone/iu);
});

test("Cloudflare deletes only the bound record and checks current authority immediately before writing", async () => {
  const first = { ...alias, type: "A", content: "192.0.2.1" };
  const other = { ...first, id: ACCOUNT, content: "192.0.2.2" };
  const cmd = `@cloudflare:delete_dns:xmatrix.page A beta ${dnsId}`;
  const routes = { ...oneAccount, ...dnsRoutes(other, first), [`DELETE ${dnsRoute}/${dnsId}`]: { id: dnsId } };
  const { action, input } = parseCommand(cmd);
  const { value: frozen } = await withApi(routes, () => action.prepare({ credentials }, input));
  assert.ok(frozen.preview.includes(dnsId));
  const { calls } = await withApi(routes, () => action.execute({ credentials }, frozen));
  assert.deepEqual(calls.filter(call => call.method === "DELETE").map(call => call.path), [`${dnsRoute}/${dnsId}`]);
  const blocked = await withApi(routes, () => assert.rejects(action.execute({ credentials,
    authorizeWrite: async () => { throw new Error("access changed"); } }, frozen), /access changed/u));
  assert.ok(blocked.calls.every(call => call.method === "GET"));
  const changed = { ...routes, ...dnsRoutes({ ...first, content: "192.0.2.3" }) };
  await assert.rejects(withApi(changed, () => action.execute({ credentials }, frozen)), /changed/iu);
  const retry = await act(cmd, dnsRoutes(other));
  assert.ok(retry.calls.every(call => call.method === "GET"));
});

test("approval to create a DNS record cannot replace a record added while waiting", async () => {
  const { action, input } = parseCommand('@cloudflare:upsert_dns:xmatrix.page CNAME beta {"content":"new.example.org"}');
  const { value: frozen } = await withApi({ ...oneAccount, ...dnsRoutes() }, () => action.prepare({ credentials }, input));
  await assert.rejects(withApi({ ...oneAccount, ...dnsRoutes(alias) }, () => action.execute({ credentials }, frozen)), /changed/iu);
});

test("zone settings are exact-zone reads and guarded writes and preserve the selected account", async () => {
  const routes = { ...zone, [`GET ${settingRoute}`]: h3, [`PATCH ${settingRoute}`]: { ...h3, value: "off" } };
  const read = await act(`@cloudflare:read_zone_setting:${ACCOUNT}/xmatrix.page http3`, routes);
  assert.match(read.value.summary, /http3.*on.*editable/iu);
  assert.ok(read.calls.every(call => call.method === "GET"));
  const cmd = "@cloudflare:update_zone_setting:xmatrix.page http3 off";
  const edited = await act(cmd, routes);
  assert.deepEqual(edited.calls.at(-1).body, { value: "off" });
  const kept = await act(cmd, { ...routes, [`GET ${settingRoute}`]: { ...h3, value: "off" } });
  assert.ok(kept.calls.every(call => call.method === "GET"));
  const { action, input } = parseCommand(cmd);
  const { value: frozen } = await withApi({ ...oneAccount, ...routes }, () => action.prepare({ credentials }, input));
  assert.ok(frozen.preview.includes(ACCOUNT));
  await assert.rejects(act(cmd, { ...routes, [`GET ${settingRoute}`]: { ...h3, editable: false } }), /editable/iu);
  await assert.rejects(act(cmd, { ...routes, [`PATCH ${settingRoute}`]: h3 }), /confirm/iu);
  await assert.rejects(act("@cloudflare:update_zone_setting:sub.xmatrix.page http3 off", routes), /zone/iu);
});

test("Cloudflare change commands reject non-DNS paths, invalid TTLs, unsupported fields and unbound deletes", () => {
  for (const bad of [
    'upsert_dns:xmatrix.page A beta {"content":"192.0.2.1","ttl":59}',
    'upsert_dns:xmatrix.page CNAME beta {"content":"one two"}',
    'upsert_dns:xmatrix.page CNAME beta {"content":"x","proxied":true,"ttl":120}',
    'upsert_dns:xmatrix.page TXT beta {"content":"x","proxied":false}',
    'upsert_dns:xmatrix.page MX @ {"content":"mx.example.org","priority":65536}',
    'upsert_dns:xmatrix.page NS x {"content":"a","name":"other"}',
    'upsert_dns:xmatrix.page A ../x {"content":"192.0.2.1"}',
    'update_dns:xmatrix.page A beta {"ttl":60}',
    `update_dns:xmatrix.page A beta ${dnsId} {}`,
    'delete_dns:xmatrix.page CNAME beta', 'delete_dns:xmatrix.page CNAME beta ../id',
    'read_zone_setting:xmatrix.page ../settings', 'update_zone_setting:xmatrix.page http3 yes',
    'update_zone_setting:xmatrix.page ssl off', 'update_zone_setting:xmatrix.page http3 on extra',
  ]) assert.equal(typeof parseCommand(`@cloudflare:${bad}`).input, "string", bad);
});

test("a DNS upsert checks later pages even when the first page is short", async () => {
  let page = 0;
  await assert.rejects(act('@cloudflare:upsert_dns:xmatrix.page CNAME beta {"content":"new.example.org"}',
    { ...zone, [`GET ${dnsRoute}`]: () => Response.json({ success: true, result_info: { total_pages: 2 },
      result: [{ ...alias, id: ++page === 1 ? dnsId : ACCOUNT }] }) }), /multiple/iu);
  assert.equal(page, 2);
});

test("a Cloudflare write retries a refused grant but does not replay an uncertain write", async () => {
  const logins = [storedLogin(LOGIN_A, "first", oneAccount["GET accounts"]), storedLogin(LOGIN_B, "second", oneAccount["GET accounts"])];
  const creds = { accountId: ACCOUNT, logins: JSON.stringify(logins) };
  const cmd = "@cloudflare:update_zone_setting:xmatrix.page http3 off";
  for (const status of [403, 502]) {
    let attempts = 0;
    const run = () => actWith(creds, cmd, { ...oneAccount, ...zone, [`GET ${settingRoute}`]: h3,
      [`PATCH ${settingRoute}`]: () => ++attempts === 1
        ? Response.json({ message: "Authorization error" }, { status }) : { ...h3, value: "off" } });
    if (status === 403) await run();
    else await assert.rejects(run(), /502/u);
    assert.equal(attempts, status === 403 ? 2 : 1);
  }
});
