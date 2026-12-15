import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { HUB_ROUTES } from "@xmatrix/protocol";
import { oauthAuthorizeUrl, oauthClient, verifyOAuthState } from "../src/connectors/oauth.ts";
import { registerConnectorOAuthRoutes } from "../src/index-routes-connector-oauth.ts";
import { registerNotionMigrationRoutes } from "../src/index-routes-notion-migration.ts";
import {
  completeNotionImportOAuth,
  sanitizeNotionImportReturnPath,
  sealNotionImportSession,
  startNotionImportOAuth,
  unsealNotionImportSession,
  verifyNotionImportOAuthState,
} from "../src/notion-migration-oauth.ts";

const USER_A_TOKEN = "token-user-a";
const USER_B_TOKEN = "token-user-b";

const BASE_ENV = {
  APP_URL: "https://xmatrix.page",
  APP_BETA_URL: "https://beta.xmatrix.page",
  CONNECTOR_NOTION_CLIENT_ID: "notion-client-id",
  CONNECTOR_NOTION_CLIENT_SECRET: "notion-client-secret-for-tests-1234567890",
  XMATRIX_MOCK_AUTH_TOKEN: USER_A_TOKEN,
  XMATRIX_MOCK_AUTH_USER_ID: "user-no-spaces",
};

function postAuthedJson(app, route, token, body, env = BASE_ENV) {
  return app.request(
    `https://hub.example${route}`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
    env,
  );
}

test("sanitizeNotionImportReturnPath only allows safe /app relative paths", () => {
  assert.equal(sanitizeNotionImportReturnPath("/app?view=team&space=new"), "/app?view=team&space=new");
  assert.equal(
    sanitizeNotionImportReturnPath("/app/team-s123/team?space=new&notionImport=cancelled"),
    "/app/team-s123/team?space=new",
  );
  assert.equal(sanitizeNotionImportReturnPath("https://evil.example/app"), "/app?view=team&space=new");
  assert.equal(sanitizeNotionImportReturnPath("//evil.example/app"), "/app?view=team&space=new");
  assert.equal(sanitizeNotionImportReturnPath("/login"), "/app?view=team&space=new");
});

