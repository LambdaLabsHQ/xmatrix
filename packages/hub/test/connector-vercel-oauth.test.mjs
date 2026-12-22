import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { HUB_ROUTES, appViewAddress } from "@xmatrix/protocol";
import { gmailPollCallback } from "../src/connectors/gmail-poll-oauth.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, refreshOAuthFields, verifyOAuthState } from "../src/connectors/oauth.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { sentryInstallationClient } from "../src/connectors/sentry-installation.ts";
import * as stripeOAuth from "../src/connectors/stripe-oauth.ts";
import { vercelApiUrl, vercelCompletionUrl, verifyVercel } from "../src/connectors/vercel-api.ts";
import { handleVercelAppDelivery } from "../src/connectors/vercel-app-ingress.ts";
import * as githubAuthorization from "../src/github-connect-authorization.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { hmacHex } from "./support/connector-contract.mjs";
import { stubFetchResponses as stubFetch } from "./support/fetch-responses.mjs";

const env = { CONNECTOR_VERCEL_CLIENT_ID: "oac_fixture", CONNECTOR_VERCEL_CLIENT_SECRET: "fixture-secret" };
const client = oauthClient(env, "vercel");
const config = (id = "icfg_fixture", extra = {}) => ({ id, integrationId: "oac_fixture", teamId: "team_fixture", userId: "user_fixture", projectSelection: "selected", projects: ["prj_A"], ...extra });
const grant = { access_token: "fixture-token", installation_id: "icfg_fixture", team_id: "team_fixture", user_id: "user_fixture", expires_in: 3600 };
const shortLived = (extra = {}) => ({ body: { access_token: "fixture-short", token_type: "Bearer", expires_in: 3600, installation_id: "icfg_fixture", user_id: "user_fixture", team_id: "team_fixture", scope: "read:project", ...extra } });
const exchangeOAuthCode = async (...args) => (await exchangeOAuthGrant(...args)).fields;

