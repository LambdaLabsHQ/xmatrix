import assert from "node:assert/strict";
import { createCipheriv, createHash } from "node:crypto";
import test, { describe } from "node:test";
import { Hono } from "hono";
import { DatabaseCommitUnknownError, DINGTALK_CORP, DINGTALK_MEMBER, dingtalkRecipientRef, PostgresDingTalkInboundInboxRepository, PostgresMessageRepository } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";

import { DINGTALK_ACTIONS } from "../src/connectors/actions/chat-webhooks.ts";
import { decryptCallbackEnvelope } from "../src/connectors/aes-callback-envelope.ts";
import { dingtalkAuthorizedAgent, dingtalkCompanyApi } from "../src/connectors/dingtalk-company-api.ts";
import { createDingTalkPrimaryInboundEffects } from "../src/connectors/dingtalk-inbound-effects.ts";
import { dingtalkActionCapability, dingtalkNativeCompany, verifyDingTalkNativeConnection } from "../src/connectors/dingtalk-native.ts";
import { DINGTALK_AUTH_CODE } from "../src/connectors/dingtalk-native-admin.ts";
import { DINGTALK_SUITE_DEPENDENCIES, dingtalkFlatJson, dingtalkNativeSuite, handleDingTalkSuiteCallback, verifyDingTalkSuiteCallback } from "../src/connectors/dingtalk-suite.ts";
import { dingtalkStructuredJson, parseDingTalkSyncHTTP, verifyDingTalkSyncHTTP } from "../src/connectors/dingtalk-synchttp.ts";
import { DINGTALK_SYNC_DEPENDENCIES, handleDingTalkSyncHTTP } from "../src/connectors/dingtalk-synchttp-ingress.ts";
import { record } from "../src/connectors/event-format.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { postgresProductMessage } from "../src/postgres-message-authority.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";

const integration = process.env.XMATRIX_TEST_POSTGRES_URL ? test : test.skip;
const installRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-dingtalk.ts", import.meta.url));

function aesEncrypt(key, message, owner, validPadding = true) {
  const body = Buffer.from(message), size = Buffer.alloc(4);
  size.writeUInt32BE(body.length);
  const content = Buffer.concat([Buffer.alloc(16, 7), size, body, Buffer.from(owner)]);
  const pad = 32 - (content.length % 32);
  const bytes = Buffer.concat([content, Buffer.alloc(pad, pad)]);
  if (!validPadding) bytes[bytes.length - 1] = 0;
  const cipher = createCipheriv("aes-256-cbc", key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(bytes), cipher.final()]).toString("base64");
}

function signCallback(token, timestamp, nonce, encrypt) {
  return createHash("sha1").update([token, timestamp, nonce, encrypt].sort().join(""), "utf8").digest("hex");
}

/* --- DingTalk Company API, Deadlines, Native Admin Proof & Demotion --- */

const suite = { suiteKey: "suitePublicFixture", suiteSecret: "private_fixture_secret", ticket: "private_fixture_ticket" };
const grant = { corpId: "dingFixtureCompany", appId: 2457, agentId: 9087, nativeAdminId: "NativeAdminFixture", members: ["MemberCase"] };

function companyFixture(overrides = {}, readSuite = async () => suite, onRequest = async () => {}) {
  const calls = [];
  const native = {
    suiteAccessToken: { accessToken: "private_suite_token", expireIn: 7200 },
    corpAccessToken: { accessToken: "private_corp_token", expireIn: 7200 },
    authInfo: { authAppInfo: { agentList: [{ appId: grant.appId, agentId: grant.agentId, adminList: ["NotAVisibleMember"] }] }, authCorpInfo: { corpName: "Company" } },
    personal: { accessToken: "private_personal_token", expireIn: 7200, corpId: grant.corpId, refreshToken: "must_not_persist" },
    own: { unionId: "OwnUnionFixture", mobile: "must_not_leak" },
    mapped: { errcode: 0, result: { userid: grant.nativeAdminId, contact_type: 0 } },
    admins: { errcode: 0, result: [{ userid: grant.nativeAdminId, sys_level: 1 }] },
    adminAccess: { result: true },
    scopes: { errcode: 0, auth_org_scopes: { authed_user: grant.members, authed_dept: [] }, auth_user_field: ["userid", "name"] },
    user: { errcode: 0, result: { userid: "MemberCase", active: true, name: "Selected member", mobile: "must_not_leak" } },
    send: { errcode: 0, task_id: 3978 },
    ...overrides,
  };
  const api = dingtalkCompanyApi(readSuite, async (url, options) => {
    const parsed = new URL(url);
    const key = parsed.pathname.endsWith("suiteAccessToken") ? "suiteAccessToken"
      : parsed.pathname.endsWith("corpAccessToken") ? "corpAccessToken"
      : parsed.pathname.endsWith("userAccessToken") ? "personal"
      : parsed.pathname.endsWith("users/me") ? "own"
      : parsed.pathname.endsWith("getbyunionid") ? "mapped"
      : parsed.pathname.endsWith("listadmin") ? "admins"
      : parsed.pathname.endsWith("adminAccess") ? "adminAccess"
      : parsed.pathname.endsWith("authInfo") ? "authInfo"
      : parsed.pathname.endsWith("scopes") ? "scopes"
      : parsed.pathname.endsWith("user/get") ? "user" : "send";
    calls.push({ url: parsed, options, key });
    await onRequest(key, options);
    if (native[key] instanceof Error) throw native[key];
    return native[key];
  });
  return { api, calls };
}

