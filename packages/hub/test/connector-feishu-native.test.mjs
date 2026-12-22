import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { telegramChatId } from "@xmatrix/db";
import { HUB_ROUTES, sha256Hex } from "@xmatrix/protocol";

import { feishuAppInteraction, verifyFeishuAppRequest } from "../src/connectors/feishu-app-events.ts";
import { FEISHU_INGRESS_DEPENDENCIES, handleFeishuAppDelivery } from "../src/connectors/feishu-ingress.ts";
import { FEISHU_NATIVE_DEPENDENCIES, feishuActionCapability, feishuNativeApp, feishuRoom, feishuSource, feishuStoreClient, verifyFeishuNativeConnection } from "../src/connectors/feishu-native.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";

const config = { CONNECTOR_FEISHU_APP_ID: "cli_fixture1234", CONNECTOR_FEISHU_APP_SECRET: "fixture-app-secret", CONNECTOR_FEISHU_VERIFICATION_TOKEN: "fixture-verification", CONNECTOR_FEISHU_ENCRYPT_KEY: "fixture-encryption" };
const native = await feishuNativeApp(config);
const binding = { connectionId: "s:feishu", spaceId: "s", chatSpace: "tenantA/oc_AbCd", grantGeneration: "fixture-grant" };
const groupMod = await compileCommonJsSourceModule(new URL("../src/index-routes-group-link.ts", import.meta.url));
const feishuRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-feishu.ts", import.meta.url));
const telegramRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-telegram.ts", import.meta.url));

async function signedFeishu(payload) {
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(native.encryptKey)), { name: "AES-CBC" }, false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, new TextEncoder().encode(JSON.stringify(payload))));
  const bytes = new Uint8Array(16 + ct.length); bytes.set(iv); bytes.set(ct, 16);
  const raw = JSON.stringify({ encrypt: btoa(String.fromCharCode(...bytes)) });
  const ts = String(Math.floor(Date.now() / 1000)), nonce = "fixture-nonce";
  const headers = new Headers({ "x-lark-request-timestamp": ts, "x-lark-request-nonce": nonce, "x-lark-signature": await sha256Hex(ts + nonce + native.encryptKey + raw) });
  return { raw, headers, request: () => new Request("https://hub.fixture/api/connectors/feishu/events", { method: "POST", body: raw, headers }) };
}

test("Feishu native credentials, ISV ticket/tenant auth, send capability, Check, and control-char guards", async () => {
  assert.equal(await feishuNativeApp({}), undefined);
  for (const key of Object.keys(config)) {
    const partial = { ...config }; delete partial[key];
    await assert.rejects(feishuNativeApp(partial), (e) => e.status === 503);
  }
  assert.notEqual(await feishuSource("tenantA/oc_AbCd"), await feishuSource("tenantA/oc_abcd"));

  const makeFix = () => {
    const calls = [], state = { active: true, current: true, membership: true, policy: true, manual: false, missingTicket: false, badReceipt: false };
    const request = async (url, init) => {
      calls.push(["request", url, init]);
      if (url.endsWith("app_ticket/resend")) return { code: 0 };
      if (url.endsWith("app_access_token")) return { code: 0, app_access_token: "fixture-app-token", expire: 7200 };
      if (url.endsWith("tenant_access_token")) return { code: 0, tenant_access_token: "fixture-tenant-token", expire: 7200 };
      if (url.endsWith("is_in_chat")) return { code: 0, data: { is_in_chat: state.membership } };
      return { code: 0, data: { message_id: "om_fixtureMessage", chat_id: state.badReceipt ? "oc_other" : "oc_AbCd" } };
    };
    const deps = { ...FEISHU_NATIVE_DEPENDENCIES, app: async () => native,
      apps: () => ({ assertTenant: async () => { if (!state.active) throw Object.assign(new Error("retired"), { status: 409 }); }, ticket: async () => { if (state.missingTicket) throw Object.assign(new Error("missing"), { code: "feishu_ticket_missing" }); return "ticket"; } }),
      rooms: () => ({ list: async () => [binding], current: async () => state.current, resolve: async () => binding }),
      credentials: () => ({ resolve: async () => state.manual ? { values: { appId: "manual" } } : null }), request };
    const auth = async () => { calls.push(["policy"]); if (!state.policy) throw Object.assign(new Error("policy"), { status: 403 }); };
    return { calls, state, deps, auth, client: feishuStoreClient({}, native, deps) };
  };

  const f = makeFix();
  await f.client.getChat(binding.chatSpace);
  assert.deepEqual(f.calls.map((c) => new URL(c[1]).pathname), ["/open-apis/auth/v3/app_access_token", "/open-apis/auth/v3/tenant_access_token", "/open-apis/im/v1/chats/oc_AbCd/members/is_in_chat"]);
  const miss = makeFix(); miss.state.missingTicket = true;
  await assert.rejects(miss.client.getChat(binding.chatSpace), (e) => e.status === 503);
  assert.match(miss.calls[0][1], /app_ticket\/resend$/u);

  const cap = await feishuActionCapability({}, "s", f.auth, f.deps);
  await assert.rejects(cap.sendMessage("oc_other", "no"), (e) => e.status === 403);
  await cap.sendMessage("oc_AbCd", "first\tcol\r\nsecond");
  assert.equal(f.calls.filter((c) => c[0] === "policy").length, 2);
  await assert.rejects(f.client.sendMessage(binding.chatSpace, '<at user_id="all">everyone</at>', f.auth));
  await assert.rejects(f.client.sendMessage(binding.chatSpace, "bad\u0000text", f.auth));
  const badRec = makeFix(); badRec.state.badReceipt = true;
  await assert.rejects(badRec.client.sendMessage(binding.chatSpace, "hi", badRec.auth), /check the group before retrying/u);
  assert.equal(await verifyFeishuNativeConnection({}, "s", f.deps), true);
  f.state.manual = true; assert.equal(await verifyFeishuNativeConnection({}, "s", f.deps), false);
});