test("Vercel OAuth install state, code exchange, short-lived refresh, verification, and redeploy", async () => {
  // External install URL & state
  const url = new URL(await oauthAuthorizeUrl(client, { spaceId: "space-vercel", userId: "admin", redirectUri: "https://hub.test/callback" }));
  assert.equal(url.origin + url.pathname, "https://vercel.com/integrations/xmatrix/new");
  assert.deepEqual([...url.searchParams.keys()], ["state"]);
  assert.ok(!url.toString().includes(env.CONNECTOR_VERCEL_CLIENT_SECRET));
  const state = url.searchParams.get("state");
  const verified = await verifyOAuthState(env, state);
  assert.deepEqual([verified.spaceId, verified.userId, verified.client.manifest.id], ["space-vercel", "admin", "vercel"]);
  assert.equal(await verifyOAuthState({ ...env, CONNECTOR_VERCEL_CLIENT_SECRET: "different" }, state), undefined);
  const expired = new URL(await oauthAuthorizeUrl(client, { spaceId: "s", userId: "u", redirectUri: "https://hub.test/callback", now: Date.now() - 11 * 60_000 }));
  assert.equal(await verifyOAuthState(env, expired.searchParams.get("state")), undefined);

  // Team & personal code exchange + installation bindings + completion URL validation
  for (const team of ["team_fixture", null]) {
    const stub = stubFetch([{ body: { ...grant, team_id: team } }, shortLived({ team_id: team }), { body: config("icfg_fixture", { teamId: team }) }, { body: config("icfg_fixture", { teamId: team }) }]);
    try {
      const before = Date.now();
      const exchanged = await exchangeOAuthGrant(client, "fixture-code", "https://hub.test/callback");
      const fields = exchanged.fields;
      assert.deepEqual(Object.fromEntries(stub.calls[0].body), { code: "fixture-code", redirect_uri: "https://hub.test/callback", client_id: "oac_fixture", client_secret: "fixture-secret" });
      assert.equal(stub.calls[1].headers.get("authorization"), `Basic ${btoa("oac_fixture:fixture-secret")}`);
      assert.deepEqual(Object.fromEntries(stub.calls[1].body), { grant_type: "client_credentials", installation_id: "icfg_fixture" });
      assert.equal(stub.calls[2].headers.get("authorization"), "Bearer fixture-short");
      assert.equal(fields.oauthToken, "fixture-short");
      assert.ok(Number(fields.oauthExpiresAt) >= before + 3_600_000 && Number(fields.oauthExpiresAt) <= Date.now() + 3_600_000);
      assert.deepEqual(exchanged.installation, { appClientId: "oac_fixture", installationId: "icfg_fixture", eventScopeId: team ?? "user_user_fixture" });
      assert.equal(fields.oauthTeamId, team);
      assert.equal(fields.oauthUserId, team ? null : "user_fixture");
      if (!team) {
        await verifyVercel({ ...fields, teamId: "team_unrelated" });
        assert.equal(new URL(stub.calls[3].url).searchParams.has("teamId"), false);
        assert.equal(vercelCompletionUrl({ configurationId: "icfg_fixture", next: "https://vercel.com/done" }, fields), "https://vercel.com/done");
      } else {
        assert.equal(vercelCompletionUrl({ configurationId: "icfg_fixture", teamId: "team_fixture", next: "https://vercel.com/integrations/completed" }, fields), "https://vercel.com/integrations/completed");
        for (const bad of [
          { configurationId: "icfg_other", teamId: "team_fixture", next: "https://vercel.com/done" },
          { configurationId: "icfg_fixture", teamId: "team_other", next: "https://vercel.com/done" },
          { configurationId: "icfg_fixture", next: "https://vercel.com/done" },
          ...["https://vercel.com.attacker.test/done", "http://vercel.com/done", "https://user:password@vercel.com/done", "https://attacker.test", "//vercel.com/done", ""].map(next => ({ configurationId: "icfg_fixture", teamId: "team_fixture", next })),
        ]) assert.equal(vercelCompletionUrl(bad, fields), undefined);
      }
    } finally { stub.restore(); }
  }

  // Rejected grants, invalid configs, mismatched client_credentials tokens
  for (const badGrant of [{ ...grant, installation_id: "../../other" }, { ...grant, team_id: "team_bad&teamId=other" }, { ...grant, team_id: undefined }, { ...grant, installation_id: undefined }]) {
    const stub = stubFetch([{ body: badGrant }]);
    try { await assert.rejects(exchangeOAuthCode(client, "code", "https://hub.test/callback")); assert.equal(stub.calls.length, 1); } finally { stub.restore(); }
  }
  for (const wrongTok of [shortLived({ installation_id: "icfg_other" }), shortLived({ team_id: "team_other" }), shortLived({ expires_in: undefined }), shortLived({ access_token: "" })]) {
    const stub = stubFetch([{ body: grant }, wrongTok]);
    try { await assert.rejects(exchangeOAuthCode(client, "code", "https://hub.test/callback"), /did not issue a token/); assert.equal(stub.calls.length, 2); } finally { stub.restore(); }
  }
  for (const badCfg of [
    { body: config("icfg_fixture", { integrationId: "oac_other" }) }, { body: config("icfg_other") },
    { body: config("icfg_fixture", { disabledAt: 1 }) }, { body: config("icfg_fixture", { deletedAt: 1 }) },
    { body: config("icfg_fixture", { deleteRequestedAt: 1 }) }, { status: 403, body: { error: "disabled" } },
    { body: config("icfg_fixture", { teamId: "team_other" }) },
  ]) {
    const stub = stubFetch([{ body: grant }, shortLived(), badCfg]);
    try { await assert.rejects(exchangeOAuthCode(client, "code", "https://hub.test/callback")); } finally { stub.restore(); }
  }

  // Refresh timing, 401 retry, refusal remedies, manual verify, and redeploy
  const now = Date.UTC(2026, 10, 25);
  const saved = { oauthToken: "old", oauthConfigurationId: "icfg_fixture", oauthAppClientId: "oac_fixture", oauthTeamId: "team_fixture" };
  assert.equal(await refreshOAuthFields(env, "vercel", { ...saved, oauthExpiresAt: String(now + 10 * 60_000) }, now), undefined);
  assert.equal(await refreshOAuthFields(env, "vercel", { accessToken: "manual" }, now), undefined);
  for (const expiry of [undefined, "", String(now + 4 * 60_000), String(now - 1)]) {
    const stub = stubFetch([shortLived()]);
    try {
      const fields = await refreshOAuthFields(env, "vercel", { ...saved, ...(expiry === undefined ? {} : { oauthExpiresAt: expiry }) }, now);
      assert.deepEqual(fields, { oauthToken: "fixture-short", oauthExpiresAt: String(now + 3_600_000) });
    } finally { stub.restore(); }
  }
  let stub = stubFetch([shortLived()]);
  try { assert.equal((await refreshOAuthFields(env, "vercel", { ...saved, oauthExpiresAt: String(now + 30 * 60_000) }, now, { unauthorized: true })).oauthToken, "fixture-short"); } finally { stub.restore(); }
  for (const [error, pattern, remedy] of [
    ["invalid_grant", /removed, disabled.*reconnect Vercel/, "reconnect"],
    ["unauthorized_client", /Access Tokens \(client credentials\) enabled/, undefined],
    ["invalid_client", /client credentials; the company app/, undefined],
  ]) {
    stub = stubFetch([{ status: 400, body: { error, error_description: "fixture" } }]);
    try { await assert.rejects(refreshOAuthFields(env, "vercel", saved), e => { assert.match(e.message, pattern); assert.equal(e.fix?.kind, remedy); return true; }); } finally { stub.restore(); }
  }
  await assert.rejects(refreshOAuthFields(env, "vercel", { ...saved, oauthAppClientId: "oac_other" }), /another or no xMatrix integration/);
  await assert.rejects(refreshOAuthFields({}, "vercel", saved), /not configured on this Hub/);

  assert.equal(connectorProvider("vercel").verify, verifyVercel);
  stub = stubFetch([{ body: { user: { uid: "u" } } }, { status: 401, body: { error: "unauthorized" } }]);
  try {
    await verifyVercel({ accessToken: "fixture-manual" });
    await assert.rejects(verifyVercel({ accessToken: "fixture-invalid" }));
    await verifyVercel({ webhookSecret: "fixture-hook" });
    assert.equal(stub.calls.length, 2);
  } finally { stub.restore(); }

  stub = stubFetch([{ body: { name: "test-app", target: "production" } }, { body: { url: "test-app.vercel.app" } }]);
  try {
    const action = connectorProvider("vercel").actions.redeploy;
    assert.deepEqual(action.requires, ["accessToken|oauthToken"]);
    const res = await action.execute({ credentials: { oauthToken: "fixture-oauth", accessToken: "old-manual", oauthTeamId: "team_fixture", teamId: "team_unrelated" } }, { deployment: "dpl_fixture123" });
    for (const c of stub.calls) assert.deepEqual([new URL(c.url).searchParams.get("teamId"), c.headers.get("authorization")], ["team_fixture", "Bearer fixture-oauth"]);
    assert.deepEqual([stub.calls[1].method, res.url, vercelApiUrl({ accessToken: "manual", teamId: "team_manual" }, "v2/user").searchParams.get("teamId")], ["POST", "https://test-app.vercel.app", "team_manual"]);
  } finally { stub.restore(); }
});