test("DingTalk company API: establish, native admin proof, demotion, readMember, sendTemplate, and deadlines", async (t) => {
  let latestSuite = { ...suite };
  const { api, calls } = companyFixture({}, async () => ({ ...latestSuite }));
  const established = await api.establish(grant.corpId, grant.appId, grant.members, async () => {}, grant.agentId, "one_use_code");
  assert.deepEqual(established, grant);
  assert.equal(calls[2].options.headers["x-acs-dingtalk-access-token"], "private_suite_token");
  assertNoSecretLeak(established, ["Union", "token"]);

  // Suite ticket rotation uses latest credentials on next check.
  latestSuite = { ...suite, ticket: "rotated_private_ticket" };
  await api.check(grant, async () => {});
  assert.equal(calls.filter((c) => c.key === "corpAccessToken").at(-1).options.json.suiteTicket, "rotated_private_ticket");

  // Native admin proof rejections & demotion block check/read/send before contact reads.
  for (const bad of [
    { personal: { accessToken: "t", expireIn: 7200, corpId: "dingOther" } }, { own: { openId: "not_union" } },
    { mapped: { errcode: 0, result: { userid: grant.nativeAdminId, contact_type: 1 } } },
    { admins: { errcode: 0, result: [{ userid: "Other", sys_level: 1 }] } }, { adminAccess: { result: false } },
  ]) {
    const f = companyFixture(bad);
    await assert.rejects(f.api.establish(grant.corpId, grant.appId, grant.members, async () => {}, grant.agentId, "code"), { status: 403 });
    assert.equal(f.calls.filter((c) => ["scopes", "user", "send"].includes(c.key)).length, 0);
  }
  for (const method of ["check", "readMember", "sendTemplate"]) {
    const f = companyFixture({ admins: { errcode: 0, result: [] } });
    await assert.rejects(method === "check" ? f.api.check(grant, async () => {}) : method === "readMember" ? f.api.readMember(grant, "MemberCase", async () => {}) : f.api.sendTemplate(grant, "MemberCase", "hi", { id: "t", textField: "content" }, async () => {}), { status: 403 });
  }
  for (const bad of [{ auth_info: { agent: [{ agentid: 9087, appid: 2457 }] } }, { authAppInfo: { agentList: [{ appId: 2457, agentId: "9087" }] } }]) {
    assert.throws(() => dingtalkAuthorizedAgent(bad, 2457), { status: 502 });
  }

  // readMember + sendTemplate authority fencing & no retry on error.
  let guard = 0;
  assert.deepEqual(await api.readMember(grant, "MemberCase", async () => { guard++; }), { memberId: "MemberCase", name: "Selected member", active: true });
  const sent = await api.sendTemplate(grant, "MemberCase", "status", { id: "tpl", textField: "content" }, async () => { guard++; });
  assert.ok(guard >= 4 && sent.taskId === 3978);
  await assert.rejects(api.sendTemplate(grant, "@ALL", "text", { id: "tpl", textField: "content" }, async () => {}), { status: 400 });
  const failSend = companyFixture({ send: new Error("secret provider error") });
  await assert.rejects(failSend.api.sendTemplate(grant, "MemberCase", "text", { id: "tpl", textField: "content" }, async () => {}), (e) => e.status === 502 && !e.message.includes("secret"));
  assert.equal(failSend.calls.filter((c) => c.key === "send").length, 1);

  // Bounded deadlines for stalled authority, shared read/send budget, and aborted send.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let release;
  const stalled = new Promise((r) => { release = r; });
  const stallFix = companyFixture({}, async () => suite, async (key) => { if (key === "send") await stalled; });
  const pendingSend = stallFix.api.sendTemplate(grant, "MemberCase", "text", { id: "tpl", textField: "content" }, async () => {});
  const rej = assert.rejects(pendingSend, { status: 502 });
  await new Promise(setImmediate);
  t.mock.timers.tick(45_000);
  await rej;
  assert.ok(stallFix.calls.at(-1).options.signal.aborted);
  release();
});