test("Feishu encrypted events, URL challenge, tenant lifecycle, ingress fencing, and Feishu/Telegram link routes", async () => {
  const lifecycle = (type = "app_ticket", extra = {}) => ({ type: "event_callback", ts: String(Math.floor(Date.now() / 1000)), uuid: "fixture-event-id", token: native.verificationToken, event: { type, app_id: native.app.appId, app_ticket: "fixture-ticket", tenant_key: "tenantA", ...extra } });
  const msg = (extra = {}, header = {}) => ({ schema: "2.0", header: { app_id: native.app.appId, tenant_key: "tenantA", token: native.verificationToken, event_type: "im.message.receive_v1", event_id: "fixture-event-id", create_time: String(Date.now()), ...header },
    event: { sender: { sender_type: "user", sender_id: { open_id: "ou_fixtureUser" } }, message: { chat_id: "oc_AbCd", chat_type: "group", message_type: "text", message_id: "om_fixtureMessage", content: JSON.stringify({ text: "hello" }), ...extra } } });

  const sampleMsg = msg();
  const sMsg = await signedFeishu(sampleMsg);
  assert.deepEqual(await verifyFeishuAppRequest(native, sMsg.raw, sMsg.headers), sampleMsg);
  const badH = new Headers(sMsg.headers); badH.delete("x-lark-signature");
  await assert.rejects(verifyFeishuAppRequest(native, sMsg.raw, badH), (e) => e.status === 401);
  await assert.rejects(verifyFeishuAppRequest(native, sMsg.raw, sMsg.headers, Date.now() + 600_000), (e) => e.status === 401);

  const chall = await handleFeishuAppDelivery({}, new Request("https://hub.fixture/events", { method: "POST", body: JSON.stringify({ type: "url_verification", token: native.verificationToken, challenge: "ch" }) }), { ...FEISHU_INGRESS_DEPENDENCIES, native: async () => native });
  assert.deepEqual(await chall.json(), { challenge: "ch" });
  assert.equal((await feishuAppInteraction(lifecycle("app_status_change", { status: "stop_by_tenant" }))).active, false);
  assert.equal(await feishuAppInteraction(msg({ chat_type: "p2p" })), null);
  assert.equal((await feishuAppInteraction(msg({ content: JSON.stringify({ text: `@xMatrix link ${"N".repeat(32)}` }) }))).kind, "link");

  // Ingress: lifecycle + link + revocation before append + secret redaction on 503.
  const icalls = [];
  const iDeps = { ...FEISHU_INGRESS_DEPENDENCIES, native: async () => native, authority: () => ({ acceptTicket: async () => icalls.push("ticket"), applyTenant: async () => icalls.push("tenant") }),
    rooms: () => ({ confirm: async () => icalls.push("confirm"), remove: async () => icalls.push("remove") }), client: () => ({ getChat: async () => icalls.push("membership") }) };
  for (const p of [lifecycle(), lifecycle("app_open"), msg({ content: JSON.stringify({ text: `@xMatrix link ${"N".repeat(32)}` }) })]) {
    assert.equal((await handleFeishuAppDelivery({}, (await signedFeishu(p)).request(), iDeps)).status, 200);
  }
  assert.deepEqual(icalls, ["ticket", "tenant", "membership", "confirm"]);
  let live = true;
  const revRes = await handleFeishuAppDelivery({}, (await signedFeishu(msg())).request(), { ...FEISHU_INGRESS_DEPENDENCIES, native: async () => native, authority: () => ({}), apps: () => ({}),
    rooms: () => ({ route: async () => binding, current: async () => live }), deliver: async (_e, _a, appnd) => { live = false; if (!(await appnd()).ok) throw new Error("refused"); }, append: async () => new Response(), events: async () => {} });
  assert.equal(revRes.status, 503);

  // Feishu & Telegram link routes
  const makeLink = (provider) => {
    const calls = [], state = { agent: false, denied: false };
    const repo = () => ({ begin: async (i) => { calls.push("begin"); return { chatSpace: i.chatSpace, nonce: "N".repeat(32), expiresAt: new Date(Date.now() + 60_000).toISOString() }; }, list: async () => [{ chatSpace: binding.chatSpace, grantGeneration: "priv" }], unlink: async () => calls.push("unlink") });
    const imports = { "@xmatrix/protocol": { HUB_ROUTES }, "@xmatrix/db": { telegramChatId }, "./connectors/http": { ProviderRequestError },
      "./index-shared": { requireAuth: async () => ({ agentRun: state.agent }), requireHumanAuth: () => ({ id: "owner" }), requestErrorStatus: (e) => e.status ?? 500, readBoundedRequestBody: async (r, m) => { const b = new Uint8Array(await r.arrayBuffer()); return b.length <= m ? b : undefined; } },
      "./connectors/credentials": { connectorCredentialRepository: () => ({ readGenerated: async () => { calls.push("admin"); if (state.denied) throw Object.assign(new Error("priv"), { status: 404 }); } }), connectorFeishuRoomRepository: repo, connectorTelegramRoomRepository: repo },
      "./connectors/feishu-native": { feishuRoom, feishuSource, feishuNativeApp: async () => ({ app: { appId: "f" } }), feishuStoreClient: () => ({ getChat: async () => calls.push("membership") }) },
      "./connectors/telegram-native": { telegramNativeApp: async () => ({ app: { botId: "123" } }), telegramSource: (r) => `telegram:${r}`, telegramBotClient: () => ({ getChat: async () => ({ username: "xMatrixBot" }) }) } };
    imports["./index-routes-group-link"] = groupMod((n) => imports[n]);
    const app = new Hono();
    (provider === "telegram" ? telegramRouteMod : feishuRouteMod)((n) => imports[n])[provider === "telegram" ? "registerTelegramRoutes" : "registerFeishuRoutes"](app);
    const url = (provider === "telegram" ? HUB_ROUTES.space_app_connection_telegram_link : HUB_ROUTES.space_app_connection_feishu_link)("chosen-space");
    return { calls, state, req: (m, b) => app.request(url, { method: m, ...(b && m !== "GET" ? { body: JSON.stringify(b) } : {}) }, {}) };
  };
  const fl = makeLink("feishu");
  assert.equal((await fl.req("POST", { tenantKey: "tenantA", chatId: "oc_AbCd" })).status, 200);
  assert.equal((await fl.req("POST", { tenantKey: "tenantA", chatId: "oc_AbCd", spaceId: "other" })).status, 400);
  assert.deepEqual(await (await fl.req("GET")).json(), { bindings: [{ chatSpace: binding.chatSpace, sourceRef: await feishuSource(binding.chatSpace) }] });
  assert.equal((await fl.req("DELETE", { tenantKey: "tenantA", chatId: "oc_AbCd" })).status, 200);
  const tl = makeLink("telegram");
  assert.equal((await (await tl.req("POST", { chatId: "-100123" })).json()).botUsername, "xMatrixBot");
  assert.equal((await tl.req("POST", { chatId: "100123" })).status, 400);
  tl.state.agent = true; assert.equal((await tl.req("POST", { chatId: "-100123" })).status, 403);
  assertNoSecretLeak(fl.calls, ["priv"]);
});