test("Vercel OAuth callback writes credentials only after verified state, provider scope, and completion URL", async () => {
  const fields = { oauthToken: "fixture-token", oauthConfigurationId: "icfg_fixture", oauthTeamId: "team_fixture" };
  let validState = true, signedIn = "admin", checkPasses = true, stripeConnects = 0;
  const effects = [];
  const deps = {
    "./github-connect-authorization": githubAuthorization,
    "./index-routes-auth-space-management": { linkGitHubInstallation: () => assert.fail("only GitHub links") },
    "./connectors/sentry-installation": { sentryInstallationClient }, "./connectors/stripe-oauth": stripeOAuth,
    "./connectors/gmail-poll-oauth": { gmailPollCallback },
    "./connectors/teams-native": { teamsNativeApp: () => undefined }, "./connectors/googlechat-native": { googleChatNativeApp: () => undefined },
    "./connectors/feishu-native": { feishuNativeApp: () => undefined }, "./connectors/telegram-native": { telegramNativeApp: () => undefined },
    "./connectors/wecom-suite": { wecomNativeSuite: () => undefined }, "./connectors/dingtalk-native": { dingtalkNativeCompany: () => undefined },
    "./notion-migration-oauth": { verifyNotionImportOAuthState: async () => undefined, notionImportReturnUrl: () => "https://xmatrix.test/app" },
    "./app-connection-check": { checkAppConnection: async () => { effects.push("check"); return { ok: checkPasses }; } },
    "./app-connectors": { getAppConnectorProvider: () => client.manifest },
    "./connectors/credentials": { INGRESS_KEY_FIELD: "ingressKey", mintConnectorSecret: () => "fixture-ingress", connectorCredentialRepository: () => ({ authorizeAdmin: async () => {}, put: async () => { effects.push("credentials"); } }) },
    "./connectors/http": { ProviderRequestError },
    "./connectors/oauth": {
      verifyOAuthState: async () => (validState ? { client, spaceId: "space-vercel", userId: "admin" } : undefined),
      exchangeOAuthGrant: async () => { effects.push("exchange"); return { fields }; },
      oauthRedirectUri: origin => `${origin}/api/connectors/oauth/callback`,
    },
    "./connectors/oauth-grant-failure": { reportConnectorOAuthCallbackFailure: () => {} },
    "./connectors/vercel-api": { vercelCompletionUrl },
    "./connectors/gmail-mailboxes": { addConnectedMailbox: async () => assert.fail("Gmail only") },
    "./connectors/stripe-accounts": { connectStripeAccount: async () => { stripeConnects++; assert.fail("Stripe only"); } },
    "./connectors/cloudflare-api": { connectCloudflareLogin: async () => assert.fail("Cloudflare only") },
    "./deployment-origins": { appOrigin: () => "https://xmatrix.test" },
    "./index-shared": { connectorHubOrigin: () => "https://hub.test", requireAuth: async () => ({}), requireHumanAuth: () => ({ id: signedIn }), jsonErrors: async (_c, run) => run() },
    "@xmatrix/protocol": { HUB_ROUTES, appViewAddress }, "@xmatrix/db": { ControlError: class ControlError extends Error {} },
    "./apps": { upsertAppConnection: async () => { effects.push("connection"); return {}; } }, "./usage-cost-metering": metering,
  };
  const routes = await loadCommonJsSourceModule(new URL("../src/index-routes-connector-oauth.ts", import.meta.url), name => deps[name] ?? {});
  const app = new Hono();
  routes.registerConnectorOAuthRoutes(app);
  const invoke = async overrides => {
    effects.length = 0;
    const res = await app.request(HUB_ROUTES.connector_oauth_complete, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ state: "fixture-state", code: "code", configurationId: "icfg_fixture", teamId: "team_fixture", next: "https://vercel.com/integrations/done", ...overrides }),
    }, {});
    return { url: (await res.json()).redirect, status: res.status, effects: [...effects] };
  };
  validState = false; assert.deepEqual((await invoke({})).effects, []);
  validState = true;
  for (const tampered of [{ configurationId: "icfg_other" }, { teamId: "team_other" }, { next: "https://attacker.test" }]) {
    const r = await invoke(tampered);
    assert.deepEqual(r.effects, ["exchange"]);
    assert.match(r.url, /oauth=failed/);
  }
  const ok = await invoke({});
  assert.deepEqual([ok.effects, ok.url], [["exchange", "connection", "credentials", "check"], "https://vercel.com/integrations/done"]);
  signedIn = "someone-else";
  const foreign = await invoke({});
  assert.deepEqual([foreign.status, foreign.effects], [403, []]);
  signedIn = "admin"; checkPasses = false;
  assert.match((await invoke({})).url, /oauth=failed/);
  assert.equal(stripeConnects, 0);
});