/* --- Suite Callback, SyncHTTP Parser & Hono Ingress --- */

test("DingTalk suite callbacks, SyncHTTP parser, and signed Hono ingress", async () => {
  // Official Python SDK check_url vector
  assert.equal(verifyDingTalkSuiteCallback({ app: { suiteKey: "ding6ccabc44d2c8d38b" }, token: "mryue", aesKey: "Yue0EfdN5900c1ce5cf6A152c63DDe1808a60c5ecd7" },
    "https://hub.invalid?signature=03044561471240d4a14bb09372dfcfd4fd0e40cb&timestamp=1608001896814&nonce=WL4PK6yA",
    "0vJiX6vliEpwG3U45CtXqi+m8PXbQRARJ8p8BbDuD1EMTDf0jKpQ79QS93qEk7XHpP6u+oTTrd15NRPvNvmBKyDCYxxOK+HZeKju4yhELOFchzNukR+t8SB/qk4ROMu3", 1608001896814), '{"EventType":"check_url"}');

  const key = Buffer.alloc(32, 8), suiteKey = "suitePublicFixture";
  const cfg = { protocol: "suite-ticket", delivery: "sync-http", suiteId: "1234567", developerCorpId: "dingDeveloperFixture", appId: 34576, templateId: "ApprovedFixture", templateField: "text" };
  const env = { CONNECTOR_DINGTALK_COMPANY_CONFIG: JSON.stringify(cfg), CONNECTOR_DINGTALK_SUITE_KEY: suiteKey, CONNECTOR_DINGTALK_SUITE_SECRET: "pub_secret", CONNECTOR_DINGTALK_CALLBACK_TOKEN: "PublicToken", CONNECTOR_DINGTALK_ENCODING_AES_KEY: key.toString("base64").slice(0, -1) };
  const nativeSuite = await dingtalkNativeSuite(env);
  const nativeCo = await dingtalkNativeCompany(env);
  assert.equal(decryptCallbackEnvelope(nativeSuite.aesKey, suiteKey, aesEncrypt(key, "你好", suiteKey)), "你好");
  assert.throws(() => dingtalkFlatJson('{"SuiteKey":"a","SuiteKey":"b"}'), { status: 401 });
  assert.equal(Object.getPrototypeOf(dingtalkStructuredJson('{"__proto__":{"grant":true}}')), null);
  for (const bad of ['{"EventType":"x","EventType":"y"}', '{"n":9007199254740993}', '{"a":[1,]}']) assert.throws(() => dingtalkStructuredJson(bad));

  // Suite callback: check_url, ticket persistence, bad signature/owner/padding/unsupported event.
  const tickets = [];
  const suiteDeps = { ...DINGTALK_SUITE_DEPENDENCIES, repository: () => ({ acceptTicket: async (i) => { tickets.push(i); } }) };
  const postSuite = (payload, opts = {}) => {
    const enc = opts.encrypt ?? aesEncrypt(key, JSON.stringify(payload), opts.owner ?? suiteKey, opts.pad ?? true);
    const ts = opts.ts ?? String(Math.floor(Date.now() / 1000)), nonce = "n1";
    const sig = opts.sig ?? signCallback(nativeSuite.token, ts, nonce, enc);
    return handleDingTalkSuiteCallback(env, new Request(`https://hub.invalid/suite?${new URLSearchParams({ signature: sig, timestamp: ts, nonce })}`, { method: "POST", body: JSON.stringify({ encrypt: enc }) }), suiteDeps);
  };
  const checkRes = await postSuite({ EventType: "check_url" });
  assert.equal(checkRes.status, 200);
  const checkBody = await checkRes.json();
  assert.equal(verifyDingTalkSuiteCallback(nativeSuite, `https://hub.invalid?${new URLSearchParams({ msg_signature: checkBody.msg_signature, timeStamp: checkBody.timeStamp, nonce: checkBody.nonce })}`, checkBody.encrypt), "success");
  assert.equal((await postSuite({ SuiteKey: suiteKey, EventType: "suite_ticket ", TimeStamp: Math.floor(Date.now() / 1000), SuiteTicket: "priv_t" })).status, 200);
  assert.equal(tickets.length, 1);
  assert.equal((await postSuite({ EventType: "check_url" }, { sig: "0".repeat(40) })).status, 401);
  assert.equal((await postSuite({ EventType: "check_url" }, { owner: "other" })).status, 401);
  assert.equal((await postSuite({ EventType: "check_url" }, { pad: false })).status, 401);
  assert.equal((await postSuite({ SuiteKey: suiteKey, EventType: "tmp_auth_code", TimeStamp: Math.floor(Date.now() / 1000), SuiteTicket: "t" })).status, 503);

  // SyncHTTP parser + Hono ingress commit ordering + challenges + lifecycle retirements.
  const now = Date.now();
  const binding = { suiteId: cfg.suiteId, developerCorpId: cfg.developerCorpId };
  const makeRow = (kind, body, extra = {}) => ({ id: 7845, biz_type: kind, biz_id: kind === 7 ? "34576" : "1234567", corp_id: kind === 2 ? cfg.developerCorpId : "dingCompanyFixture", subscribe_id: "1234567_0", gmt_modified: now, biz_data: JSON.stringify(body), ...extra });
  const scopeRow = makeRow(7, { syncAction: "org_micro_app_scope_update", agentId: 987654, eventId: "e1", syncSeq: "s", userVisibleScopes: '["MemberCase"]', deptVisibleScopes: '["1"]' });
  const parsedSync = parseDingTalkSyncHTTP(JSON.stringify({ EventType: "SYNC_HTTP_PUSH_HIGH", bizData: [scopeRow] }), binding, now);
  assert.deepEqual([parsedSync[0].kind, parsedSync[0].scope.users], ["visibility", ["MemberCase"]]);
  const encSync = aesEncrypt(key, JSON.stringify({ EventType: "SYNC_HTTP_PUSH_HIGH", bizData: [scopeRow] }), suiteKey);
  assert.equal(verifyDingTalkSyncHTTP(nativeCo, `https://hub.invalid?${new URLSearchParams({ timestamp: String(now), nonce: "n", signature: signCallback(nativeCo.token, String(now), "n", encSync) })}`, encSync, binding, now)[0].scope.users[0], "MemberCase");

  const ingressCalls = [];
  const syncDeps = { ...DINGTALK_SYNC_DEPENDENCIES, native: async () => nativeCo, visibility: () => ({ accept: async (i) => ingressCalls.push(["vis", i]) }), companies: () => ({ retire: async (i) => ingressCalls.push(["retire", i]) }), tickets: () => ({ acceptTicket: async (i) => ingressCalls.push(["ticket", i]) }) };
  const app = new Hono();
  app.post("/api/connectors/dingtalk/events", (c) => handleDingTalkSyncHTTP(env, c.req.raw, syncDeps));
  const postSync = (payload) => {
    const enc = aesEncrypt(key, JSON.stringify(Array.isArray(payload) ? { EventType: "SYNC_HTTP_PUSH_HIGH", bizData: payload } : payload), suiteKey);
    const ts = String(Date.now()), nonce = "n";
    return app.request(new Request(`https://hub.invalid/api/connectors/dingtalk/events?${new URLSearchParams({ timestamp: ts, nonce, signature: signCallback(nativeCo.token, ts, nonce, enc) })}`, { method: "POST", body: JSON.stringify({ encrypt: enc }) }));
  };
  assert.equal(decryptCallbackEnvelope(nativeCo.aesKey, suiteKey, (await (await postSync([scopeRow])).json()).encrypt), "success");
  assert.equal((await postSync([makeRow(2, { syncAction: "suite_ticket", suiteTicket: "t" })])).status, 200);
  assert.equal((await postSync([makeRow(4, { syncAction: "org_suite_relieve" })])).status, 200);
  assert.equal(decryptCallbackEnvelope(nativeCo.aesKey, suiteKey, (await (await postSync({ EventType: "check_create_suite_url", TestSuiteKey: suiteKey, Random: "rnd" })).json()).encrypt), "rnd");
  assert.equal((await postSync({ EventType: "check_url", SuiteKey: "wrong" })).status, 401);
  assert.deepEqual(ingressCalls.map((c) => c[0]), ["vis", "ticket", "retire"]);
});

