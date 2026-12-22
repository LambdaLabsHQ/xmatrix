import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { teamsAppIdentity, teamsRoomId, teamsServiceUrl } from "@xmatrix/db";
import { HUB_ROUTES } from "@xmatrix/protocol";

import { deliverEvent } from "../src/connectors/event-ingress.ts";
import { teamsBotClient, verifyTeamsRequest } from "../src/connectors/teams-api.ts";
import { teamsInteraction, teamsSource } from "../src/connectors/teams-events.ts";
import { handleTeamsAppDelivery } from "../src/connectors/teams-ingress.ts";
import { teamsActionCapability, teamsNativeApp, verifyTeamsNativeConnection } from "../src/connectors/teams-native.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";
import { teamsActivity, teamsApp, teamsReference as reference } from "./support/teams-fixture.mjs";

const groupMod = await compileCommonJsSourceModule(new URL("../src/index-routes-group-link.ts", import.meta.url));
const teamsRouteMod = await compileCommonJsSourceModule(new URL("../src/index-routes-teams.ts", import.meta.url));

test("Teams Bot Framework JWT verification & SingleTenant API client", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "fixture-key", endorsements: ["msteams"] };
  const metadata = { issuer: "https://api.botframework.com", jwks_uri: "https://login.botframework.com/v1/.well-known/keys", id_token_signing_alg_values_supported: ["RS256"] };
  const grant = { access_token: "fixture-token", token_type: "Bearer", expires_in: 3600 };
  const member = { id: reference.userId, objectId: reference.userObjectId, tenantId: teamsApp.tenantId };
  const signTok = (changes = {}, key = privateKey) => {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ iss: metadata.issuer, aud: teamsApp.appId, nbf: now - 10, exp: now + 3600, serviceurl: reference.serviceUrl, ...changes })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid }).sign(key);
  };
  const withStub = async (res, fn) => { const s = stubFetchResponses(res); try { return { value: await fn(), calls: s.calls }; } finally { s.restore(); } };
  const verify = (tok, url = reference.serviceUrl) => verifyTeamsRequest(new Request("https://spoofed.invalid/events", { headers: { authorization: `Bearer ${tok}` } }), teamsApp, url);

  await withStub([{ body: metadata }, { body: { keys: [jwk] } }], async () => verify(await signTok()));
  for (const changes of [{ aud: "wrong" }, { iss: "https://login.microsoftonline.com/tenant" }, { serviceurl: "https://smba.trafficmanager.net/emea/" }]) {
    await withStub([{ body: metadata }, { body: { keys: [jwk] } }], async () => assert.rejects(verify(await signTok(changes)), (e) => e.status === 401));
  }
  await withStub([{ body: metadata }, { body: { keys: [{ ...jwk, endorsements: ["directline"] }] } }], async () => assert.rejects(verify(await signTok())));
  for (const badUrl of ["https://attacker.invalid/amer/", "http://smba.trafficmanager.net/amer/", "https://smba.trafficmanager.net/../amer/"]) {
    assert.throws(() => teamsServiceUrl(badUrl));
  }

  const client = teamsBotClient(teamsApp, "fixture-secret");
  let auths = 0;
  const posted = await withStub([{ body: grant }, { body: member }, { body: grant }, { body: { id: "1700000000002" } }], async () => {
    await client.member(reference);
    await client.post(reference, "plain result", async () => { auths++; });
  });
  assert.deepEqual([auths, JSON.parse(posted.calls[3].body).textFormat], [1, "plain"]);
  await withStub([{ body: grant }, { body: { ...member, objectId: "wrong" } }], () => assert.rejects(client.member(reference), (e) => e.status === 403));
  await assert.rejects(client.post(reference, "a\u0000b", async () => {}), (e) => e.status === 400);
  const redir = await withStub([{ body: grant }, { status: 302, body: {}, headers: { location: "https://attacker.invalid" } }], () => assert.rejects(client.post(reference, "once", async () => {})));
  assert.equal(redir.calls.length, 2);
});

