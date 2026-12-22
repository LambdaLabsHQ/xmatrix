import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { ControlError } from "@xmatrix/db";
import { HUB_ROUTES, appViewAddress } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import * as oauth from "../src/connectors/oauth.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import * as oauthGrantFailure from "../src/connectors/oauth-grant-failure.ts";
import { oauthStateProviderId, signOAuthState, verifyOAuthStateClaims } from "../src/connectors/oauth-state.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { signGitHubAppState } from "../src/index-shared.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

const env = {
  CONNECTOR_LINEAR_CLIENT_ID: "lin-id", CONNECTOR_LINEAR_CLIENT_SECRET: "lin-secret",
  CONNECTOR_NOTION_CLIENT_ID: "no-id", CONNECTOR_NOTION_CLIENT_SECRET: "no-secret",
  CONNECTOR_JIRA_CLIENT_ID: "at-id", CONNECTOR_JIRA_CLIENT_SECRET: "at-secret",
  CONNECTOR_SLACK_CLIENT_ID: "sl-id",
};

const exchangeOAuthCode = async (...args) => (await oauth.exchangeOAuthGrant(...args)).fields;
const withStubFetch = async (responses, run) => {
  const stub = stubFetchResponses(responses, {
    allowUnexpected: true,
    decodeBody: body => (body instanceof URLSearchParams ? Object.fromEntries(body) : typeof body === "string" ? JSON.parse(body) : undefined),
  });
  try {
    return { result: await run(), calls: stub.calls };
  } finally {
    stub.restore();
  }
};