/* --- Install Routes & Native Capability --- */

test("DingTalk install routes & native capability enforce Human admin, one-use state, recipient binding, and no robot fallback", async () => {
  const stateVal = "a".repeat(64);
  const instGrant = { corpId: "dingCompanyFixture", appId: 34576, agentId: 987654, members: ["MemberCase"], nativeAdminId: "NativeAdmin" };
  const rState = { agent: false, denied: false, spent: false, failCheck: false }, rCalls = [];
  const deps = {
    native: async () => ({ app: { suiteKey: "suiteFixture" }, appId: instGrant.appId }),
    installs: () => ({ begin: async (i) => { rCalls.push(["begin", i]); return { state: stateVal }; }, take: async () => { rCalls.push(["take"]); if (rState.spent) throw new ProviderRequestError(409, "replay"); rState.spent = true; },
      taken: async () => ({ spaceId: "original", grant: instGrant, scopeVersion: 1 }), prepared: async () => ({ spaceId: "original", grant: instGrant, scopeVersion: 1 }), verify: async () => rCalls.push(["verify"]), confirm: async () => rCalls.push(["confirm"]) }),
    credentials: () => ({ readGenerated: async () => { if (rState.denied) throw new ProviderRequestError(404, "private-owner"); } }),
    companies: () => ({ resolve: async () => instGrant }),
    client: () => ({ establish: async () => { rCalls.push(["establish"]); return instGrant; }, check: async () => { if (rState.failCheck) throw new ProviderRequestError(403, "fail"); } }),
  };
  const imports = { "@xmatrix/protocol": { HUB_ROUTES }, "@xmatrix/db": { DINGTALK_CORP, DINGTALK_MEMBER, dingtalkRecipientRef: async () => `member-${"b".repeat(64)}` },
    "./index-shared": { requireAuth: async () => ({ agentRun: rState.agent }), requireHumanAuth: () => ({ id: "owner" }), readBoundedRequestBody: async (req, max) => { const b = new Uint8Array(await req.arrayBuffer()); return b.length <= max ? b : undefined; } },
    "./apps": { upsertAppConnection: async () => ({}) }, "./connectors/credentials": {}, "./connectors/dingtalk-native": {}, "./connectors/dingtalk-native-admin": { DINGTALK_AUTH_CODE }, "./connectors/dingtalk-synchttp": { dingtalkStructuredJson }, "./connectors/http": { ProviderRequestError }, "./connectors/event-format": { record } };
  const app = new Hono();
  installRouteMod((n) => imports[n]).registerDingTalkRoutes(app, deps);
  const req = (m, b, p = HUB_ROUTES.space_app_connection_dingtalk_install("original")) => app.request(p, { method: m, ...(m === "GET" ? {} : { body: typeof b === "string" ? b : JSON.stringify(b) }) }, { APP_URL: "https://xmatrix.example.test" });

  rState.agent = true; assert.equal((await req("POST", {})).status, 403);
  rState.agent = false;
  const start = await req("POST", { corpId: instGrant.corpId, members: instGrant.members });
  assert.equal(new URL((await start.json()).url).origin, "https://login.dingtalk.com");
  const prep = await req("POST", { state: stateVal, authCode: "code" }, HUB_ROUTES.connector_dingtalk_install_prepare);
  assert.equal(prep.status, 200);
  assert.equal("nativeAdminId" in (await prep.json()), false);
  assert.equal((await req("POST", { state: stateVal, authCode: "code" }, HUB_ROUTES.connector_dingtalk_install_prepare)).status, 409);
  assert.equal((await req("PUT", { state: stateVal, confirmed: true })).status, 200);
  assert.equal((await req("POST", { corpId: instGrant.corpId, members: ["@ALL"] })).status, 400);

  // Native capability recipient binding + no manual robot fallback.
  const nState = { current: true, allowed: true, manual: false };
  const installation = { ...instGrant, spaceId: "original", connectionId: "original:dingtalk", appIdentity: `dingtalk|suiteFixture|${"a".repeat(64)}`, companyDigest: "b".repeat(64), connectionGeneration: "birth", grantGeneration: crypto.randomUUID(), actorUserId: "owner" };
  const nDeps = {
    native: async () => ({ app: { suiteKey: "suiteFixture" }, appId: 34576, template: { id: "approved", textField: "text" } }),
    companies: () => ({ resolve: async () => installation, current: async () => nState.current }),
    credentials: () => ({ resolve: async () => nState.manual ? {} : null }),
    client: () => ({ check: async (_g, cur) => { await cur(); }, readMember: async (_g, r, cur) => { await cur(); return { memberId: r, name: "Min", active: true }; }, sendTemplate: async (_g, r, t, _tpl, cur) => { await cur(); return { taskId: 123, summary: "not confirmed" }; } }),
  };
  const cap = await dingtalkActionCapability({}, "original", async () => { if (!nState.allowed) throw Object.assign(new Error("Denied"), { status: 403 }); }, nDeps);
  const recipient = await dingtalkRecipientRef(installation, "MemberCase");
  await assert.rejects(cap.sendMessage(await dingtalkRecipientRef({ ...installation, spaceId: "other" }, "MemberCase"), "hi"), (e) => e.status === 403);
  assert.equal((await cap.sendMessage(recipient, "hi")).taskId, 123);
  assert.equal(await verifyDingTalkNativeConnection({}, "original", nDeps), true);
  nState.manual = true; assert.equal(await verifyDingTalkNativeConnection({}, "original", nDeps), false);
  await assert.rejects(DINGTALK_ACTIONS.send.execute({ credentials: { accessToken: "robot" } }, { recipient, text: "hi" }), (e) => e.status === 409);
});

