import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { ControlError } from "@xmatrix/db";
import { HUB_ROUTES, appViewAddress } from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import * as oauth from "../src/connectors/oauth.ts";
import * as oauthGrantFailure from "../src/connectors/oauth-grant-failure.ts";
import * as metering from "../src/usage-cost-metering.ts";
import * as githubAuthorization from "../src/github-connect-authorization.ts";
import { gmailPollCallback } from "../src/connectors/gmail-poll-oauth.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

const route = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-oauth.ts", import.meta.url));
const env = {
  CONNECTOR_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.com",
  CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-secret",
  HUB_URL: "https://hub.test",
  APP_URL: "https://xmatrix.test",
};
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const IDENTITY_SCOPES = "openid https://www.googleapis.com/auth/userinfo.email";
const BASE_GRANT = {
  access_token: "fixture-access",
  refresh_token: "fixture-refresh",
  token_type: "Bearer",
  expires_in: 3600,
  scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE}`,
};

function createOAuthApp() {
  const puts = [];
  const imports = {
    "./connectors/gmail-poll-oauth": { gmailPollCallback },
    "./notion-migration-oauth": { verifyNotionImportOAuthState: async () => undefined, notionImportReturnUrl: () => "https://xmatrix.test/app" },
    "./github-connect-authorization": githubAuthorization,
    "./connectors/sentry-installation": { sentryInstallationClient: () => undefined },
    "./connectors/googlechat-native": { googleChatNativeApp: () => undefined },
    "./connectors/teams-native": { teamsNativeApp: () => undefined },
    "./connectors/feishu-native": { feishuNativeApp: () => undefined },
    "./connectors/telegram-native": { telegramNativeApp: () => undefined },
    "./connectors/wecom-suite": { wecomNativeSuite: () => undefined },
    "./connectors/dingtalk-native": { dingtalkNativeCompany: () => undefined },
    "./connectors/oauth": oauth,
    "./connectors/oauth-grant-failure": oauthGrantFailure,
    "./usage-cost-metering": metering,
    "./app-connectors": { getAppConnectorProvider: id => APP_CONNECTOR_PROVIDER_MANIFESTS.find(m => m.id === id) },
    "./app-connection-check": { checkAppConnection: async () => ({ ok: true }) },
    "./deployment-origins": { appOrigin: () => "https://xmatrix.test", appOrigins: () => ["https://xmatrix.test"] },
    "./connectors/vercel-api": { vercelCompletionUrl: () => undefined },
    "./connectors/credentials": {
      connectorCredentialRepository: () => ({
        authorizeAdmin: async () => {},
        put: async input => { puts.push(input); return {}; },
      }),
      mintConnectorSecret: () => "unused",
      INGRESS_KEY_FIELD: "ingressKey",
    },
    "@xmatrix/protocol": { HUB_ROUTES, appViewAddress },
    "@xmatrix/db": { ControlError, SLACK_WORKSPACE_TAKEN: "slack_workspace_taken" },
    "./index-shared": {
      requireAuth: async () => ({ agentRun: false }),
      requireHumanAuth: () => ({ id: "admin-1" }),
      connectorHubOrigin: () => "https://hub.test",
      jsonErrors: async (context, run) => {
        try { return await run(); } catch (error) { return context.json({ error: error.message }, error.status ?? 500); }
      },
    },
    "./apps": { upsertAppConnection: async () => ({}) },
  };
  const app = new Hono();
  route(name => imports[name] ?? {}).registerConnectorOAuthRoutes(app);
  return { app, puts };
}

async function completeGoogleGrant(app, tokenBody) {
  const client = oauth.oauthClient(env, "google");
  const authUrl = new URL(await oauth.oauthAuthorizeUrl(client, {
    spaceId: "space-1",
    userId: "admin-1",
    redirectUri: "https://hub.test/api/connectors/oauth/callback",
  }));
  const state = authUrl.searchParams.get("state");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === "https://oauth2.googleapis.com/token") {
      return Response.json(tokenBody, { status: 200 });
    }
    return originalFetch(url, init);
  };
  try {
    const response = await app.request(HUB_ROUTES.connector_oauth_complete, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state, code: "auth-code" }),
    }, env);
    assert.equal(response.status, 200);
    return { result: (await response.json()).redirect };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("XMATRIX-HUB-J1: Google granular consent omission rejects the grant and warns without raising a Sentry defect", async t => {
  const envelopes = captureErrorReports(t);
  const warnings = [];
  const errors = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args));
  t.mock.method(console, "error", (...args) => errors.push(args));
  const { app, puts } = createOAuthApp();

  // User clicked Continue on Google's granular consent screen without checking drive.file.
  const { result: redirect } = await completeGoogleGrant(app, { ...BASE_GRANT, scope: IDENTITY_SCOPES });
  await sendErrorReports();

  assert.match(redirect, /oauth=failed/u);
  assert.equal(puts.length, 0, "an incomplete grant must never be stored");
  assert.equal(errors.length, 0, "must not emit console.error / synthetic consoleHandler");
  assert.equal(exceptionEvents(envelopes).length, 0, "user granular consent omission is not a Hub server defect");
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][0], "Connector OAuth callback incomplete user consent");
  assert.deepEqual(warnings[0][1].reasons, ["missing_required_scope"]);
});

test("XMATRIX-HUB-J1: unexpected Google grant failures report structured Sentry diagnostics readable by sentryEventMetadata", async t => {
  const errors = [];
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", (...args) => errors.push(args));
  const { app, puts } = createOAuthApp();

  const cases = [
    {
      name: "unexpected_scope (webmasters)",
      body: { ...BASE_GRANT, scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE} https://www.googleapis.com/auth/webmasters` },
      expected: "Connector OAuth callback failure: provider=google · phase=initial · reasons=unexpected_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=4 · missing_required=0 · unexpected=1 · unexpected_scopes=webmasters",
    },
    {
      name: "missing_refresh_token",
      body: { ...BASE_GRANT, refresh_token: undefined },
      expected: "Connector OAuth callback failure: provider=google · phase=initial · reasons=missing_refresh_token · token_type=bearer · expires_in=valid · refresh_token=missing · granted_scopes=3 · missing_required=0 · unexpected=0",
    },
    {
      name: "missing_scope",
      body: { ...BASE_GRANT, scope: undefined },
      expected: "Connector OAuth callback failure: provider=google · phase=initial · reasons=missing_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=0 · missing_required=1 · unexpected=0",
    },
    {
      name: "unrecognized unexpected scope never leaks raw value",
      body: { ...BASE_GRANT, scope: `${IDENTITY_SCOPES} ${DRIVE_SCOPE} https://evil.example/PRIVATE_TOKEN` },
      expected: "Connector OAuth callback failure: provider=google · phase=initial · reasons=unexpected_scope · token_type=bearer · expires_in=valid · refresh_token=present · granted_scopes=4 · missing_required=0 · unexpected=1 · unexpected_scopes=unrecognized",
    },
    {
      name: "invalid_expires_in and invalid_token_type",
      body: { ...BASE_GRANT, expires_in: 1_000_000, token_type: "MAC" },
      expected: "Connector OAuth callback failure: provider=google · phase=initial · reasons=invalid_expires_in,invalid_token_type · token_type=other · expires_in=too_long · refresh_token=present · granted_scopes=3 · missing_required=0 · unexpected=0",
    },
  ];

  for (const item of cases) {
    await t.test(item.name, async sub => {
      const envelopes = captureErrorReports(sub);
      const { result: redirect } = await completeGoogleGrant(app, item.body);
      await sendErrorReports();
      assert.match(redirect, /oauth=failed/u);
      assert.equal(puts.length, 0);
      assert.equal(errors.length, 0);
      const events = exceptionEvents(envelopes);
      assert.equal(events.length, 1);
      const event = events[0];
      assert.equal(event.tags.operation, "connector.oauth.callback");
      assert.doesNotMatch(JSON.stringify(event), /PRIVATE_TOKEN|fixture-access|fixture-refresh/u);
      const metadata = sentryEventMetadata({
        tags: [{ key: "operation", value: event.tags.operation }],
        context: event.extra,
      });
      assert.ok(metadata.includes("Capture operation: connector.oauth.callback"));
      assert.ok(metadata.includes(item.expected), `expected ${item.expected}, got ${metadata.join(" | ")}`);
    });
  }
});

test("XMATRIX-HUB-J1: sentryEventMetadata rejects untrusted OAuth diagnostic values and redacts Discord callback errors", async t => {
  for (const invalid of [
    "not-json",
    JSON.stringify({ provider: "PRIVATE_SENTINEL" }),
    JSON.stringify({ provider: "google", phase: "initial", reasons: ["PRIVATE_SENTINEL"] }),
    JSON.stringify({
      provider: "google",
      phase: "initial",
      reasons: ["unexpected_scope"],
      tokenType: "bearer",
      expiresIn: "valid",
      refreshToken: "present",
      grantedScopes: 3,
      missingRequired: 0,
      unexpectedCount: 1,
      unexpectedScopes: ["PRIVATE_SENTINEL"],
    }),
  ]) {
    assert.deepEqual(sentryEventMetadata({ context: { connector_oauth_failure: invalid } }), []);
  }

  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  oauthGrantFailure.reportConnectorOAuthCallbackFailure("discord", new Error("private-discord-secret"));
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.doesNotMatch(JSON.stringify(events[0]), /private-discord-secret/u);
  assert.ok(JSON.stringify(events[0]).includes("installation rejected"));
});
