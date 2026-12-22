import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { Hono } from "hono";
import { ControlError } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";

import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { appViewAddress } from "../../protocol/src/app-view-address.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";
import * as metering from "../src/usage-cost-metering.ts";
import * as githubAuthorization from "../src/github-connect-authorization.ts";
import * as oauth from "../src/connectors/oauth.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import * as oauthGrantFailure from "../src/connectors/oauth-grant-failure.ts";
import { gmailPollCallback } from "../src/connectors/gmail-poll-oauth.ts";
import { DISCORD_ACTIONS, verifyDiscord } from "../src/connectors/actions/discord.ts";
import { handleDiscordLifecycleDelivery } from "../src/connectors/discord-events.ts";
import { discordActionCapability, verifyDiscordNativeConnection } from "../src/connectors/discord-native.ts";
import { discordCompanyApp, discordGrantContext, validateDiscordGrant, verifyDiscordBot } from "../src/connectors/discord-oauth.ts";

const appId = "123456789012345678", guildId = "223456789012345678", userId = "323456789012345678", channelId = "423456789012345678";
const pair = generateKeyPairSync("ed25519");
const publicKey = pair.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
const oauthEnv = { CONNECTOR_DISCORD_CLIENT_ID: appId, CONNECTOR_DISCORD_CLIENT_SECRET: "fixture-client", CONNECTOR_DISCORD_BOT_TOKEN: "fixture-bot", HUB_URL: "https://hub.test", APP_URL: "https://xmatrix.test" };
const oauthRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-oauth.ts", import.meta.url));
const connectorsRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-connectors.ts", import.meta.url));

test("Discord Ed25519 lifecycle delivery, PING, Hono dispatch, and malformed event rejection", async () => {
  const now = Date.parse("2026-10-04T21:00:00Z");
  const env = { CONNECTOR_DISCORD_PUBLIC_KEY: publicKey };
  const envelope = (type = "APPLICATION_DEAUTHORIZED", data = { user: { id: userId, username: "private-profile" } }) =>
    ({ version: 1, application_id: appId, type: 1, event: { type, timestamp: "2026-10-04T20:59:00.123456", data } });
  const reqOf = (payload, opts = {}) => {
    const body = typeof payload === "string" ? payload : JSON.stringify(payload);
    const ts = opts.timestamp ?? String(now / 1000);
    const sig = opts.signature ?? sign(null, Buffer.from(ts + body), opts.privateKey ?? pair.privateKey).toString("hex");
    return new Request("https://hub.test/api/connectors/discord/events?spaceId=attacker", { method: "POST", headers: { "x-signature-ed25519": sig, "x-signature-timestamp": ts }, body: opts.body ?? body });
  };
  const calls = [];
  const deps = { app: () => ({ clientId: appId }), lifecycle: () => ({ receive: async (v) => { calls.push(v); } }) };
  const receive = (r, cfg = env) => handleDiscordLifecycleDelivery(cfg, r, deps, now);

  const ping = await receive(reqOf({ version: 1, application_id: appId, type: 0 }));
  assert.deepEqual([ping.status, await ping.text(), calls.length], [204, "", 0]);
  for (const opts of [{ body: JSON.stringify(envelope()) + " " }, { signature: "00".repeat(64) }, { timestamp: String(now / 1000 - 301) }, { timestamp: "1.759e9" }]) {
    assert.equal((await receive(reqOf(envelope(), opts))).status, 401);
  }
  assert.equal((await receive(reqOf(envelope()), {})).status, 404);

  const deauth = envelope();
  deauth.event.data.guild = { id: "423456789012345678" };
  assert.equal((await receive(reqOf(deauth))).status, 204);
  assert.equal(calls[0].userId, userId);
  assertNoSecretLeak(calls, ["private-profile", "423456"]);
  assert.equal((await receive(reqOf(envelope("APPLICATION_AUTHORIZED", { user: { id: userId }, guild: { id: guildId }, scopes: ["bot", "identify"] })))).status, 204);
  assert.equal(calls[1].guildId, guildId);

  for (const bad of [{ ...envelope(), version: 2 }, "{invalid", envelope("APPLICATION_DEAUTHORIZED", { user: { id: userId, bot: true } }), envelope("APPLICATION_AUTHORIZED", { user: { id: userId }, guild: { id: guildId }, scopes: ["bot", "identify", "email"] })]) {
    assert.equal((await receive(reqOf(bad))).status, 400);
  }
  for (const ignored of ["MESSAGE_CREATE", "ENTITLEMENT_CREATE"]) assert.equal((await receive(reqOf(envelope(ignored)))).status, 204);
  assert.equal((await receive(reqOf("x".repeat(256 * 1024 + 1)))).status, 413);

  // Hono route reaches Discord PING before generic ingress and sanitizes failures.
  const noop = () => {};
  let fail = false, generic = 0;
  const app = new Hono();
  connectorsRouteMod((n) => ({
    "@xmatrix/protocol": { HUB_ROUTES }, "./connectors/registry": { connectorProvider: () => undefined },
    "./connectors/event-ingress": { handleAppConnectorDelivery: async () => { generic++; return new Response(null, { status: 404 }); } },
    "./connectors/discord-events": { handleDiscordLifecycleDelivery: (e, r) => { if (fail) throw new Error("private-token"); return handleDiscordLifecycleDelivery(e, r, deps, now); } },
    "./index-routes-connector-approvals": { registerConnectorApprovalRoutes: noop }, "./index-routes-connector-call": { registerConnectorCallRoutes: noop },
    "./index-routes-browser-read": { registerBrowserReadRoutes: noop }, "./index-routes-gmail-notifications": { registerGmailNotificationRoutes: noop },
    "./index-routes-googlechat": { registerGoogleChatRoutes: noop }, "./index-routes-teams": { registerTeamsRoutes: noop },
    "./index-routes-feishu": { registerFeishuRoutes: noop }, "./index-routes-telegram": { registerTelegramRoutes: noop },
    "./index-routes-wecom": { registerWeComRoutes: noop }, "./index-routes-dingtalk": { registerDingTalkRoutes: noop },
  })[n] ?? {}).registerConnectorRoutes(app);
  assert.equal((await app.fetch(reqOf({ version: 1, application_id: appId, type: 0 }), env)).status, 204);
  assert.equal((await app.fetch(new Request("https://hub.test/api/connectors/discord/events", { method: "POST", body: "{}" }), env)).status, 401);
  assert.equal(generic, 0);
  fail = true;
  const errRes = await app.fetch(reqOf({ version: 1, application_id: appId, type: 0 }), env);
  assert.equal(errRes.status, 503);
  assertNoSecretLeak(await errRes.text(), ["private-token"]);
});

