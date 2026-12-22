import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { exportJWK, exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from "jose";
import { HUB_ROUTES } from "@xmatrix/protocol";

import { googleChatAppClient, verifyGoogleChatAddonRequest } from "../src/connectors/googlechat-app-auth.ts";
import { googleChatInteraction, googleChatResponse, googleChatSource } from "../src/connectors/googlechat-events.ts";
import { GOOGLECHAT_INGRESS_DEPENDENCIES, handleGoogleChatAppDelivery } from "../src/connectors/googlechat-ingress.ts";
import { googleChatActionCapability, verifyGoogleChatNativeConnection } from "../src/connectors/googlechat-native.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const endpoint = "https://hub.example/api/connectors/googlechat/events";
const systemEmail = "service-218762573462@gcp-sa-gsuiteaddons.iam.gserviceaccount.com";
const appEmail = "xmatrix-googlechat@made-by-robot-xmatrix.iam.gserviceaccount.com";
const settings = { endpoint, systemServiceAccountEmail: systemEmail };
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/chat.bot";
const room = "spaces/AbC_123";
const nonce = "N".repeat(32);

const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
const jwk = { ...(await exportJWK(publicKey)), kid: "fixture-google-key", alg: "RS256", use: "sig" };
const account = { type: "service_account", project_id: "made-by-robot-xmatrix", client_email: appEmail, private_key_id: "a".repeat(40),
  private_key: await exportPKCS8(privateKey), token_uri: tokenEndpoint, universe_domain: "googleapis.com" };
const grant = { access_token: "fixture-server-only-access", token_type: "Bearer", expires_in: 3600 };

async function withStub(responses, operation) {
  const stub = stubFetchResponses(responses);
  try { return { value: await operation(), calls: stub.calls }; }
  finally { stub.restore(); }
}

test("Google Chat app auth: RS256 assertion, space/text validation, grant verification, and OIDC request verification", async () => {
  const client = () => googleChatAppClient(JSON.stringify(account));
  const got = await withStub([{ body: grant }, { body: { name: room, spaceType: "SPACE", displayName: "E2E" } }], () => client().getSpace(room));
  assert.deepEqual(got.value, { name: room, displayName: "E2E" });
  const form = Object.fromEntries(got.calls[0].body);
  const { payload, protectedHeader } = await jwtVerify(form.assertion, publicKey, { issuer: appEmail, audience: tokenEndpoint, algorithms: ["RS256"] });
  assert.deepEqual([protectedHeader.kid, payload.scope, payload.sub], [account.private_key_id, scope, undefined]);
  assertNoSecretLeak(got.value, [/access|PRIVATE KEY/u]);

  for (const change of [{ type: "authorized_user" }, { project_id: "other" }, { client_email: systemEmail }, { token_uri: "https://evil/t" }, { private_key: "fixture-private-material" }]) {
    assert.throws(() => googleChatAppClient(JSON.stringify({ ...account, ...change })), (e) => e.status === 503 && !e.message.includes("fixture-private-material"));
  }
  for (const bad of ["spaces/../other", "spaces/AAAA?user=other"]) await assert.rejects(client().getSpace(bad), /explicit Google Chat space/u);
  for (const text of ["", "x".repeat(4001), "private\u0000text"]) await assert.rejects(client().postMessage(room, text), /up to 4000 bytes/u);

  for (const change of [{ access_token: "" }, { token_type: "Basic" }, { expires_in: 3601 }, { scope: `${scope} https://www.googleapis.com/auth/drive` }]) {
    await assert.rejects(withStub([{ body: { ...grant, ...change } }], () => client().getSpace(room)), (e) => e.status === 503);
  }
  const posted = await withStub([{ body: grant }, { body: { name: `${room}/messages/m1`, sender: { email: "private@example.com" } } }], () => client().postMessage(room, "hello\nline2"));
  assert.deepEqual(posted.value, { name: `${room}/messages/m1` });
  await assert.rejects(withStub([{ body: grant }, { body: { name: "spaces/OTHER/messages/m" } }], () => client().postMessage(room, "one")), /check the space before retrying/u);

  // Add-on OIDC verification
  const now = Math.floor(Date.now() / 1000);
  const idToken = (changes = {}, key = privateKey) => new SignJWT({ iss: "https://accounts.google.com", aud: endpoint, sub: "123", iat: now, exp: now + 3600, email: systemEmail, email_verified: true, ...changes }).setProtectedHeader({ alg: "RS256", kid: jwk.kid }).sign(key);
  const req = (tok) => new Request("https://spoofed.example/api/connectors/googlechat/events", { method: "POST", headers: tok === undefined ? {} : { authorization: `Bearer ${tok}` }, body: "{}" });
  const denied = (e) => e.status === 401 && e.message === "Google Chat request authentication failed";

  for (const iss of ["https://accounts.google.com", "accounts.google.com"]) {
    const verified = await withStub([{ body: { keys: [jwk] } }], async () => verifyGoogleChatAddonRequest(req(await idToken({ iss })), settings));
    assert.equal(verified.calls[0].url, "https://www.googleapis.com/oauth2/v3/certs");
  }
  const cutover = "https://hub.xmatrix.page/api/connectors/googlechat/events";
  await withStub([{ body: { keys: [jwk] } }], async () => verifyGoogleChatAddonRequest(req(await idToken({ aud: cutover })), { ...settings, endpoint: [endpoint, cutover] }));

  for (const change of [{ iss: "https://evil.example" }, { email: appEmail }, { email_verified: false }, { aud: "https://spoofed.example/api/connectors/googlechat/events" }, { sub: "" }, { exp: now - 1 }]) {
    await assert.rejects(withStub([{ body: { keys: [jwk] } }], async () => verifyGoogleChatAddonRequest(req(await idToken(change)), settings)), denied);
  }
  const hs = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).sign(new TextEncoder().encode("fixture-hmac"));
  for (const bad of [undefined, "bad", hs]) await assert.rejects(verifyGoogleChatAddonRequest(req(bad), settings), denied);
  await assert.rejects(verifyGoogleChatAddonRequest(req(), { ...settings, endpoint: "http://hub.example/api/connectors/googlechat/events" }), (e) => e.status === 503);
  await assert.rejects(withStub([{ body: { keys: [] } }], async () => verifyGoogleChatAddonRequest(req(await idToken()), settings)), (e) => e.status === 503);
});