test("standalone Notion import OAuth works without any Space, reuses /api/connectors/oauth/callback, and isolates state from Space connectors", async () => {
  const app = new Hono();
  registerConnectorOAuthRoutes(app);
  registerNotionMigrationRoutes(app, {
    oauthComplete: (env, request, user, input) =>
      completeNotionImportOAuth(env, request, user, input, {
        exchangeCode: async (_client, code, redirectUri) => {
          assert.equal(code, "notion-auth-code-123");
          assert.equal(redirectUri, "https://hub.example/api/connectors/oauth/callback");
          return {
            accessToken: "ntn_secret_access_token",
            workspaceId: "ws-notion-1",
            workspaceName: "Acme Wiki",
          };
        },
      }),
  });

  // 1. Start OAuth as a user with ZERO Spaces from beta Web.
  const startRes = await postAuthedJson(app, HUB_ROUTES.migrations_notion_oauth_start, USER_A_TOKEN, {
    returnOrigin: "https://beta.xmatrix.page",
    returnPath: "/app?view=team&space=new",
  });
  assert.equal(startRes.status, 200);
  const { url: authorizeUrl } = await startRes.json();
  const authParsed = new URL(authorizeUrl);
  assert.equal(authParsed.origin, "https://api.notion.com");
  assert.equal(authParsed.pathname, "/v1/oauth/authorize");
  assert.equal(authParsed.searchParams.get("client_id"), "notion-client-id");
  assert.equal(authParsed.searchParams.get("redirect_uri"), "https://hub.example/api/connectors/oauth/callback");
  assert.equal(authParsed.searchParams.get("owner"), "user");
  const state = authParsed.searchParams.get("state");
  assert.ok(state);

  // 2. Cross-flow isolation: notion_import state must NEVER validate as a Space connector OAuth state.
  assert.equal(await verifyOAuthState(BASE_ENV, state), undefined);
  assert.ok(await verifyNotionImportOAuthState(BASE_ENV, state));

  const crossConnectorRes = await postAuthedJson(app, HUB_ROUTES.connector_oauth_complete, USER_A_TOKEN, {
    state,
    code: "notion-auth-code-123",
  });
  assert.equal(crossConnectorRes.status, 400);

  // Conversely, a regular Space connector Notion state must be rejected by notion import OAuth complete.
  const notionClient = oauthClient(BASE_ENV, "notion");
  assert.ok(notionClient);
  const connectorUrl = await oauthAuthorizeUrl(notionClient, {
    spaceId: "space-1",
    userId: "user-no-spaces",
    redirectUri: "https://hub.example/api/connectors/oauth/callback",
  });
  const connectorState = new URL(connectorUrl).searchParams.get("state");
  assert.ok(connectorState);
  assert.equal(await verifyNotionImportOAuthState(BASE_ENV, connectorState), undefined);

  // 3. Cancellation on /api/connectors/oauth/callback redirects cleanly back without exchanging code or creating a Space.
  const cancelledRes = await app.request(
    `https://hub.example/api/connectors/oauth/callback?error=access_denied&state=${encodeURIComponent(state)}`,
    { method: "GET" },
    BASE_ENV,
  );
  assert.equal(cancelledRes.status, 302);
  assert.equal(
    cancelledRes.headers.get("location"),
    "https://beta.xmatrix.page/app?view=team&space=new&notionImport=cancelled",
  );

  // 4. Successful callback forwards to /connect/oauth with flow=notion-import.
  const callbackRes = await app.request(
    `https://hub.example/api/connectors/oauth/callback?code=notion-auth-code-123&state=${encodeURIComponent(state)}`,
    { method: "GET" },
    BASE_ENV,
  );
  assert.equal(callbackRes.status, 302);
  const handoff = new URL(callbackRes.headers.get("location"));
  assert.equal(handoff.origin, "https://beta.xmatrix.page");
  assert.equal(handoff.pathname, "/connect/oauth");
  assert.equal(handoff.searchParams.get("flow"), "notion-import");
  assert.equal(handoff.searchParams.get("code"), "notion-auth-code-123");
  assert.equal(handoff.searchParams.get("state"), state);

  // 5. Another signed-in human cannot complete user-a's OAuth flow.
  const wrongUserRes = await postAuthedJson(
    app,
    HUB_ROUTES.migrations_notion_oauth_complete,
    USER_B_TOKEN,
    { state, code: "notion-auth-code-123" },
    { ...BASE_ENV, XMATRIX_MOCK_AUTH_TOKEN: USER_B_TOKEN, XMATRIX_MOCK_AUTH_USER_ID: "user-other" },
  );
  assert.equal(wrongUserRes.status, 403);

  // 6. The same signed-in human completes OAuth and receives an encrypted user-bound importSession.
  const completeRes = await postAuthedJson(app, HUB_ROUTES.migrations_notion_oauth_complete, USER_A_TOKEN, {
    state,
    code: "notion-auth-code-123",
  });
  assert.equal(completeRes.status, 200);
  const completed = await completeRes.json();
  assert.equal(completed.cancelled, false);
  assert.equal(completed.workspaceName, "Acme Wiki");
  assert.equal(completed.workspaceId, "ws-notion-1");
  assert.equal(completed.redirect, "https://beta.xmatrix.page/app?view=team&space=new&notionImport=ready");
  assert.ok(completed.importSession.startsWith("nis1."));
  // Raw Notion access token must never appear in plaintext inside the opaque session token.
  assert.equal(completed.importSession.includes("ntn_secret_access_token"), false);

  const unsealed = await unsealNotionImportSession(BASE_ENV, completed.importSession, "user-no-spaces");
  assert.equal(unsealed.accessToken, "ntn_secret_access_token");
  assert.equal(unsealed.workspaceName, "Acme Wiki");

  // Wrong user, tampered token, or expired token are all rejected.
  await assert.rejects(() => unsealNotionImportSession(BASE_ENV, completed.importSession, "user-other"), /expired/iu);
  await assert.rejects(() => unsealNotionImportSession(BASE_ENV, `${completed.importSession}x`, "user-no-spaces"), /expired/iu);
  const oldSession = await sealNotionImportSession(BASE_ENV, {
    userId: "user-no-spaces",
    accessToken: "ntn_old",
    workspaceId: null,
    workspaceName: null,
    now: Date.now() - 3 * 60 * 60_000,
  });
  await assert.rejects(() => unsealNotionImportSession(BASE_ENV, oldSession, "user-no-spaces"), /expired/iu);
});

test("startNotionImportOAuth preserves desktop return handoff flag", async () => {
  const { url } = await startNotionImportOAuth(
    BASE_ENV,
    new Request("https://hub.example/api/migrations/notion/oauth/start"),
    { id: "user-1", email: "a@example.com", name: "Alice" },
    { desktop: true, returnPath: "/app?view=team&space=new" },
  );
  const state = new URL(url).searchParams.get("state");
  assert.ok(state);
  const verified = await verifyNotionImportOAuthState(BASE_ENV, state);
  assert.equal(verified?.desktop, true);
});