test("Discord OAuth guild install, token exchange/refresh, bot verification, and connect routes", async () => {
  const snapshot = { connectionVersion: 3, credentialVersion: 2, connectionGeneration: "gen" };
  const client = oauth.oauthClient(oauthEnv, "discord");
  const redirectUri = "https://hub.test/api/connectors/oauth/callback";
  const tok = (extra = {}) => ({ access_token: "fixture-access", refresh_token: "fixture-refresh", token_type: "Bearer", expires_in: 604800, scope: "bot identify", guild: { id: guildId, name: "unpersisted" }, ...extra });
  const authMe = (extra = {}) => ({ application: { id: appId }, user: { id: userId, username: "not-stored" }, scopes: ["bot", "identify"], expires: new Date(Date.now() + 3600_000).toISOString(), ...extra });
  const stubForm = (res) => stubFetchResponses(res, { decodeBody: (b) => b instanceof URLSearchParams ? Object.fromEntries(b) : undefined });

  assert.equal(discordCompanyApp({}), undefined);
  assert.throws(() => oauth.oauthClient({ CONNECTOR_DISCORD_CLIENT_ID: appId, CONNECTOR_DISCORD_CLIENT_SECRET: "x" }, "discord"), /not configured/u);
  const authUrl = new URL(await oauth.oauthAuthorizeUrl(client, { spaceId: "selected", userId: "admin", redirectUri, connectionSnapshot: snapshot }));
  assert.deepEqual([authUrl.searchParams.get("scope"), authUrl.searchParams.get("permissions"), authUrl.searchParams.get("integration_type")], ["bot identify", "3072", "0"]);
  const state = authUrl.searchParams.get("state");
  assert.deepEqual((await oauth.verifyOAuthState(oauthEnv, state)).connectionSnapshot, snapshot);

  const p1 = stubForm([{ body: tok() }, { body: authMe() }]);
  try {
    const exchanged = await oauth.exchangeOAuthGrant(client, "code", redirectUri, state);
    assert.deepEqual([exchanged.fields.oauthGuildId, exchanged.fields.oauthUserId, exchanged.fields.botToken], [guildId, userId, null]);
    assertNoSecretLeak(exchanged, ["fixture-bot", "unpersisted"]);
  } finally { p1.restore(); }

  assert.throws(() => validateDiscordGrant(tok({ scope: "bot identify email" })), /server installation/u);
  await assert.rejects(discordGrantContext(appId, tok({ guild: {} })), /server installation/u);
  const p2 = stubForm([{ body: tok({ guild: undefined }) }, { body: authMe() }]);
  try {
    const refreshed = await oauth.refreshOAuthFields(oauthEnv, "discord", { oauthToken: "old", oauthRefreshToken: "old-r", oauthExpiresAt: String(Date.now() + 1000), oauthClientId: appId, oauthGuildId: guildId, oauthUserId: userId, oauthScopes: "bot identify" });
    assert.equal(refreshed.oauthRefreshToken, "fixture-refresh");
  } finally { p2.restore(); }

  const pBot = stubForm([{ body: { id: appId, bot_public: true, bot_require_code_grant: true } }, { body: { id: guildId } }]);
  try { await verifyDiscordBot(discordCompanyApp(oauthEnv), guildId); } finally { pBot.restore(); }
  const pBadBot = stubForm([{ body: { id: appId, bot_public: true, bot_require_code_grant: false } }]);
  try { await assert.rejects(verifyDiscordBot(discordCompanyApp(oauthEnv), guildId), /company bot/u); } finally { pBadBot.restore(); }

  // Connect routes: Human admin start, callback snapshot match, different-user refusal.
  const calls = [], rState = { agent: false, denied: false, version: 3, generation: "gen", signedIn: "human-admin", failSave: false };
  const repo = { authorizeAdmin: async () => { calls.push("admin"); if (rState.denied) throw Object.assign(new Error("denied"), { status: 404 }); },
    installationSnapshot: async () => ({ connectionVersion: rState.version, credentialVersion: 2, connectionGeneration: rState.generation }),
    put: async (i) => { calls.push(["put", i]); if (rState.failSave) throw Object.assign(new Error("conflict"), { status: 409 }); return {}; } };
  const imports = { "./connectors/gmail-poll-oauth": { gmailPollCallback }, "./notion-migration-oauth": { verifyNotionImportOAuthState: async () => undefined, notionImportReturnUrl: () => "https://xmatrix.test/app" },
    "./github-connect-authorization": githubAuthorization, "./connectors/sentry-installation": { sentryInstallationClient: () => undefined }, "./connectors/googlechat-native": { googleChatNativeApp: () => undefined },
    "./connectors/oauth": oauth, "./connectors/http": { ProviderRequestError }, "./connectors/oauth-grant-failure": oauthGrantFailure, "./usage-cost-metering": metering,
    "./app-connectors": { getAppConnectorProvider: (id) => APP_CONNECTOR_PROVIDER_MANIFESTS.find((m) => m.id === id) },
    "./app-connection-check": { checkAppConnection: async () => { calls.push("check"); return { ok: true }; } },
    "./deployment-origins": { appOrigin: () => "https://xmatrix.test" }, "./connectors/vercel-api": { vercelCompletionUrl: () => undefined },
    "./connectors/credentials": { connectorCredentialRepository: () => repo, mintConnectorSecret: () => "x", INGRESS_KEY_FIELD: "ingressKey" },
    "@xmatrix/protocol": { HUB_ROUTES, appViewAddress }, "@xmatrix/db": { ControlError },
    "./apps": { getAppConnection: async () => ({ connection: {} }), upsertAppConnection: async () => ({}) },
    "./index-shared": { requireAuth: async () => ({ agentRun: rState.agent }), requireHumanAuth: () => ({ id: rState.signedIn }), connectorHubOrigin: () => "https://hub.test", jsonErrors: async (c, r) => { try { return await r(); } catch (e) { return c.json({ error: e.message }, e.status ?? 500); } } } };
  const app = new Hono();
  oauthRouteMod((n) => imports[n]).registerConnectorOAuthRoutes(app);
  rState.agent = true; assert.equal((await app.request("/api/spaces/chosen-space/app-connections/discord/oauth/start", { method: "POST" }, oauthEnv)).status, 403);
  rState.agent = false;
  const started = await app.request("/api/spaces/chosen-space/app-connections/discord/oauth/start", { method: "POST" }, oauthEnv);
  const oauthState = new URL((await started.json()).url).searchParams.get("state");
  const complete = async () => {
    const redir = await app.request(`/api/connectors/oauth/callback?state=${encodeURIComponent(oauthState)}&code=c&guild_id=999`, {}, oauthEnv);
    const handoff = new URL(redir.headers.get("location"));
    return app.request(HUB_ROUTES.connector_oauth_complete, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(handoff.searchParams)) }, oauthEnv);
  };
  rState.signedIn = "someone-else"; assert.equal((await complete()).status, 403);
  rState.signedIn = "human-admin";
  const pCb = stubFetchResponses([{ body: tok() }, { body: authMe() }]);
  try {
    const done = await complete();
    assert.match((await done.json()).redirect, /oauth=connected/u);
    assert.equal(calls.find((c) => Array.isArray(c) && c[0] === "put")[1].fields.oauthGuildId, guildId);
  } finally { pCb.restore(); }
});