/* --- PostgreSQL Inbound Effects (integration) --- */

function afterAppendCommit(database, after) {
  return { cacheMode: "disabled", openSession: () => afterAppendCommit(database.openSession(), after), close: () => database.close?.(), health: (c) => database.health(c),
    async transaction(context, run) { const res = await database.transaction(context, run); if (context.operation === "message.append" && context.placement) await after(); return res; } };
}

describe("connector dingtalk effects", { concurrency: 2 }, () => {
  integration("DingTalk closed primary adapter uses real Hub codec, readable append and stable commit-unknown recovery", async () => {
    const { effectFixture } = await import("../../db/test/dingtalk-effects.fixture.mjs");
    await effectFixture(async (f) => {
      let unknown = true;
      const database = afterAppendCommit(f.database, async () => { if (unknown) { unknown = false; throw new DatabaseCommitUnknownError("08006"); } });
      const effects = createDingTalkPrimaryInboundEffects({ env: { RELAY_POSTGRES_SHARD_ID: "shard-0" }, app: f.app, repository: f.inbox, database, verifyNative: async () => {} });
      const current = await f.current(f.job), fence = { signal: new AbortController().signal, current: async () => !!await f.inbox.current(f.request({ job: f.job })) };
      const event = { eventId: current.eventId, sourceRef: current.sourceRef, feature: "message.received", summary: "DingTalk text message", body: current.candidate.text };
      await effects.verifyNative(current, fence.signal);
      await effects.append({ job: f.job, event }, fence);
      await effects.append({ job: f.job, event }, fence);
      const history = await new PostgresMessageRepository(f.database).history({ requestId: crypto.randomUUID(), spaceId: f.spaceId, channelId: f.channelId, principal: { kind: "user", id: "target" }, limit: 10 });
      assert.equal(history.messages.length, 1);
      assert.equal(postgresProductMessage(history.messages[0]).body, current.candidate.text);
    }, { PostgresDingTalkInboundInboxRepository });
  });

  integration("DingTalk commit-unknown recovery refuses retired source while preserving the earlier actual commit", async () => {
    const { effectFixture } = await import("../../db/test/dingtalk-effects.fixture.mjs");
    await effectFixture(async (f) => {
      let lost = false;
      const database = afterAppendCommit(f.database, async () => { if (!lost) { lost = true; await f.companies.retire(f.request({ eventTime: await f.time(), corpId: f.selection.corpId, appId: f.selection.appId })); throw new DatabaseCommitUnknownError("08006"); } });
      const effects = createDingTalkPrimaryInboundEffects({ env: { RELAY_POSTGRES_SHARD_ID: "shard-0" }, app: f.app, repository: f.inbox, database, verifyNative: async () => {} });
      const current = await f.current(f.job), event = { eventId: current.eventId, sourceRef: current.sourceRef, feature: "message.received", summary: "DingTalk text message", body: current.candidate.text };
      await assert.rejects(effects.append({ job: f.job, event }, { signal: new AbortController().signal, current: async () => true }), (e) => e.status === 409);
      const history = await new PostgresMessageRepository(f.database).history({ requestId: crypto.randomUUID(), spaceId: f.spaceId, channelId: f.channelId, principal: { kind: "user", id: "target" }, limit: 10 });
      assert.equal(history.messages.length, 1);
    }, { PostgresDingTalkInboundInboxRepository });
  });
});