test("OAuth provider configuration, authorize URL, code exchange, refresh, and disconnect contracts", async () => {
  assert.deepEqual(oauth.oauthProviderIds(env).sort(), ["jira", "linear", "notion"]);
  assert.equal(oauth.oauthClient(env, "slack"), undefined);
  assert.equal(oauth.oauthClient(env, "webhook"), undefined);
  for (const id of ["slack", "linear", "sentry", "gitlab", "jira", "notion", "netlify"]) {
    const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find(c => c.id === id);
    assert.ok(manifest.oauth && manifest.credentials.some(f => f.id === manifest.oauth.tokenField), id);
  }

  // Authorize URL & state verification
  const jiraClient = oauth.oauthClient(env, "jira");
  const authUrl = new URL(await oauth.oauthAuthorizeUrl(jiraClient, { spaceId: "space-1", userId: "admin-1", redirectUri: "https://hub.test/api/connectors/oauth/callback" }));
  assert.equal(authUrl.origin + authUrl.pathname, "https://auth.atlassian.com/authorize");
  assert.deepEqual([authUrl.searchParams.get("client_id"), authUrl.searchParams.get("audience"), authUrl.searchParams.get("scope")],
    ["at-id", "api.atlassian.com", "read:jira-work write:jira-work offline_access"]);
  const state = authUrl.searchParams.get("state");
  const verified = await oauth.verifyOAuthState(env, state);
  assert.deepEqual([verified.client.manifest.id, verified.spaceId, verified.userId, verified.beta], ["jira", "space-1", "admin-1", undefined]);
  const betaState = new URL(await oauth.oauthAuthorizeUrl(jiraClient, { spaceId: "space-1", userId: "admin-1", beta: true, redirectUri: "https://hub.test/api/connectors/oauth/callback" })).searchParams.get("state");
  assert.equal((await oauth.verifyOAuthState(env, betaState)).beta, true);
  const [payload, sig] = state.split(".");
  assert.equal(await oauth.verifyOAuthState(env, `${payload.slice(0, 12)}${payload[12] === "A" ? "B" : "A"}${payload.slice(13)}.${sig}`), undefined);
  assert.equal(await oauth.verifyOAuthState({ ...env, CONNECTOR_JIRA_CLIENT_SECRET: "rotated" }, state), undefined);
  const expired = new URL(await oauth.oauthAuthorizeUrl(jiraClient, { spaceId: "s", userId: "u", redirectUri: "https://hub.test/cb", now: Date.now() - 11 * 60_000 })).searchParams.get("state");
  assert.equal(await oauth.verifyOAuthState(env, expired), undefined);
  assert.equal(await oauth.verifyOAuthState(env, "garbage"), undefined);

  // Code exchange shapes (Linear, Notion, Jira, refusal)
  const lin = await withStubFetch([
    { body: { access_token: "lin-token", refresh_token: "lin-refresh", expires_in: 3600 } },
    { body: { data: { organization: { id: "org-1" } } } },
  ], () => exchangeOAuthCode(oauth.oauthClient(env, "linear"), "code-1", "https://hub.test/cb"));
  assert.equal(lin.calls[0].headers.get("content-type"), "application/x-www-form-urlencoded");
  assert.deepEqual(lin.calls[0].body, { grant_type: "authorization_code", code: "code-1", redirect_uri: "https://hub.test/cb", client_id: "lin-id", client_secret: "lin-secret" });
  assert.deepEqual([lin.result.oauthToken, lin.result.oauthRefreshToken, Number(lin.result.oauthExpiresAt) > Date.now()], ["lin-token", "lin-refresh", true]);

  const notion = await withStubFetch([{ body: { access_token: "secret_notion" } }],
    () => exchangeOAuthCode(oauth.oauthClient(env, "notion"), "code-2", "https://hub.test/cb"));
  assert.equal(notion.calls[0].headers.get("authorization"), `Basic ${btoa("no-id:no-secret")}`);
  assert.deepEqual(notion.result, { integrationToken: "secret_notion", oauthRefreshToken: null, oauthExpiresAt: null });

  const jira = await withStubFetch([
    { body: { access_token: "at", refresh_token: "rt", expires_in: 3600 } },
    { body: [{ id: "cloud-1", url: "https://acme.atlassian.net" }] },
  ], () => exchangeOAuthCode(jiraClient, "code-3", "https://hub.test/cb"));
  assert.equal(jira.calls[1].url, "https://api.atlassian.com/oauth/token/accessible-resources");
  assert.deepEqual([jira.result.cloudId, jira.result.siteUrl], ["cloud-1", "https://acme.atlassian.net"]);

  await withStubFetch([{ body: { error: "invalid_grant" } }],
    () => assert.rejects(exchangeOAuthCode(oauth.oauthClient(env, "linear"), "bad", "https://hub.test/cb"), /invalid_grant/u));

  // Refresh timing & Notion rotation
  const now = Date.parse("2026-10-02T00:00:00Z");
  assert.equal(await oauth.refreshOAuthFields(env, "linear", { oauthToken: "t", oauthRefreshToken: "r", oauthExpiresAt: String(now + 3_600_000) }, now), undefined);
  assert.equal(await oauth.refreshOAuthFields(env, "linear", { oauthToken: "t" }, now), undefined);
  const linRefresh = await withStubFetch([{ body: { access_token: "t2", expires_in: 3600 } }],
    () => oauth.refreshOAuthFields(env, "linear", { oauthToken: "t", oauthRefreshToken: "r", oauthExpiresAt: String(now + 30_000) }, now));
  assert.deepEqual(linRefresh.calls[0].body, { grant_type: "refresh_token", refresh_token: "r", client_id: "lin-id", client_secret: "lin-secret" });
  assert.deepEqual([linRefresh.result.oauthToken, "oauthRefreshToken" in linRefresh.result, linRefresh.result.oauthExpiresAt], ["t2", false, String(now + 3_600_000)]);
  assert.deepEqual(oauth.oauthTokenFields(oauth.oauthClient(env, "notion"), { access_token: "x" }), { integrationToken: "x", oauthRefreshToken: null, oauthExpiresAt: null });

  const notionClient = oauth.oauthClient(env, "notion");
  const notionPair = await withStubFetch([{ body: { access_token: "notion-access", refresh_token: "notion-refresh" } }],
    () => exchangeOAuthCode(notionClient, "code", "https://hub.test/cb"));
  assert.deepEqual(notionPair.result, { integrationToken: "notion-access", oauthRefreshToken: "notion-refresh", oauthExpiresAt: null });
  const managed = notionClient.manifest.credentials.filter(f => f.managed).map(f => f.id);
  assert.deepEqual([managed.includes("oauthRefreshToken"), managed.includes("oauthExpiresAt"), managed.includes("integrationToken")], [true, true, false]);
  assert.equal(await oauth.refreshOAuthFields(env, "notion", { integrationToken: "a", oauthRefreshToken: "r" }), undefined);

  const notionValues = { integrationToken: "old-access", oauthRefreshToken: "old-refresh", oauthExpiresAt: String(now - 1) };
  const notionRot = await withStubFetch([{ body: { access_token: "new-access", refresh_token: "new-refresh" } }],
    () => oauth.refreshOAuthFields(env, "notion", notionValues, now));
  assert.equal(notionRot.calls[0].url, "https://api.notion.com/v1/oauth/token");
  assert.equal(notionRot.calls[0].headers.get("authorization"), `Basic ${btoa("no-id:no-secret")}`);
  assert.deepEqual(notionRot.result, { integrationToken: "new-access", oauthRefreshToken: "new-refresh", oauthExpiresAt: null });
  await withStubFetch([{ body: { access_token: "new-access" } }],
    () => assert.rejects(oauth.refreshOAuthFields(env, "notion", notionValues, now), /rotated refresh token/));

  // Disconnect fields
  const tokens = { oauthToken: null, oauthRefreshToken: null, oauthExpiresAt: null };
  for (const id of ["google", "googlecalendar", "googleadsense", "googleadmob", "googleanalytics", "googlebusinessprofile", "gcp"]) {
    assert.deepEqual(oauth.grantFieldsForgottenOnDisconnect(id), tokens, id);
  }
  assert.deepEqual(oauth.grantFieldsForgottenOnDisconnect("googlesearchconsole"), { ...tokens, oauthScopes: null });
  assert.deepEqual(oauth.grantFieldsForgottenOnDisconnect("gmail"), { mailboxes: null });
  assert.deepEqual([oauth.grantFieldsForgottenOnDisconnect("notion"), oauth.grantFieldsForgottenOnDisconnect("github")], [undefined, undefined]);
});