test("Discord native action capability enforces snapshot, policy, guild scope, and no retry on write error", async () => {
  const makeNative = () => {
    const calls = [], state = { allowed: true, changed: false, changeAt: "", manual: false, crossGuild: false, channelType: 0, failWrite: false };
    const values = { oauthToken: "a", oauthRefreshToken: "r", oauthExpiresAt: String(Date.now() + 3600_000), oauthClientId: appId, oauthGuildId: guildId, oauthUserId: userId, oauthScopes: "bot identify" };
    const deps = {
      app: () => ({ clientId: appId, clientSecret: "s", botToken: "private-bot" }),
      credentials: () => ({ resolve: async (i) => ({ connectionId: "space:discord", spaceId: i.spaceId, providerId: "discord", status: "configured", version: 2, connectionVersion: state.changed ? 5 : 4, connectionGeneration: "gen", values: state.manual ? { botToken: "own-bot" } : values }) }),
      refresh: async () => { calls.push("refresh"); if (state.changeAt === "refresh") state.changed = true; },
      authorization: async () => { calls.push("auth"); }, verifyBot: async () => { calls.push("membership"); if (state.changeAt === "membership") state.changed = true; },
      json: async (path, token, body) => { calls.push(body ? "post" : "channel"); if (!body) return { id: channelId, guild_id: state.crossGuild ? "523456789012345678" : guildId, type: state.channelType }; if (state.failWrite) throw new Error("timeout"); assert.deepEqual(body.allowed_mentions, { parse: [], replied_user: false }); return { id: "623456789012345678", channel_id: channelId }; },
    };
    const authorize = async () => { calls.push("policy"); if (!state.allowed) throw new Error("denied"); };
    return { calls, state, cap: () => discordActionCapability({}, "space", authorize, deps), check: () => verifyDiscordNativeConnection({}, "space", deps) };
  };
  const ok = makeNative();
  await (await ok.cap()).postMessage(channelId, "hello @everyone");
  assert.equal(ok.calls.filter((c) => c === "post").length, 1);
  assert.equal(await ok.check(), true);
  for (const mode of ["allowed", "crossGuild", "channelType", "changeAt"]) {
    const bad = makeNative();
    if (mode === "allowed") bad.state.allowed = false;
    else if (mode === "crossGuild") bad.state.crossGuild = true;
    else if (mode === "channelType") bad.state.channelType = 1;
    else bad.state.changeAt = "membership";
    await assert.rejects(async () => (await bad.cap()).postMessage(channelId, "no"));
    assert.equal(bad.calls.includes("post"), false);
  }
  const fail = makeNative(); fail.state.failWrite = true;
  await assert.rejects((await fail.cap()).postMessage(channelId, "once"), /timeout/u);
  assert.equal(fail.calls.filter((c) => c === "post").length, 1);
  await assert.rejects(DISCORD_ACTIONS.post.execute({ credentials: { oauthToken: "user" } }, { channel: channelId, text: "no" }), /Reconnect/u);
  const pLeg = stubFetchResponses([{ body: { id: "623456789012345678" } }, { body: { id: appId, bot: true } }]);
  try { await DISCORD_ACTIONS.post.execute({ credentials: { botToken: "own-bot" } }, { channel: channelId, text: "one" }); await verifyDiscord({ botToken: "own-bot" }); } finally { pLeg.restore(); }
});
