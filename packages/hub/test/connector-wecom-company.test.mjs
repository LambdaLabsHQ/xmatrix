import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { wecomRecipientRef } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";

import { requestWeComSuiteToken, wecomCompanyApi } from "../src/connectors/wecom-company-api.ts";
import { handleWeComAppDelivery, WECOM_INGRESS_DEPENDENCIES } from "../src/connectors/wecom-ingress.ts";
import { verifyWeComNativeConnection, WECOM_NATIVE_DEPENDENCIES, wecomActionCapability } from "../src/connectors/wecom-native.ts";
import { handleWeComSuiteCallback, verifyWeComSuiteCallback, WECOM_SUITE_DEPENDENCIES, wecomNativeSuite } from "../src/connectors/wecom-suite.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { encrypted, env, native, payload, post, seconds, url, xml } from "./support/wecom-callback.fixture.mjs";

const installRoutesMod = await compileCommonJsSourceModule(new URL("../src/index-routes-wecom.ts", import.meta.url));
const grant = { corpId: "wpCompany", agentId: 1000001, permanentCode: "private-permanent-code" };

test("WeCom company API, suite tokens, and native capability enforce exact member/company bounds", async () => {
  const makeApi = (change = () => {}) => {
    const calls = [], auth = { errcode: 0, auth_corp_info: { corpid: grant.corpId }, auth_info: { agent: [{ agentid: grant.agentId, auth_mode: 0, privilege: { level: 1, allow_user: ["MemberOne"] } }] } };
    const api = wecomCompanyApi("private-suite-token", async (u, init = {}) => {
      const path = new URL(u).pathname.split("/cgi-bin/")[1];
      calls.push({ path, url: String(u), body: init.json });
      const table = {
        "service/get_pre_auth_code": { errcode: 0, pre_auth_code: "public-preauth-code", expires_in: 1200 },
        "service/set_session_info": { errcode: 0 }, "service/v2/get_permanent_code": { errcode: 0, permanent_code: grant.permanentCode, auth_corp_info: { corpid: grant.corpId } },
        "service/v2/get_auth_info": structuredClone(auth), "service/get_corp_token": { access_token: "private-corp-token", expires_in: 7200 },
        "agent/get_permissions": { errcode: 0, app_permissions: ["contact:base:base"] },
        "agent/get": { errcode: 0, agentid: grant.agentId, close: 0 }, "user/get": { errcode: 0, userid: "MemberOne", open_userid: "MemberOne", status: 1 },
        "message/send": { errcode: 0, msgid: "msg-1" },
      };
      const result = table[path]; change(path, result); return result;
    });
    return { calls, api };
  };

  const ok = makeApi();
  assert.equal(await ok.api.preauthorization(true), "public-preauth-code");
  assert.deepEqual(await ok.api.exchange("c".repeat(64)), grant);
  await ok.api.check(grant, ["memberone"]);
  let before = 0;
  await ok.api.send(grant, "MemberOne", "hello", async () => { before++; });
  assert.equal(before, 1);
  assert.deepEqual(ok.calls.at(-1).body, { touser: "MemberOne", agentid: grant.agentId, msgtype: "text", text: { content: "hello" }, safe: 0 });

  for (const mutate of [
    (p, r) => { if (p === "service/v2/get_auth_info") r.auth_corp_info.corpid = "other"; },
    (p, r) => { if (p === "service/v2/get_auth_info") r.auth_info.agent[0].auth_mode = 1; },
    (p, r) => { if (p === "service/v2/get_auth_info") r.auth_info.agent[0].privilege.allow_user = ["@ALL"]; },
    (p, r) => { if (p === "agent/get_permissions") r.app_permissions = ["contact:edit:all"]; },
    (p, r) => { if (p === "agent/get") r.close = 1; }, (p, r) => { if (p === "user/get") r.status = 2; },
  ]) {
    const f = makeApi(mutate);
    await assert.rejects(f.api.send(grant, "MemberOne", "hello", async () => {}));
    assert.ok(!f.calls.some((c) => c.path === "message/send"));
  }
  for (const field of ["invaliduser", "unlicenseduser"]) {
    const f = makeApi((p, r) => { if (p === "message/send") r[field] = "private-err"; });
    await assert.rejects(f.api.send(grant, "MemberOne", "hi", async () => {}), (e) => e.status === 502 && !e.message.includes("private-err"));
  }
  const st = await requestWeComSuiteToken({ suiteId: "ww0123456789abcdef", suiteSecret: "private-suite-secret", ticket: "private-suite-ticket" }, async () => ({ suite_access_token: "private-suite-token", expires_in: 7200 }));
  assert.equal(st.value, "private-suite-token");
  await assert.rejects(requestWeComSuiteToken({ suiteId: "ww0123456789abcdef", suiteSecret: "private-suite-secret", ticket: "private-suite-ticket" }, async () => ({ suite_access_token: "private-suite-token", expires_in: 7201 })), { status: 502 });

  // Native action capability
  const inst = { ...grant, members: ["memberone"], spaceId: "space", connectionId: "space:wecom", appIdentity: `wecom|ww0123456789abcdef|${"a".repeat(64)}`, companyDigest: "b".repeat(64), grantGeneration: crypto.randomUUID(), connectionGeneration: "gen" };
  let active = true;
  const sent = [];
  const deps = { ...WECOM_NATIVE_DEPENDENCIES, native: async () => ({ app: { suiteId: "ww0123456789abcdef", eventKeyDigest: "a".repeat(64) } }),
    companies: () => ({ resolve: async () => inst, current: async () => active, suiteToken: async () => ({ value: "tok" }) }),
    client: () => ({ send: async (_g, member, text, b) => { await b(); sent.push({ member, text }); } }) };
  const cap = await wecomActionCapability({}, "space", async () => {}, deps);
  const ref = await wecomRecipientRef(inst, "memberone");
  await cap.sendMessage(ref, "hello");
  assert.deepEqual(sent, [{ member: "memberone", text: "hello" }]);
  await assert.rejects(cap.sendMessage(`member-${"f".repeat(64)}`, "hi"), { status: 403 });
  active = false; await assert.rejects(cap.sendMessage(ref, "hi"), { status: 409 });
  assert.equal(await verifyWeComNativeConnection({}, "space", { ...deps, credentials: () => ({ resolve: async () => ({ values: { webhookKey: "m" } }) }) }), false);
});