test("OAuth provider actions, Netlify verification, Google token refusals, and Cloudflare opt-in scopes", async () => {
  const runAction = async (providerId, body, credentials, responses) => {
    const parsed = parseActionCommand(providerId, body);
    const action = connectorProvider(providerId).actions[parsed.actionId];
    return (await withStubFetch(responses, () => action.execute({ credentials }, action.parse(parsed.statement)))).calls;
  };
  const linCalls = await runAction("linear", "@linear:comment:ENG-1 hi", { oauthToken: "lt" }, [
    { body: { data: { issue: { id: "11111111-1111-4111-8111-111111111111", identifier: "ENG-1" } } } },
    { body: { data: { commentCreate: { success: true, comment: { id: "22222222-2222-4222-8222-222222222222", url: "https://linear.app/test/issue/ENG-1/task#comment-2222" } } } } },
  ]);
  assert.deepEqual(linCalls.map(c => c.headers.get("authorization")), ["Bearer lt", "Bearer lt"]);
  const glCalls = await runAction("gitlab", "@gitlab:comment:g/p!1 hi", { oauthToken: "gt" }, []);
  assert.deepEqual([glCalls[0].headers.get("authorization"), glCalls[0].headers.get("private-token")], ["Bearer gt", null]);
  const jiraCalls = await runAction("jira", "@jira:comment:ENG-1 hi", { oauthToken: "jt", cloudId: "c1", siteUrl: "https://acme.atlassian.net" }, []);
  assert.deepEqual([jiraCalls[0].url, jiraCalls[0].headers.get("authorization")], ["https://api.atlassian.com/ex/jira/c1/rest/api/3/issue/ENG-1/comment", "Bearer jt"]);

  // Netlify OAuth & verification
  const netClient = oauth.oauthClient({ CONNECTOR_NETLIFY_CLIENT_ID: "netlify-client", CONNECTOR_NETLIFY_CLIENT_SECRET: "netlify-secret" }, "netlify");
  const netUrl = new URL(await oauth.oauthAuthorizeUrl(netClient, { spaceId: "space-netlify", userId: "admin", redirectUri: "https://hub.test/callback" }));
  assert.deepEqual([netUrl.origin + netUrl.pathname, netUrl.searchParams.get("response_type"), netUrl.searchParams.get("scope")],
    ["https://app.netlify.com/authorize", "code", null]);
  const net = await withStubFetch([{ body: { access_token: "netlify-token" } }, { body: { id: "netlify-account" } }], async () => {
    const fields = await exchangeOAuthCode(netClient, "netlify-code", "https://hub.test/callback");
    await connectorProvider("netlify").verify(fields);
    return fields;
  });
  assert.equal(net.result.oauthToken, "netlify-token");
  assert.deepEqual(net.calls.map(c => c.url), ["https://api.netlify.com/oauth/token", "https://api.netlify.com/api/v1/user"]);
  for (const response of [{ status: 401, body: { error: "unauthorized" } }, { body: {} }]) {
    await withStubFetch([response], () => assert.rejects(connectorProvider("netlify").verify({ oauthToken: "invalid-token" })));
  }
  assert.equal((await withStubFetch([], () => connectorProvider("netlify").verify({ webhookSecret: "existing-jws-key" }))).calls.length, 0);

  // Google Cloud token refusals (never echo arbitrary provider details)
  const googleEnv = { CONNECTOR_GOOGLE_CLIENT_ID: "client", CONNECTOR_GOOGLE_CLIENT_SECRET: "secret" };
  for (const [payload, expected] of [
    [{ error: "invalid_grant", error_subtype: "invalid_rapt" }, /Google Cloud session requires reauthentication.*invalid_rapt/u],
    [{ error: "invalid_grant" }, /Google Cloud authorization expired or was revoked.*invalid_grant/u],
    [{ error: "invalid_client" }, /Google Cloud OAuth application credentials were rejected/u],
    [{ error: "unknown-private-detail", error_subtype: "private-subtype" }, /Google Cloud OAuth token request failed/u],
  ]) {
    const { calls } = await withStubFetch([{ status: 400, body: { ...payload, error_description: "private-token-or-mailbox" } }],
      () => assert.rejects(oauth.refreshOAuthFields(googleEnv, "gcp", { oauthToken: "old", oauthRefreshToken: "refresh", oauthExpiresAt: "1" }), err => {
        assert.match(err.message, expected);
        assertNoSecretLeak(err.message, [/private-token-or-mailbox/, /unknown-private-detail/, /private-subtype/]);
        return true;
      }));
    assert.equal(calls.length, 1);
  }

  // Cloudflare Zone Settings opt-in scopes
  const cfBase = { CONNECTOR_CLOUDFLARE_CLIENT_ID: "id", CONNECTOR_CLOUDFLARE_CLIENT_SECRET: "test" };
  const cfNormal = oauth.oauthClient(cfBase, "cloudflare").manifest.oauth.scopes;
  assert.ok(cfNormal.includes("dns.write") && !cfNormal.some(s => s.startsWith("zone-settings.")));
  const cfOptIn = oauth.oauthClient({ ...cfBase, CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE: "1" }, "cloudflare");
  const cfScopes = new URL(await oauth.oauthAuthorizeUrl(cfOptIn, { spaceId: "s", userId: "u", redirectUri: "https://hub.test/callback" })).searchParams.get("scope").split(" ");
  assert.deepEqual(cfScopes, [...cfNormal, "zone-settings.read", "zone-settings.write"]);
});

