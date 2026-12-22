import assert from "node:assert/strict";
import { test } from "node:test";

import { TELEGRAM_ACTIONS, verifyTelegram } from "../src/connectors/actions/chat-webhooks.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { telegramAppInteraction, verifyTelegramAppRequest } from "../src/connectors/telegram-app-events.ts";
import { handleTelegramAppDelivery, TELEGRAM_INGRESS_DEPENDENCIES } from "../src/connectors/telegram-ingress.ts";
import { TELEGRAM_NATIVE_DEPENDENCIES, telegramActionCapability, telegramBotClient, telegramNativeApp, verifyTelegramNativeConnection } from "../src/connectors/telegram-native.ts";
import { withFetch } from "./support/fetch-responses.mjs";

const env = { HUB_URL: "https://hub.example.test", CONNECTOR_TELEGRAM_BOT_TOKEN: `123456:${"a".repeat(35)}`, CONNECTOR_TELEGRAM_WEBHOOK_SECRET: "fixture_header_".repeat(4) };
const native = await telegramNativeApp(env);
const chatSpace = "-100123456789";
const binding = { connectionId: "s:telegram", spaceId: "s", chatSpace, grantGeneration: "fixture" };

test("Telegram native app, secret binding, admin proof, send capability, Check, events, and ingress", async () => {
  assert.equal(await telegramNativeApp({}), undefined);
  await assert.rejects(telegramNativeApp({ ...env, CONNECTOR_TELEGRAM_BOT_TOKEN: `9999999999999999:${"a".repeat(35)}` }), { status: 503 });
  const replacement = await telegramNativeApp({ ...env, CONNECTOR_TELEGRAM_BOT_TOKEN: `654321:${"b".repeat(35)}` });
  await assert.rejects(verifyTelegramAppRequest(replacement.secret, new Headers({ "x-telegram-bot-api-secret-token": native.secret })), { status: 401 });
  await verifyTelegramAppRequest(native.secret, new Headers({ "X-Telegram-Bot-Api-Secret-Token": native.secret }));

  const makeFix = () => {
    const calls = [], state = { member: true, admin: true, live: true, manual: false, receipt: true, webhook: true };
    const request = async (url, { json }) => {
      const m = url.slice(url.lastIndexOf("/") + 1); calls.push(m);
      const bot = { id: 123456, is_bot: true, username: "xMatrixFixtureBot" }, chat = { id: Number(chatSpace), type: "supergroup" };
      const res = { getMe: bot, getChat: chat, getChatMember: { user: bot, status: state.member ? "member" : "left" },
        getChatAdministrators: [{ user: { id: 888, is_bot: false }, status: state.admin ? "administrator" : "member" }],
        getWebhookInfo: { url: state.webhook ? `${env.HUB_URL}/api/connectors/telegram/events` : "https://wrong.test", allowed_updates: ["my_chat_member", "message"] },
        sendMessage: { chat: { id: state.receipt ? chat.id : -222 }, message_id: 1, text: json.text } }[m];
      return { ok: true, result: res };
    };
    const rooms = { list: async () => [binding], current: async () => state.live, resolve: async () => state.live ? binding : null };
    const deps = { ...TELEGRAM_NATIVE_DEPENDENCIES, app: async () => native, request, rooms: () => rooms, credentials: () => ({ resolve: async () => state.manual ? {} : null }) };
    return { state, calls, deps, client: telegramBotClient(env, native, deps) };
  };

  const f = makeFix();
  await f.client.confirmAdministrator(chatSpace, 888, "xmatrixfixturebot");
  assert.deepEqual(f.calls, ["getMe", "getChat", "getChatMember", "getChatAdministrators"]);
  const cap = await telegramActionCapability(env, "s", async () => {}, f.deps);
  await assert.rejects(cap.sendMessage("-999", "no"), { status: 403 });
  await cap.sendMessage(chatSpace, "plain");
  assert.equal(await verifyTelegramNativeConnection(env, "s", f.deps), true);
  f.state.webhook = false; await assert.rejects(verifyTelegramNativeConnection(env, "s", f.deps), { status: 409 });
  f.state.manual = true; assert.equal(await verifyTelegramNativeConnection(env, "s", f.deps), false);
  const bad = makeFix(); bad.state.receipt = false;
  await assert.rejects(bad.client.sendMessage(chatSpace, "once", async () => {}), { status: 502 });
  await assert.rejects(bad.client.sendMessage(chatSpace, "bad\u0000", async () => {}), { status: 400 });

  // Events normalization & ingress
  const update = (changes = {}) => ({ update_id: 12, message: { chat: { id: Number(chatSpace), type: "supergroup" }, date: Math.floor(Date.now() / 1000), message_id: 44, from: { id: 888, is_bot: false }, text: "hello", ...changes } });
  const norm = (p) => telegramAppInteraction(JSON.stringify(p), native.app.botId);
  const linkCmd = `/xmatrix_link@xMatrixFixtureBot ${"n".repeat(32)}`;
  assert.equal(norm(update({ text: linkCmd })).kind, "link");
  assert.equal(norm(update({ text: `copied ${linkCmd}` })), undefined);
  assert.equal(norm(update()).event.sourceRef, `telegram:${chatSpace}`);
  assert.equal(norm(update({ migrate_to_chat_id: -1234 })).kind, "removed");
  assert.equal(norm({ update_id: 12, my_chat_member: { chat: update().message.chat, date: update().message.date, new_chat_member: { user: { id: 123456, is_bot: true }, status: "kicked" } } }).kind, "removed");

  const effects = [];
  const iDeps = { ...TELEGRAM_INGRESS_DEPENDENCIES, native: async () => native, rooms: () => ({ confirm: async () => effects.push("confirmed"), route: async () => binding, current: async () => true }),
    client: () => ({ confirmAdministrator: async () => effects.push("admin") }), apps: () => ({}), deliver: async () => { effects.push("delivery"); throw new Error("fail"); }, events: async () => effects.push("auto") };
  const postEvt = (p) => handleTelegramAppDelivery(env, new Request("https://hub.example.test", { method: "POST", headers: { "x-telegram-bot-api-secret-token": native.secret }, body: JSON.stringify(p) }), iDeps);
  assert.equal((await handleTelegramAppDelivery(env, new Request("https://hub.example.test", { method: "POST", body: "bad" }), iDeps)).status, 401);
  assert.equal((await postEvt(update({ text: linkCmd }))).status, 200);
  assert.equal((await postEvt(update())).status, 503);
  assert.deepEqual(effects, ["admin", "confirmed", "delivery"]);
});

test("Telegram manual bot token verification and send path guard", async () => {
  assert.equal(connectorProvider("telegram").verify, verifyTelegram);
  const tok = "123456789:fixture_bot_token_123456789";
  await withFetch(async (u) => { assert.equal(String(u), `https://api.telegram.org/bot${tok}/getMe`); return Response.json({ ok: true, result: { id: 123456789, is_bot: true } }); }, () => verifyTelegram({ botToken: tok }));
  for (const body of [{ ok: false }, { ok: true, result: { id: 1, is_bot: false } }, { ok: true, result: { id: "123", is_bot: true } }]) {
    await withFetch(async () => Response.json(body), () => assert.rejects(verifyTelegram({ botToken: tok })));
  }
  for (const invalid of ["", "1:abc", `${tok}/getUpdates`, "https://foreign.test"]) {
    await assert.rejects(verifyTelegram({ botToken: invalid }), /malformed/u);
    await assert.rejects(TELEGRAM_ACTIONS.send.execute({ credentials: { botToken: invalid } }, { chat: "1", text: "hi" }), /malformed/u);
  }
});