test("WeCom suite callbacks, XML XXE/entity rejection, ingress delivery, and Human install routes", async () => {
  assert.equal(await wecomNativeSuite({}), undefined);
  await assert.rejects(wecomNativeSuite({ ...env, CONNECTOR_WECOM_ENCODING_AES_KEY: "x".repeat(43) }), { status: 503 });

  const tickets = [], retired = [];
  const sDeps = { ...WECOM_SUITE_DEPENDENCIES, repository: () => ({ acceptTicket: async (v) => { tickets.push(v); } }), companies: () => ({ retire: async (v) => { retired.push(v); } }) };
  const c16 = encrypted("c".repeat(16));
  assert.equal(verifyWeComSuiteCallback(native, url(c16), c16), "c".repeat(16));
  const echo = await handleWeComSuiteCallback(env, new Request(`${url(c16)}&echostr=${encodeURIComponent(c16)}`), sDeps);
  assert.equal(await echo.text(), "c".repeat(16));
  assert.throws(() => verifyWeComSuiteCallback(native, url(c16, "1"), c16), { status: 401 });
  assert.throws(() => verifyWeComSuiteCallback(native, url(encrypted("hi", native.app.suiteId, (b) => b, true)), encrypted("hi", native.app.suiteId, (b) => b, true)), { status: 401 });

  assert.equal(await (await handleWeComSuiteCallback(env, post(xml(payload()), { ToUserName: native.app.suiteId }), sDeps)).text(), "success");
  assert.equal(tickets.length, 1);
  assert.equal((await handleWeComSuiteCallback(env, post(xml(payload()).replace("<xml>", '<!DOCTYPE xml [<!ENTITY leak SYSTEM "file:///etc/passwd">]><xml>')), sDeps)).status, 401);
  assert.equal((await handleWeComSuiteCallback(env, post(xml({ SuiteId: native.app.suiteId, InfoType: "cancel_auth", TimeStamp: seconds(), AuthCorpId: "wpCo" })), sDeps)).status, 200);
  assert.equal(retired[0].corpId, "wpCo");
  assert.equal((await handleWeComSuiteCallback(env, post(xml(payload({ InfoType: "create_auth" }))), sDeps)).status, 503);

  // App ingress delivery
  const target = { ...grant, members: ["memberone"], spaceId: "chosen", connectionId: "chosen:wecom", appIdentity: `wecom|${native.app.suiteId}|${native.app.eventKeyDigest}`, companyDigest: "b".repeat(64), grantGeneration: crypto.randomUUID(), connectionGeneration: "gen" };
  const msgXml = (extra = {}) => xml({ ToUserName: target.corpId, FromUserName: "MemberOne", CreateTime: seconds(), MsgType: "text", Content: "private-native-content", MsgId: "18446744073709551615", AgentID: String(target.agentId), ...extra });
  const iCalls = [];
  const iRes = await handleWeComAppDelivery(env, post(msgXml(), { ToUserName: native.app.suiteId, AgentID: String(target.agentId) }), {
    ...WECOM_INGRESS_DEPENDENCIES, companies: () => ({ routes: async () => [target], current: async () => true }), apps: () => ({}),
    deliver: async (...a) => iCalls.push(a.slice(3)), events: async () => iCalls.push("auto"), append: async () => new Response(null),
  });
  assert.equal(await iRes.text(), "success");
  assertNoSecretLeak(iCalls, ["private-native-content", "private-permanent-code"]);
  assert.equal((await handleWeComAppDelivery(env, post(msgXml({ FromUserName: "@ALL" })), WECOM_INGRESS_DEPENDENCIES)).status, 401);

  // Install routes
  const stateVal = "a".repeat(64), code = "c".repeat(64);
  const rState = { agent: false, spent: false, failCheck: false }, rCalls = [];
  const rec = (m) => async (i) => { rCalls.push([m, i]); if (m === "take") { if (rState.spent) throw Object.assign(new Error("replay"), { status: 409 }); rState.spent = true; return { spaceId: "original" }; } return m === "begin" ? { state: stateVal } : { spaceId: "original", grant }; };
  const rImports = { "@xmatrix/protocol": { HUB_ROUTES }, "@xmatrix/db": { wecomRecipientRef: async () => `member-${"b".repeat(64)}` }, "./apps": { upsertAppConnection: async () => ({}) },
    "./index-shared": { requireAuth: async () => ({ agentRun: rState.agent }), requireHumanAuth: () => ({ id: "owner" }), readBoundedRequestBody: async (r, m) => { const b = new Uint8Array(await r.arrayBuffer()); return b.length <= m ? b : undefined; } },
    "./connectors/credentials": { connectorCredentialRepository: () => ({ readGenerated: async () => {} }), connectorWeComInstallRepository: () => Object.fromEntries(["take", "prepare", "prepared", "begin", "confirm"].map((m) => [m, rec(m)])), connectorWeComCompanyRepository: () => ({ resolve: async () => ({ ...grant, members: ["memberone"] }) }) },
    "./connectors/wecom-suite": { wecomNativeSuite: async () => ({ app: { suiteId: "ww0123456789abcdef" } }) },
    "./connectors/wecom-native": { wecomStoreClient: async () => ({ preauthorization: async () => "pre", exchange: async () => grant, authorization: async () => ({ visibleMembers: ["memberone"] }), check: async () => { if (rState.failCheck) throw Object.assign(new Error("fail"), { status: 403 }); } }) },
    "./connectors/http": { ProviderRequestError: class extends Error { constructor(s, m) { super(m); this.status = s; } } } };
  const app = new Hono(); installRoutesMod((n) => rImports[n]).registerWeComRoutes(app);
  const req = (m, b, p = HUB_ROUTES.space_app_connection_wecom_install("original")) => app.request(p, { method: m, ...(b && m !== "GET" ? { body: JSON.stringify(b) } : {}) }, { APP_URL: "https://xmatrix.example.test" });
  rState.agent = true; assert.equal((await req("POST", { test: true })).status, 403);
  rState.agent = false;
  assert.equal(new URL((await (await req("POST", { test: true })).json()).url).origin, "https://open.work.weixin.qq.com");
  assert.equal((await req("POST", { state: stateVal, code }, HUB_ROUTES.connector_wecom_install_prepare)).status, 200);
  assert.equal((await req("POST", { state: stateVal, code }, HUB_ROUTES.connector_wecom_install_prepare)).status, 409);
  assert.equal((await req("PUT", { state: stateVal, confirmed: true, members: ["memberone"] }, HUB_ROUTES.space_app_connection_wecom_install("other"))).status, 409);
  assert.equal((await req("PUT", { state: stateVal, confirmed: true, members: ["memberone"] })).status, 200);
  assertNoSecretLeak(await (await req("GET")).text(), ["private-permanent-code"]);
});