test("Vercel app event ingress: signature, project isolation, stale credentials, personal scope, retirement, and client_credentials renewal", async () => {
  const fresh = () => String(Date.now() + 3_600_000);
  const evt = (extra = {}) => ({ id: "evt_1", type: "deployment.ready", payload: { team: { id: "team_fixture" }, user: { id: "user_fixture" }, project: { id: "prj_A" }, deployment: { id: "dpl_A", name: "test-app", url: "test-app.vercel.app" }, ...extra } });
  const conn = (space = "a", id = "icfg_fixture") => ({ connectionId: `${space}:vercel`, spaceId: space, installationId: id, credentialVersion: 3 });
  const makeFixture = (connections = [conn()]) => {
    const appends = [], automations = [], queries = [], routeQueries = [], resolved = [], retirements = [];
    const apps = {
      async vercelEventConnections(i) { queries.push(i); return connections; },
      async connectorEventRoutes(i) { routeQueries.push(i); return [{ channelId: `${i.connectionId}:test`, authorityRootUserId: "owner", features: ["succeeded", "failed", "created"] }]; },
      async retireVercelInstallation(i) { retirements.push(i); return 1; },
    };
    const dependencies = {
      apps: () => apps,
      credentials: () => ({
        async resolve(i) {
          resolved.push(i);
          const c = connections.find(x => x.spaceId === i.spaceId);
          return c && { connectionId: c.connectionId, status: "configured", version: c.credentialVersion, values: { oauthToken: `fixture-${c.installationId}`, oauthAppClientId: "oac_fixture", oauthConfigurationId: c.installationId, oauthTeamId: "team_fixture", oauthExpiresAt: fresh() } };
        },
      }),
      async append(_e, _ch, i) { appends.push(i); return Response.json({}); },
      async events(_e, i) { automations.push(i); },
    };
    return { appends, automations, queries, routeQueries, resolved, retirements, apps, dependencies };
  };
  const send = (payload, f, sec = env.CONNECTOR_VERCEL_CLIENT_SECRET, reqEnv = env) => {
    const raw = JSON.stringify(payload);
    return handleVercelAppDelivery({ env: reqEnv, request: new Request("https://hub.test/api/connectors/vercel/events", { method: "POST", body: raw, headers: { "x-vercel-signature": hmacHex(sec, raw, "sha1") } }) }, f.dependencies);
  };
  const withProvider = async (handler, run) => {
    const orig = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (u, init) => { calls.push({ url: String(u), token: new Headers(init.headers).get("authorization") }); return handler(String(u), init); };
    try { await run(calls); } finally { globalThis.fetch = orig; }
  };

  // Signature, unknown type, oversized payload, missing fields
  const f0 = makeFixture();
  assert.equal((await send(evt(), f0, "forged")).status, 401);
  assert.equal((await send(evt(), f0, undefined, { ...env, CONNECTOR_VERCEL_CLIENT_SECRET: "" })).status, 404);
  assert.equal((await send({ ...evt(), type: "domain.created" }, f0)).status, 200);
  assert.equal((await send({ ...evt(), padding: "a".repeat(256 * 1024) }, f0)).status, 413);
  for (const bad of [evt({ team: undefined }), evt({ project: {} }), { ...evt(), id: undefined }]) assert.equal((await send(bad, f0)).status, 400);
  assert.equal(f0.queries.length + f0.resolved.length + f0.retirements.length, 0);

  // Project isolation & redelivery dedupe
  const iso = makeFixture([conn("a"), conn("b", "icfg_B")]);
  await withProvider(u => Response.json(config(u.includes("icfg_B") ? "icfg_B" : "icfg_fixture", { projects: u.includes("icfg_B") ? ["prj_B"] : ["prj_A"] })), async calls => {
    assert.deepEqual(await (await send(evt(), iso)).json(), { ok: true, events: 1, delivered: 1 });
    assert.deepEqual([iso.appends.length, iso.automations.map(a => a.spaceId)], [1, ["a"]]);
    assert.ok(calls.every(c => new URL(c.url).searchParams.get("teamId") === "team_fixture"));
    await send(evt(), iso);
    assert.equal(iso.appends[0].commandId, iso.appends[1].commandId);
  });

  // Stale credential snapshot, invalid config responses, outages
  const stale = makeFixture();
  stale.dependencies.credentials = () => ({ async resolve() { return { connectionId: "a:vercel", status: "configured", version: 4, values: { oauthToken: "t", oauthConfigurationId: "icfg_fixture", oauthAppClientId: "oac_fixture", oauthTeamId: "team_fixture", oauthExpiresAt: fresh() } }; } });
  await withProvider(() => { throw new Error("stale must not call Vercel"); }, async calls => {
    assert.equal((await send(evt(), stale)).status, 200);
    assert.equal(calls.length + stale.appends.length + stale.automations.length, 0);
  });
  for (const badBody of [config("icfg_other"), config("icfg_fixture", { teamId: "team_B" }), config("icfg_fixture", { disabledAt: 1 }), config("icfg_fixture", { integrationId: "oac_other" })]) {
    const f = makeFixture();
    await withProvider(() => Response.json(badBody), async () => { await send(evt(), f); assert.equal(f.appends.length + f.automations.length, 0); });
  }
  await withProvider(() => Response.json(config("icfg_fixture", { projectSelection: "unknown" })), () => assert.rejects(send(evt(), makeFixture()), /project permissions/));
  await withProvider(() => Response.json({ error: "down" }, { status: 503 }), () => assert.rejects(send(evt(), makeFixture())));
  const failAppend = makeFixture(); failAppend.dependencies.append = async () => Response.json({}, { status: 503 });
  await withProvider(() => Response.json(config()), async () => { await assert.rejects(send(evt(), failAppend), /Channel delivery failed/); assert.equal(failAppend.automations.length, 0); });

  // Personal scope, removal & transfer retirement
  const personal = makeFixture();
  personal.dependencies.credentials = () => ({ async resolve() { return { connectionId: "a:vercel", status: "configured", version: 3, values: { oauthToken: "t", oauthConfigurationId: "icfg_fixture", oauthAppClientId: "oac_fixture", oauthUserId: "user_fixture", teamId: "team_other", oauthExpiresAt: fresh() } }; } });
  await withProvider(() => Response.json(config("icfg_fixture", { teamId: null, projectSelection: "all" })), async calls => {
    assert.equal((await send(evt({ team: null }), personal)).status, 200);
    assert.deepEqual([personal.queries[0].eventScopeId, personal.appends.length, new URL(calls[0].url).searchParams.has("teamId")], ["user_user_fixture", 1, false]);
  });
  const ret = makeFixture();
  const removal = { ...evt({ configuration: { id: "icfg_fixture" } }), type: "integration-configuration.removed" };
  assert.equal((await send(removal, ret)).status, 200);
  assert.equal((await send(removal, ret, "forged")).status, 401);
  assert.equal((await send({ ...removal, type: "integration-configuration.transferred", payload: { configuration: { id: "icfg_fixture" }, previousTeamId: "team_fixture", newTeamId: "team_B" } }, ret)).status, 200);
  assert.deepEqual(ret.retirements.map(r => [r.installationId, r.eventScopeId, r.appClientId]), [["icfg_fixture", "team_fixture", "oac_fixture"], ["icfg_fixture", "team_fixture", "oac_fixture"]]);

  // Client_credentials renewal for due / long-lived tokens, and invalid_grant drop
  for (const stored of [{}, { oauthExpiresAt: String(Date.now() + 60_000) }]) {
    const f = makeFixture();
    f.dependencies.credentials = () => ({ async resolve() { return { connectionId: "a:vercel", status: "configured", version: 3, values: { oauthToken: "long-lived", oauthConfigurationId: "icfg_fixture", oauthAppClientId: "oac_fixture", oauthTeamId: "team_fixture", ...stored } }; } });
    const bodies = [];
    await withProvider((u, init) => {
      if (u.endsWith("/v2/oauth/access_token")) { bodies.push(Object.fromEntries(init.body)); return Response.json(shortLived().body); }
      return Response.json(config());
    }, async calls => {
      assert.deepEqual(await (await send(evt(), f)).json(), { ok: true, events: 1, delivered: 1 });
      assert.deepEqual([bodies, calls[0].token, calls[1].token], [[{ grant_type: "client_credentials", installation_id: "icfg_fixture" }], `Basic ${btoa("oac_fixture:fixture-secret")}`, "Bearer fixture-short"]);
    });
  }
  const removed = makeFixture();
  removed.dependencies.credentials = () => ({ async resolve() { return { connectionId: "a:vercel", status: "configured", version: 3, values: { oauthToken: "long-lived", oauthConfigurationId: "icfg_fixture", oauthAppClientId: "oac_fixture", oauthTeamId: "team_fixture" } }; } });
  await withProvider(() => Response.json({ error: "invalid_grant" }, { status: 400 }), async calls => {
    assert.deepEqual(await (await send(evt(), removed)).json(), { ok: true, events: 1, delivered: 0 });
    assert.equal(calls.length, 1);
  });
});