test("Google Chat events & ingress: normalization, nonce link confirmation, revocation fencing, and removal", async () => {
  const eventTime = new Date().toISOString();
  const payload = (text = "Hello @codex:6", kind = "messagePayload") => ({
    chat: { user: { name: "users/123", type: "HUMAN", displayName: "private-name", email: "private-email" }, eventTime,
      [kind]: { space: { name: room }, message: { name: `${room}/messages/message_1`, text, sender: { name: "users/123", type: "HUMAN" }, argumentText: text } } },
  });

  const norm = await googleChatInteraction(payload());
  assert.equal(norm.kind, "message");
  assert.notEqual(await googleChatSource(room), await googleChatSource(room.toLowerCase()));
  assertNoSecretLeak(norm, ["private-name", "private-email"]);
  assert.doesNotMatch(norm.event.body, /@codex:6/u);
  assert.equal((await googleChatInteraction(payload(`link ${nonce}`))).kind, "link");
  for (const text of ["link", "link wrong", `Please link ${nonce}`]) assert.equal((await googleChatInteraction(payload(text))).kind, "invalid-link");
  assert.deepEqual(await googleChatResponse("ok").json(), { hostAppDataAction: { chatDataAction: { createMessageAction: { message: { text: "ok" } } } } });
  for (const mutate of [(b) => { b.chat.messagePayload.message.sender.type = "BOT"; }, (b) => { b.chat.user.name = "users/other"; }, (b) => { b.chat.eventTime = "2026-02-31T01:00:00Z"; }]) {
    const b = payload(); mutate(b); await assert.rejects(googleChatInteraction(b));
  }

  const appInfo = { appId: "218762573462", systemServiceAccountEmail: systemEmail, serviceAccountEmail: appEmail };
  const makeIngress = ({ linked = true, revoked = false, deny = false, appendFails = false, revokeBeforeAppend = false, hubOrigin = "https://xmatrix-hub.xmatrix.sh" } = {}) => {
    const calls = [];
    let live = !revoked;
    const binding = { connectionId: "space:googlechat", spaceId: "space", chatSpace: room, grantGeneration: crypto.randomUUID(), connectionGeneration: "11", confirmedAt: eventTime };
    const deps = { ...GOOGLECHAT_INGRESS_DEPENDENCIES,
      native: () => ({ app: appInfo, client: { getSpace: async (v) => { calls.push(["api", v]); return { name: v }; } } }),
      verify: async (_r, expected) => { calls.push(["verify", expected]); if (deny) throw new ProviderRequestError(401, "invalid"); },
      rooms: () => ({ confirm: async (i) => { calls.push(["confirm", i]); }, remove: async (i) => { calls.push(["remove", i]); }, route: async () => linked ? binding : null, current: async () => live }),
      apps: () => ({}), append: async () => new Response(null, { status: 200 }),
      deliver: async (...args) => { calls.push(["deliver", args]); if (revokeBeforeAppend) { live = false; assert.equal((await args[2]({}, "ch", {})).status, 503); throw new Error("revoked before append"); } if (appendFails) throw new Error("append failed"); },
      events: async (_e, i) => { calls.push(["automate", i]); },
    };
    const send = (body) => handleGoogleChatAppDelivery({ HUB_URL: hubOrigin }, new Request("https://spoofed.example/api/connectors/googlechat/events", { method: "POST", headers: { authorization: "Bearer f" }, body: typeof body === "string" ? body : JSON.stringify(body) }), deps);
    return { calls, send };
  };

  const denied = makeIngress({ deny: true });
  assert.equal((await denied.send("not JSON")).status, 401);
  assert.deepEqual(denied.calls.map((c) => c[0]), ["verify"]);
  const linked = makeIngress();
  assert.equal((await linked.send(payload(`link ${nonce}`))).status, 200);
  assert.deepEqual(linked.calls.map((c) => c[0]), ["verify", "api", "confirm"]);
  const delivered = makeIngress();
  assert.equal((await delivered.send(payload())).status, 200);
  assert.deepEqual(delivered.calls.map((c) => c[0]), ["verify", "deliver", "automate"]);
  const removed = makeIngress();
  assert.equal((await removed.send(payload("", "removedFromSpacePayload"))).status, 200);
  assert.deepEqual(removed.calls.map((c) => c[0]), ["verify", "remove"]);
  await assert.rejects(makeIngress({ revokeBeforeAppend: true }).send(payload()), /revoked before append/u);
  assert.equal((await makeIngress({ hubOrigin: "" }).send(payload())).status, 503);
  for (const opts of [{ linked: false }, { revoked: true }]) {
    const f = makeIngress(opts); assert.equal((await f.send(payload())).status, 200); assert.ok(!f.calls.some((c) => c[0] === "deliver"));
  }
});