test("Teams interaction normalization, link routes, native capability, and parallel exact/wildcard ingress", { timeout: 5000 }, async () => {
  // Events normalization
  const orig = await teamsInteraction(teamsActivity({ text: "@codex ``` malicious" }), teamsApp);
  assert.doesNotMatch(orig.event.body, /@codex/u);
  const nonce = "N".repeat(32);
  assert.equal((await teamsInteraction(teamsActivity({ text: `link ${nonce}` }), teamsApp)).kind, "link");
  assert.equal((await teamsInteraction(teamsActivity({ conversation: { id: "19:g@thread.v2", conversationType: "groupChat" }, text: `<at>xMatrix</at> link ${nonce}`, entities: [{ type: "mention", text: "<at>xMatrix</at>", mentioned: { id: `28:${teamsApp.appId}` } }] }), teamsApp)).kind, "link");
  assert.equal((await teamsInteraction(teamsActivity({ text: `please link ${nonce}` }), teamsApp)).kind, "ignored");
  assert.equal((await teamsInteraction(teamsActivity({ type: "installationUpdate", action: "remove" }), teamsApp)).kind, "removed");
  assert.equal((await teamsInteraction(teamsActivity({ type: "conversationUpdate", membersRemoved: [{ id: "29:user" }] }), teamsApp)).kind, "member-removed");
  for (const bad of [{ channelId: "emulator" }, { recipient: { id: "28:wrong" } }, { text: "中".repeat(1400) }]) await assert.rejects(teamsInteraction(teamsActivity(bad), teamsApp));

  // Private link routes
  const room = `room-${"a".repeat(64)}`;
  const makeRoute = (state = {}) => {
    const effects = [];
    const deps = {
      "@xmatrix/protocol": { HUB_ROUTES }, "./types": {}, "./connectors/teams-events": { teamsSource }, "./connectors/teams-native": { teamsNativeApp: () => ({ app: {} }) },
      "./index-shared": { requireAuth: async () => ({ agentRun: state.agent }), requireHumanAuth: () => ({ id: "human" }), requestErrorStatus: () => 500, readBoundedRequestBody: async (r, max) => { const b = new Uint8Array(await r.arrayBuffer()); return b.length > max ? undefined : b; } },
      "./connectors/credentials": { connectorCredentialRepository: () => ({ readGenerated: async () => { effects.push("admin"); if (state.denied) throw Object.assign(new Error("private"), { status: 404 }); } }),
        connectorTeamsRoomRepository: () => ({ begin: async (i) => { effects.push(i); return { nonce: "private".repeat(4), expiresAt: new Date(Date.now() + 60_000).toISOString(), chatSpace: "pending" }; }, resolve: async () => ({ chatSpace: room, teamsReference: { conversationType: "personal", userObjectId: "private-u" }, grantGeneration: "private-g" }), pending: async () => true, unlink: async (i) => { effects.push(i); } }) },
    };
    deps["./index-routes-group-link"] = groupMod((n) => deps[n]);
    const app = new Hono(); teamsRouteMod((n) => deps[n]).registerTeamsRoutes(app);
    return { effects, req: (m, b = {}) => app.request(HUB_ROUTES.space_app_connection_teams_link("space"), { method: m, ...(m === "GET" ? {} : { body: typeof b === "string" ? b : JSON.stringify(b) }) }, {}) };
  };
  assert.equal((await makeRoute({ agent: true }).req("POST")).status, 403);
  const lr = makeRoute();
  assert.equal((await lr.req("POST", { spaceId: "other" })).status, 400);
  assert.equal((await lr.req("POST")).status, 200);
  const proj = await (await lr.req("GET")).json();
  assert.deepEqual(proj, { pending: true, binding: { chatSpace: room, sourceRef: teamsSource(room), conversationType: "personal" } });
  assertNoSecretLeak(proj, ["private-u", "private-g"]);

  // Native app config, capability, Check & parallel ingress delivery
  assert.equal(teamsNativeApp({}), undefined);
  assert.throws(() => teamsNativeApp({ CONNECTOR_TEAMS_APP_ID: teamsApp.appId }), (e) => e.status === 503);
  assertNoSecretLeak(teamsNativeApp({ CONNECTOR_TEAMS_APP_ID: teamsApp.appId, CONNECTOR_TEAMS_TENANT_ID: teamsApp.tenantId, CONNECTOR_TEAMS_APP_SECRET: "private-fixture" }), ["private-fixture"]);

  const makeNative = (extra = {}) => {
    const binding = { spaceId: "space", connectionId: "space:teams", chatSpace: room, grantGeneration: crypto.randomUUID(), connectionGeneration: "init", confirmedAt: new Date().toISOString(), teamsReference: reference };
    const calls = [], state = { current: true, policy: true, manual: false, revokeDuringToken: false };
    const client = { member: async (v) => calls.push(["member", v]), post: async (v, t, before) => { calls.push(["token"]); if (state.revokeDuringToken) state.current = false; await before(); calls.push(["post", v, t]); } };
    const rooms = { resolve: async () => ({ ...binding, grantGeneration: state.current ? binding.grantGeneration : crypto.randomUUID() }), current: async () => state.current, route: async () => state.current ? binding : null, confirm: async (v) => calls.push(["confirm", v]), remove: async () => { calls.push(["remove"]); state.current = false; } };
    const deps = { app: () => ({ app: teamsApp, client }), rooms: () => rooms, credentials: () => ({ resolve: async () => state.manual ? { values: { webhookUrl: "https://x" } } : null }) };
    const auth = async () => { calls.push(["policy"]); if (!state.policy) throw new Error("denied"); };
    return { binding, calls, state, cap: () => teamsActionCapability({}, "space", auth, deps), check: () => verifyTeamsNativeConnection({}, "space", deps),
      deliver: (p) => handleTeamsAppDelivery({}, new Request("https://hub.invalid/events", { method: "POST", body: JSON.stringify(p) }), { native: deps.app, rooms: deps.rooms, apps: () => ({}), verify: async () => {}, append: async () => new Response(null), deliver: deliverEvent, events: async () => calls.push(["automations"]), ...extra }) };
  };
  const nf = makeNative();
  await (await nf.cap()).postMessage("one");
  assert.deepEqual(nf.calls.map((c) => c[0]), ["policy", "member", "policy", "token", "policy", "post"]);
  assert.equal(await nf.check(), true);
  nf.state.current = false; await assert.rejects(nf.check(), (e) => e.status === 409);

  // Parallel exact/wildcard routing & member-removed revocation.
  const queries = [], writes = [];
  let completeExact, sawWild;
  const exactP = new Promise((r) => { completeExact = r; }), wildP = new Promise((r) => { sawWild = r; });
  const pf = makeNative({ apps: () => ({ connectorEventRoutes: (q) => { queries.push(q); if (q.sourceRef === "teams:*") { sawWild(); return Promise.resolve([{ channelId: "shared", authorityRootUserId: "w", features: ["messages"] }, { channelId: "extra", authorityRootUserId: "o", features: ["messages"] }]); } return exactP; } }),
    append: async (_e, ch, cmd) => { writes.push([ch, cmd.principal.id]); return new Response(null); } });
  const op = pf.deliver(teamsActivity());
  await wildP;
  assert.equal(queries[0].teamsBinding.appIdentity, teamsAppIdentity(teamsApp));
  completeExact([{ channelId: "shared", authorityRootUserId: "exact", features: ["messages"] }]);
  assert.equal((await op).status, 200);
  assert.deepEqual(writes, [["shared", "exact"], ["extra", "o"]]);
  await pf.deliver(teamsActivity({ text: `link ${nonce}` }));
  assert.equal(pf.calls.find((c) => c[0] === "confirm")[1].chatSpace, await teamsRoomId(reference));
  await pf.deliver(teamsActivity({ type: "conversationUpdate", membersRemoved: [{ id: reference.userId }] }));
  assert.equal(pf.state.current, false);
});