test("OAuth state encoding, X 500-char bound, legacy format, tamper rejection, and property invariants", async () => {
  const secret = "private-connector-client-secret";
  const claims = {
    providerId: "x", spaceId: "space-fixture-0000000000000000000001", userId: "human-fixture-0000000000000000000001",
    nonce: "00000000-0000-4000-8000-000000000000", expiresAt: Date.now() + 600_000,
    clientId: "client-fixture-0000000000000000000000000",
    redirectUri: "https://xmatrix-hub.xmatrix.sh/api/connectors/oauth/callback",
    connectionSnapshot: { connectionVersion: 1, credentialVersion: 0, connectionGeneration: "app-connection:2026-11-11T13:40:18.930Z:connector-discord-start:3a03609e-e97d-44c5-b147-4b1ded585d41" },
  };
  const state = await signOAuthState(claims, secret);
  assert.ok(state.length <= 500, `state length ${state.length}`);
  assert.deepEqual(await verifyOAuthStateClaims(state, secret), claims);
  assert.equal(await oauthStateProviderId(state), "x");

  // Extra future claims & desktop flag
  const ext = await verifyOAuthStateClaims(await signOAuthState({ ...claims, d: 1, expectedAuthority: "brand", connectionSnapshot: { ...claims.connectionSnapshot, expectedOwner: "human-owner" } }, secret), secret);
  assert.deepEqual([ext.d, ext.expectedAuthority, ext.connectionSnapshot.expectedOwner], [1, "brand", "human-owner"]);

  // Legacy JSON state
  const legacy = await signGitHubAppState({ providerId: "x", spaceId: "space-1", userId: "human-1", nonce: claims.nonce, expiresAt: Date.now() + 60_000 }, secret);
  assert.equal(await oauthStateProviderId(legacy), "x");
  assert.equal((await verifyOAuthStateClaims(legacy, secret)).userId, "human-1");

  // Forged, altered, expired, oversized, invalid deflate
  const [payload, signature] = state.split(".");
  const otherSig = `${signature.slice(0, -1)}${signature.at(-1) === "A" ? "E" : "A"}`;
  const altered = `${payload.slice(0, 10)}${payload[10] === "A" ? "B" : "A"}${payload.slice(11)}.${signature}`;
  for (const [candidate, key] of [
    [state, "rotated-secret"], [`${payload}.${otherSig}`, secret], [altered, secret],
    [await signOAuthState({ ...claims, expiresAt: Date.now() - 1 }, secret), secret],
    ["garbage", secret], [`z${"A".repeat(5_000)}.${signature}`, secret], [`z${"A".repeat(200)}.${signature}`, secret],
  ]) {
    assert.equal(await verifyOAuthStateClaims(candidate, key), undefined);
  }
  assert.equal(await oauthStateProviderId("not-a-state"), "");

  // Seeded property test: arbitrary valid claim payloads round-trip cleanly and reject wrong secrets
  await forAll(0x0a070001, 30, async rng => {
    const providerId = rng.pick(["x", "google", "linear", "notion", "jira", "slack"]);
    const generated = {
      providerId,
      spaceId: `space-${rng.text(rng.int(4, 24))}`,
      userId: `user-${rng.text(rng.int(4, 24))}`,
      nonce: rng.text(rng.int(8, 32), "abcdef0123456789-"),
      expiresAt: Date.now() + 300_000,
      ...(rng.bool() ? { d: 1 } : {}),
    };
    const encoded = await signOAuthState(generated, secret);
    assert.ok(encoded.length <= 500);
    assert.equal(await oauthStateProviderId(encoded), providerId);
    assert.deepEqual(await verifyOAuthStateClaims(encoded, secret), generated);
    assert.equal(await verifyOAuthStateClaims(encoded, `${secret}-other`), undefined);
  });
});