test("Google Chat link routes & native action capability recheck admin, grant, and policy", async () => {
  const groupMod = await compileCommonJsSourceModule(new URL("../src/index-routes-group-link.ts", import.meta.url));
  const routeMod = await compileCommonJsSourceModule(new URL("../src/index-routes-googlechat.ts", import.meta.url));
  const makeLink = () => {
    const calls = [], state = { agent: false, denied: false, failMembership: false, replaced: false };
    const imports = {
      "@xmatrix/protocol": { HUB_ROUTES }, "./connectors/googlechat-events": { googleChatSource },
      "./index-shared": { requireAuth: async () => ({ agentRun: state.agent }), requireHumanAuth: () => ({ id: "admin" }), requestErrorStatus: (e) => e.status ?? 500, readBoundedRequestBody: async (req, max) => { const b = new Uint8Array(await req.arrayBuffer()); return b.length <= max ? b : undefined; } },
      "./connectors/credentials": {
        connectorCredentialRepository: () => ({ readGenerated: async () => { calls.push("admin"); if (state.denied) throw Object.assign(new Error("denied"), { status: 404 }); } }),
        connectorGoogleChatRoomRepository: () => ({
          begin: async (i) => { calls.push("begin"); if (state.replaced) throw Object.assign(new Error("private-CAS"), { status: 409 }); return { chatSpace: i.chatSpace, nonce, expiresAt: new Date(Date.now() + 60_000).toISOString() }; },
          resolve: async () => { calls.push("resolve"); return { chatSpace: room, privateGrant: "hidden" }; },
        }),
      },
      "./connectors/googlechat-native": { googleChatNativeApp: () => ({ app: { appId: "f" }, client: { getSpace: async () => { calls.push("membership"); if (state.failMembership) throw Object.assign(new Error("private-SA"), { status: 403 }); } } }) },
    };
    imports["./index-routes-group-link"] = groupMod((n) => imports[n]);
    const app = new Hono(); routeMod((n) => imports[n]).registerGoogleChatRoutes(app);
    const path = HUB_ROUTES.space_app_connection_googlechat_link("chosen-space");
    return { calls, state, post: (b) => app.request(path, { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b) }, {}), get: () => app.request(path, { method: "GET" }, {}) };
  };

  const agent = makeLink(); agent.state.agent = true; assert.equal((await agent.post({ chatSpace: room })).status, 403);
  const ok = makeLink(); const res = await ok.post({ chatSpace: room });
  assert.deepEqual([res.status, res.headers.get("cache-control"), (await res.json()).nonce], [200, "private, no-store", nonce]);
  assert.deepEqual(ok.calls, ["admin", "membership", "begin"]);
  const failMem = makeLink(); failMem.state.failMembership = true; assert.equal((await failMem.post({ chatSpace: room })).status, 403);
  const getRes = await ok.get();
  assert.deepEqual(await getRes.json(), { binding: { chatSpace: room, sourceRef: await googleChatSource(room) } });

  // Native action capability + verification
  const makeNative = () => {
    const calls = [], state = { live: true, allowed: true, changedAfterToken: false, changedAtCheck: false, missing: false, invalid: false };
    const binding = { spaceId: "space", connectionId: "space:googlechat", chatSpace: room, grantGeneration: crypto.randomUUID(), connectionGeneration: "7", confirmedAt: new Date().toISOString() };
    const deps = {
      app: () => ({ app: { appId: "1" }, client: { async postMessage(r, t, before) { calls.push("token"); if (state.changedAfterToken) state.live = false; await before(); calls.push(["post", r, t]); }, async getSpace(r) { calls.push("get"); if (state.changedAtCheck) state.live = false; return { name: r }; } } }),
      rooms: () => ({ async resolve() { calls.push("resolve"); if (state.invalid) throw new Error("inactive"); return state.missing ? null : { ...binding, grantGeneration: state.live ? binding.grantGeneration : crypto.randomUUID() }; }, async current() { calls.push("current"); return state.live; } }),
    };
    return { calls, state, cap: () => googleChatActionCapability({}, "space", async () => { calls.push("policy"); if (!state.allowed) throw new Error("denied"); }, deps), check: () => verifyGoogleChatNativeConnection({}, "space", deps) };
  };
  const n = makeNative();
  await (await n.cap()).postMessage("hello");
  assert.deepEqual(n.calls.map((c) => Array.isArray(c) ? c[0] : c), ["resolve", "current", "policy", "token", "current", "policy", "post"]);
  for (const mode of ["live", "allowed", "changedAfterToken"]) {
    const f = makeNative(); const cap = await f.cap();
    if (mode === "changedAfterToken") f.state.changedAfterToken = true; else f.state[mode] = false;
    await assert.rejects(cap.postMessage("nope"));
    assert.ok(!f.calls.some((c) => Array.isArray(c) && c[0] === "post"));
  }
  const miss = makeNative(); miss.state.missing = true; assert.deepEqual([await miss.cap(), await miss.check()], [undefined, false]);
  const chk = makeNative(); assert.equal(await chk.check(), true);
  const race = makeNative(); race.state.changedAtCheck = true; await assert.rejects(race.check(), /connection changed/u);
});