async function mountOAuthCompleteApp(repo) {
  const route = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-oauth.ts", import.meta.url));
  const imports = {
    "./github-connect-authorization": { isGitHubConnectState: () => false },
    "./connectors/oauth": oauth, "./connectors/http": { ProviderRequestError }, "./connectors/oauth-grant-failure": oauthGrantFailure, "./usage-cost-metering": metering,
    "./app-connectors": { getAppConnectorProvider: id => APP_CONNECTOR_PROVIDER_MANIFESTS.find(m => m.id === id) },
    "./app-connection-check": { checkAppConnection: async () => ({ ok: true }) },
    "./deployment-origins": { appOrigin: () => "https://xmatrix.test", appOrigins: () => ["https://xmatrix.test"] },
    "./connectors/credentials": { connectorCredentialRepository: () => repo, mintConnectorSecret: () => "unused", INGRESS_KEY_FIELD: "ingressKey" },
    "@xmatrix/protocol": { HUB_ROUTES, appViewAddress }, "@xmatrix/db": { ControlError, SLACK_WORKSPACE_TAKEN: "slack_workspace_taken" },
    "./index-shared": {
      requireAuth: async () => ({ agentRun: false }), requireHumanAuth: () => ({ id: "admin-1" }), connectorHubOrigin: () => "https://hub.test",
      jsonErrors: async (c, run) => { try { return await run(); } catch (err) { return c.json({ error: err.message }, err.status ?? 500); } },
    },
    "./apps": { upsertAppConnection: async () => ({}) },
  };
  const app = new Hono();
  route(name => imports[name] ?? {}).registerConnectorOAuthRoutes(app);
  return app;
}

test("OAuth callback grant failures: granular consent omission, structured Sentry diagnostics, and Discord redaction (XMATRIX-HUB-J1)", async t => {
  const googleEnv = {
    CONNECTOR_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret",
    HUB_URL: "https://hub.test", APP_URL: "https://xmatrix.test",
  };
  const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  const IDENTITY_SCOPES = "openid https://www.googleapis.com/auth/userinfo.email";
  const BASE_GRANT = { access_token: "fixture-access", refresh_token: "fixture-refresh", token_type: "Bearer", expires_in: 3600, scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE}` };

  const puts = [];
  const app = await mountOAuthCompleteApp({ authorizeAdmin: async () => {}, put: async inp => { puts.push(inp); return {}; } });

  const completeGoogleGrant = async tokenBody => {
    const authUrl = new URL(await oauth.oauthAuthorizeUrl(oauth.oauthClient(googleEnv, "google"), {
      spaceId: "space-1", userId: "admin-1", redirectUri: "https://hub.test/api/connectors/oauth/callback",
    }));
    const state = authUrl.searchParams.get("state");
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => String(url) === "https://oauth2.googleapis.com/token" ? Response.json(tokenBody, { status: 200 }) : origFetch(url, init);
    try {
      const res = await app.request(HUB_ROUTES.connector_oauth_complete, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ state, code: "auth-code" }) }, googleEnv);
      assert.equal(res.status, 200);
      return (await res.json()).redirect;
    } finally {
      globalThis.fetch = origFetch;
    }
  };

  const envelopes = captureErrorReports(t);
  const warnings = [];
  const errors = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args));
  t.mock.method(console, "error", (...args) => errors.push(args));

  // Granular consent omission warns without Sentry defect
  assert.match(await completeGoogleGrant({ ...BASE_GRANT, scope: IDENTITY_SCOPES }), /oauth=failed/u);
  await sendErrorReports();
  assert.deepEqual([puts.length, errors.length, exceptionEvents(envelopes.splice(0)).length, warnings.length], [0, 0, 0, 1]);
  assert.equal(warnings[0][0], "Connector OAuth callback incomplete user consent");
  assert.deepEqual(warnings[0][1].reasons, ["missing_required_scope"]);

  // Unexpected grant failures emit structured Sentry metadata without leaking secrets
  for (const [body, expected] of [
    [{ ...BASE_GRANT, scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE} https://www.googleapis.com/auth/webmasters` },
      "Connector OAuth callback failure: provider=google · phase=initial · reasons=unexpected_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=4 · missing_required=0 · unexpected=1 · unexpected_scopes=webmasters"],
    [{ ...BASE_GRANT, refresh_token: undefined },
      "Connector OAuth callback failure: provider=google · phase=initial · reasons=missing_refresh_token · token_type=bearer · expires_in=valid · refresh_token=missing · granted_scopes=3 · missing_required=0 · unexpected=0"],
    [{ ...BASE_GRANT, scope: undefined },
      "Connector OAuth callback failure: provider=google · phase=initial · reasons=missing_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=0 · missing_required=1 · unexpected=0"],
    [{ ...BASE_GRANT, scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE} https://evil.example/PRIVATE_TOKEN` },
      "Connector OAuth callback failure: provider=google · phase=initial · reasons=unexpected_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=4 · missing_required=0 · unexpected=1 · unexpected_scopes=unrecognized"],
    [{ ...BASE_GRANT, expires_in: 1_000_000, token_type: "MAC" },
      "Connector OAuth callback failure: provider=google · phase=initial · reasons=invalid_expires_in,invalid_token_type · token_type=other · expires_in=too_long · refresh_token=present · granted_scopes=3 · missing_required=0 · unexpected=0"],
  ]) {
    assert.match(await completeGoogleGrant(body), /oauth=failed/u);
    await sendErrorReports();
    const events = exceptionEvents(envelopes.splice(0));
    assert.equal(events.length, 1);
    assert.equal(events[0].tags.operation, "connector.oauth.callback");
    assertNoSecretLeak(events[0], [/PRIVATE_TOKEN/, /fixture-access/, /fixture-refresh/]);
    const meta = sentryEventMetadata({ tags: [{ key: "operation", value: events[0].tags.operation }], context: events[0].extra });
    assert.ok(meta.includes("Capture operation: connector.oauth.callback") && meta.includes(expected), meta.join(" | "));
  }
  assert.deepEqual([puts.length, errors.length], [0, 0]);

  // Untrusted diagnostic values & Discord redaction
  for (const invalid of [
    "not-json", JSON.stringify({ provider: "PRIVATE_SENTINEL" }),
    JSON.stringify({ provider: "google", phase: "initial", reasons: ["PRIVATE_SENTINEL"] }),
    JSON.stringify({ provider: "google", phase: "initial", reasons: ["unexpected_scope"], tokenType: "bearer", expiresIn: "valid", refreshToken: "present", grantedScopes: 3, missingRequired: 0, unexpectedCount: 1, unexpectedScopes: ["PRIVATE_SENTINEL"] }),
  ]) {
    assert.deepEqual(sentryEventMetadata({ context: { connector_oauth_failure: invalid } }), []);
  }
  oauthGrantFailure.reportConnectorOAuthCallbackFailure("discord", new Error("private-discord-secret"));
  await sendErrorReports();
  const [discordEv] = exceptionEvents(envelopes.splice(0));
  assertNoSecretLeak(discordEv, [/private-discord-secret/]);
  assert.ok(JSON.stringify(discordEv).includes("installation rejected"));
});

test("OAuth completion replays completed state nonce without re-exchanging consumed code or alerting Sentry (XMATRIX-HUB-KD)", async (t) => {
  const linearEnv = {
    CONNECTOR_LINEAR_CLIENT_ID: "lin-id", CONNECTOR_LINEAR_CLIENT_SECRET: "lin-secret",
    HUB_URL: "https://hub.test", APP_URL: "https://xmatrix.test",
  };
  const replays = new Map();
  let puts = 0;
  let tokenCalls = 0;
  let raceFinishOnInvalidGrant = null;
  const keyOf = ({ spaceId, providerId, actorUserId, nonce }) => `${spaceId}:${providerId}:${actorUserId}:${nonce}`;
  const repo = {
    authorizeAdmin: async () => {},
    readOAuthCompletionReplay: async (inp) => replays.get(keyOf(inp)) ?? null,
    recordOAuthCompletionReplay: async (inp) => {
      const key = keyOf(inp);
      if (!replays.has(key)) replays.set(key, { redirect: inp.redirect });
    },
    put: async () => { puts++; return {}; },
  };
  const app = await mountOAuthCompleteApp(repo);

  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const complete = async (state, code = "one-use-code") => {
    const res = await app.request(HUB_ROUTES.connector_oauth_complete, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ state, code }),
    }, linearEnv);
    assert.equal(res.status, 200);
    return (await res.json()).redirect;
  };
  const makeState = async () => new URL(await oauth.oauthAuthorizeUrl(oauth.oauthClient(linearEnv, "linear"), {
    spaceId: "space-1", userId: "admin-1", redirectUri: "https://hub.test/api/connectors/oauth/callback",
  })).searchParams.get("state");

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === "https://api.linear.app/oauth/token") {
      tokenCalls++;
      if (raceFinishOnInvalidGrant) {
        const fn = raceFinishOnInvalidGrant;
        raceFinishOnInvalidGrant = null;
        await fn();
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      if (tokenCalls === 1) return Response.json({ access_token: "lin-access", refresh_token: "lin-refresh", expires_in: 3600 }, { status: 200 });
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    if (target === "https://api.linear.app/graphql") {
      return Response.json({ data: { organization: { id: "org-1" } } }, { status: 200 });
    }
    return origFetch(url, init);
  };
  try {
    // 1. First completion exchanges code once and records replay
    const state1 = await makeState();
    const verified1 = await oauth.verifyOAuthState(linearEnv, state1);
    assert.ok(verified1?.nonce);
    const redirect1 = await complete(state1);
    assert.match(redirect1, /connector=linear&oauth=connected/u);
    assert.deepEqual([tokenCalls, puts], [1, 1]);

    // 2. Replaying the same completed state returns the recorded connected redirect without hitting Linear or Sentry
    const replayRedirect = await complete(state1);
    assert.equal(replayRedirect, redirect1);
    await sendErrorReports();
    assert.deepEqual([tokenCalls, puts, exceptionEvents(envelopes.splice(0)).length], [1, 1, 0]);

    // 3. Concurrent loser receiving 400 invalid_grant after winner records replay recovers cleanly with zero Sentry alert
    const state2 = await makeState();
    const verified2 = await oauth.verifyOAuthState(linearEnv, state2);
    const expectedRedirect2 = `https://xmatrix.test${appViewAddress("space-1", "apps", "linear", { oauth: "connected" })}`;
    raceFinishOnInvalidGrant = async () => {
      await repo.recordOAuthCompletionReplay({
        spaceId: "space-1", providerId: "linear", actorUserId: "admin-1", nonce: verified2.nonce, redirect: expectedRedirect2,
      });
    };
    assert.equal(await complete(state2), expectedRedirect2);
    await sendErrorReports();
    assert.deepEqual([tokenCalls, puts, exceptionEvents(envelopes.splice(0)).length], [2, 1, 0]);

    // 4. Concurrent loser recovers even when the winner records replay slightly after the loser's initial invalid_grant
    const state2b = await makeState();
    const verified2b = await oauth.verifyOAuthState(linearEnv, state2b);
    const expectedRedirect2b = `https://xmatrix.test${appViewAddress("space-1", "apps", "linear", { oauth: "connected" })}`;
    raceFinishOnInvalidGrant = async () => {
      setTimeout(() => {
        void repo.recordOAuthCompletionReplay({
          spaceId: "space-1", providerId: "linear", actorUserId: "admin-1", nonce: verified2b.nonce, redirect: expectedRedirect2b,
        });
      }, 60);
    };
    assert.equal(await complete(state2b), expectedRedirect2b);
    await sendErrorReports();
    assert.deepEqual([tokenCalls, puts, exceptionEvents(envelopes.splice(0)).length], [3, 1, 0]);

    // 5. Genuine first-attempt 400 invalid_grant with a fresh nonce and no replay still reports to Sentry
    const state3 = await makeState();
    assert.match(await complete(state3), /connector=linear&oauth=failed/u);
    await sendErrorReports();
    const genuineEvents = exceptionEvents(envelopes.splice(0));
    assert.equal(genuineEvents.length, 1);
    assert.equal(genuineEvents[0].tags.operation, "connector.oauth.callback");

    // 6. Wrapped token-exchange providers (e.g. PagerDuty/Discord/X) preserve providerErrorCode=invalid_grant for concurrent replay recovery
    const pdEnv = {
      CONNECTOR_PAGERDUTY_CLIENT_ID: "pd-id", CONNECTOR_PAGERDUTY_CLIENT_SECRET: "pd-secret",
      HUB_URL: "https://hub.test", APP_URL: "https://xmatrix.test",
    };
    const pdState = new URL(await oauth.oauthAuthorizeUrl(oauth.oauthClient(pdEnv, "pagerduty"), {
      spaceId: "space-1", userId: "admin-1", redirectUri: "https://hub.test/api/connectors/oauth/callback",
    })).searchParams.get("state");
    const pdVerified = await oauth.verifyOAuthState(pdEnv, pdState);
    const pdExpectedRedirect = `https://xmatrix.test${appViewAddress("space-1", "apps", "pagerduty", { oauth: "connected" })}`;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url) === "https://identity.pagerduty.com/oauth/token") {
        await repo.recordOAuthCompletionReplay({
          spaceId: "space-1", providerId: "pagerduty", actorUserId: "admin-1", nonce: pdVerified.nonce, redirect: pdExpectedRedirect,
        });
        return Response.json({ error: "invalid_grant", error_description: "code already used" }, { status: 400 });
      }
      return prevFetch(url, init);
    };
    try {
      const pdRes = await app.request(HUB_ROUTES.connector_oauth_complete, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ state: pdState, code: "pd-code" }),
      }, pdEnv);
      assert.equal(pdRes.status, 200);
      assert.equal((await pdRes.json()).redirect, pdExpectedRedirect);
      await sendErrorReports();
      assert.equal(exceptionEvents(envelopes.splice(0)).length, 0);
    } finally {
      globalThis.fetch = prevFetch;
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});
