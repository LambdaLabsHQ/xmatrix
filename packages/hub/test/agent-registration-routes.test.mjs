import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { ControlError, RegistrationAccessError } from "@xmatrix/db";
import { withRegistrationQuota } from "@xmatrix/protocol";
import {
  getAgentRegistration,
  listAgentRegistrations,
  refreshAgentRegistrationQuota,
} from "../src/agent-registrations.ts";
import {
  agentRunCreatedByMetadata,
  messageMutationActor,
} from "../src/agent-run-channel-delegation.ts";
import { agentRunUploadScopeId } from "../src/agent-run-upload-scope.ts";
import { registerAgentRegistrationRoutes } from "../src/index-routes-agent-registration.ts";
import {
  AGENT_RUN_TOKEN_CONTEXT_MISMATCH,
  agentRunTokenContextMismatch,
  isRecoverableLaunchFailure,
  LIVE_RUN_LAUNCH_FIELDS,
  LIVE_RUN_PRINCIPAL_FIELDS,
  liveRunAdmissionMismatches,
  liveRunIsAdmitted,
  snapshotLiveRunFromProductGateway,
} from "../src/live-run-admission.ts";
import { projectRegistrationQuota } from "../src/registration-quota-presentation.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parameterControlNotice } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { AGENT_RUN as run, agentRunAllowed as allowed } from "./support/agent-run-routes.mjs";
import { overlayLiveInstances } from "./support/live-agent-overlay.mjs";
import { FakeSocket } from "./support/runtime-transport.mjs";

const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" };
const offerBody = { action: "offer", key, commandId: "offer", displayName: "codex" };

function regFixture(user = { id: "owner" }, environment = undefined, envFailure = undefined, current = { key }) {
  const calls = [];
  const app = new Hono();
  const record = (name) => async (_env, input) => { calls.push({ name, input }); return { key }; };
  registerAgentRegistrationRoutes(app, {
    authenticate: async () => user,
    control: record("control"),
    get: async (_env, input) => { calls.push({ name: "get", input }); return current; },
    describe: record("describe"),
    changeEnvironment: record("changeEnvironment"),
    getEnvironment: envFailure ? async () => { throw envFailure; } : environment === undefined ? record("getEnvironment") : async () => ({ key, version: 1, environment }),
  });
  return {
    calls,
    req: (payload = offerBody, action = "commands", physical = false) =>
      app.request(`${physical ? "/api/agent-environments" : "/api/spaces/space/agent-registrations"}/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, {}),
  };
}

test("agent registration HTTP routes: human/Run authority, zcode refusal, access modes, physical environments, and model-only Run edits", async () => {
  const route = regFixture();
  const res = await route.req();
  assert.deepEqual([res.status, res.headers.get("cache-control")], [200, "private, no-store"]);
  assert.equal((await route.req(key, "query")).status, 200);
  assert.equal((await route.req({ harness: "codex", description: "擅长代码审计", expectedRevision: 3 }, "profiles")).status, 200);
  for (const bad of [{ harness: "codex" }, { harness: "codex", description: "x".repeat(1001) }, { harness: "codex", description: "ok", ownerUserId: "x" }, { harness: "custom", description: "ok" }]) {
    assert.equal((await route.req(bad, "profiles")).status, 400);
  }
  const runCtx = { ownerUserId: "owner", spaceId: "space", machineId: "machine" };
  assert.equal((await regFixture({ id: "agent-run:r", agentRun: runCtx }).req({ harness: "codex", description: "" }, "profiles")).status, 200);
  assert.equal((await regFixture({ id: "agent-run:r", agentRun: { ...runCtx, spaceId: "other" } }).req({ harness: "codex", description: "" }, "profiles")).status, 404);

  // Physical environments owned by machine owner only.
  const { spaceId: _s, ...physKey } = key;
  const envCmd = { key: physKey, commandId: "env", expectedVersion: 0, expectedMachineVersion: 0, machineMaxConcurrent: 1, environment: { schemaVersion: 1, enabled: true, models: ["model"], description: "", availability: "interactive", maxConcurrent: 1, capabilities: [] } };
  assert.equal((await route.req(envCmd, "commands", true)).status, 200);
  assert.equal((await route.req(physKey, "query", true)).status, 200);
  assert.equal((await route.req({ ...envCmd, key }, "commands", true)).status, 400);
  assert.equal((await regFixture({ id: "space-admin" }).req(envCmd, "commands", true)).status, 404);

  // Agent Run create requires confirmed access; strips access on write; enforces own machine/owner/space.
  const createCmd = { action: "create", key, commandId: "create", displayName: "codex", environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unknown", capabilities: [], launch: { runtime: "codex", runtimeArgs: [], access: "full" } } };
  for (const [held, fail] of [[null, undefined], [{ launch: { runtime: "codex", runtimeArgs: [] } }, undefined], [undefined, new RegistrationAccessError("registration_not_found", 404)]]) {
    const r = await regFixture({ id: "agent-run:r", agentRun: runCtx }, held, fail).req(createCmd);
    assert.equal(r.status, 403);
    assert.match((await r.json()).error, /xmatrix agent add codex --space space/u);
  }
  const confirmed = regFixture({ id: "agent-run:r", agentRun: runCtx }, { launch: { runtime: "codex", runtimeArgs: [], access: "full" } });
  assert.equal((await confirmed.req(createCmd)).status, 200);
  assert.equal(confirmed.calls[0].input.command.environment.launch.access, undefined);
  for (const bad of [offerBody, { ...createCmd, key: { ...key, machineId: "other" } }, { ...createCmd, key: { ...key, ownerUserId: "someone" } }]) {
    assert.equal((await confirmed.req(bad)).status, 403);
  }
  assert.equal((await confirmed.req(key, "query")).status, 200);
  assert.equal((await confirmed.req({ ...key, ownerUserId: "someone" }, "query")).status, 403);

  // Refused zcode harness cannot be created/described/re-enabled, while legacy disable/revoke works; deepseek refuses access:ask.
  const zKey = { ...key, harness: "zcode" };
  for (const p of [{ ...createCmd, key: zKey, environment: { ...createCmd.environment, launch: { runtime: "zcode", runtimeArgs: [] } } }, { ...createCmd, environment: { ...createCmd.environment, launch: { runtime: "/usr/bin/zcode", runtimeArgs: [] } } }]) {
    const r = await route.req(p);
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /explicitly refuses ZCode/u);
  }
  assert.equal((await route.req({ harness: "zcode", description: "try" }, "profiles")).status, 400);
  assert.equal((await route.req({ action: "space-state", key: zKey, commandId: "d", state: "disabled", expectedRevision: 1 })).status, 200);
  assert.equal((await route.req({ action: "owner-grant", key: zKey, commandId: "r", state: "revoked", expectedRevision: 1, limits: { workspaces: [], models: [], capabilities: [] } })).status, 200);
  assert.equal((await route.req({ action: "space-state", key: zKey, commandId: "e", state: "enabled", expectedRevision: 2 })).status, 400);

  const askCreate = (h) => ({ ...createCmd, key: { ...key, harness: h }, displayName: h, environment: { ...createCmd.environment, launch: { runtime: h, runtimeArgs: [], access: "ask" } } });
  assert.equal((await route.req(askCreate("deepseek"))).status, 400);
  for (const h of ["claude", "codex", "cursor", "grok"]) assert.equal((await route.req(askCreate(h))).status, 200);
  assert.equal((await route.req({ key: { ...physKey, harness: "deepseek" }, commandId: "e", expectedVersion: 1, environment: askCreate("deepseek").environment }, "commands", true)).status, 400);

  // Spoofed/oversized/cross-Space rejected before authority; Agent Run sets model & widens models only.
  for (const [p, st] of [[{ ...offerBody, principal: { kind: "user", id: "admin" } }, 400], [{ ...offerBody, key: { ...key, spaceId: "other" } }, 404], [{ ...offerBody, displayName: "x".repeat(40_000) }, 413], [{ ...offerBody, key: { ...key, profileId: "old" } }, 400]]) {
    assert.equal((await regFixture().req(p)).status, st);
  }
  const config = { workingMode: "autonomous", instructions: "Short.", workspaceReferences: ["ws-1"], model: "m-old" };
  const limits = { workspaces: ["ws-1"], models: ["m-old"], capabilities: [] };
  const cur = { key, displayName: "antigravity", version: 4, configuration: config, access: { grant: { state: "active", revision: 7, limits } } };
  const cfg = { action: "configure", key, commandId: "m", displayName: "antigravity", expectedVersion: 4, configuration: { ...config, model: "m-new" } };
  const grant = { action: "owner-grant", key, commandId: "g", state: "active", expectedRevision: 7, limits: { ...limits, models: ["m-old", "m-new"] } };
  for (const cmd of [cfg, grant, { ...cfg, key: { ...key, machineId: "laptop" } }]) {
    assert.equal((await regFixture({ id: "agent-run:r", agentRun: runCtx }, undefined, undefined, { ...cur, key: cmd.key }).req(cmd)).status, 200);
  }
  for (const bad of [
    { ...cfg, configuration: { ...cfg.configuration, instructions: "No" } },
    { ...cfg, configuration: { ...cfg.configuration, workingMode: "cautious" } },
    { ...cfg, configuration: { ...cfg.configuration, workspaceReferences: [] } },
    { ...cfg, displayName: "renamed" },
    { ...cfg, expectedVersion: 5 },
    { ...grant, limits: { ...grant.limits, workspaces: ["ws-1", "ws-2"] } },
    { ...grant, limits: { ...grant.limits, models: ["m-new"] } },
    { ...grant, state: "revoked" },
    { action: "space-state", key, commandId: "s", state: "disabled", expectedRevision: 1 },
  ]) {
    assert.equal((await regFixture({ id: "agent-run:r", agentRun: runCtx }, undefined, undefined, cur).req(bad)).status, 403);
  }
});

test("registration placement, HUB-AF missing/moving Space errors, and member-only quota refresh throttling", async () => {
  // Placement resolution & session close.
  let closed = 0;
  const contexts = [];
  const getDb = {
    cacheMode: "disabled",
    openSession() { return { ...this, close: async () => { closed += 1; } }; },
    transaction: async (ctx, cb) => {
      contexts.push(ctx);
      return cb({
        query: async ({ name }) => {
          if (name === "space_placement_resolve_v1") return [{ space_id: "space", shard_id: "shard-1", placement_epoch: 7, state: "active", target_shard_id: null, plan_class: "default" }];
          if (name === "registration_authority_active_v1") return [{ mode: "composite" }];
          if (name === "registration_get_visibility_v1") return [{}];
          if (name === "registration_control_member_v1") return [{ role: "member" }];
          if (name === "registration_control_get_v3") return [{ display_name: "codex", version: 1, configuration_json: { workspaceReferences: ["hidden"] } }];
          assert.fail(name);
        },
      });
    },
  };
  assert.equal((await getAgentRegistration({}, { actorUserId: "member", key }, { database: getDb })).configuration, undefined);
  assert.deepEqual([contexts[1].placement.shardId, contexts[1].placement.placementEpoch, closed], ["shard-1", 7, 1]);

  // HUB-AF: missing/moving placement returns 404/503 domain error instead of 500.
  const placeDb = (rows) => ({ cacheMode: "disabled", openSession() { return { ...this, close: async () => {} }; }, transaction: async (_c, cb) => cb({ query: async () => rows }) });
  await assert.rejects(listAgentRegistrations({}, { actorUserId: "m", spaceId: "gone" }, { database: placeDb([]) }), (e) => e instanceof RegistrationAccessError && e.code === "registration_not_found" && e.status === 404);
  await assert.rejects(listAgentRegistrations({}, { actorUserId: "m", spaceId: "mv" }, { database: placeDb([{ space_id: "mv", shard_id: "s0", placement_epoch: 2, state: "active", target_shard_id: "s1", plan_class: "default" }]) }), (e) => e.code === "registration_placement_unavailable" && e.status === 503 && e.retryable === true);

  // ?quota=refresh schedules background probe; 60s throttle & ambiguous host skip; non-member 4xx refused.
  const qCalls = []; const waited = []; const qApp = new Hono();
  registerAgentRegistrationRoutes(qApp, { authenticate: async () => ({ id: "member" }), list: async () => ({ registrations: [], cursor: null }), refreshQuota: async (_e, i) => { qCalls.push(i); return { issued: 1 }; } });
  await qApp.request("/api/spaces/space/agent-registrations", {}, {}, { waitUntil: (t) => waited.push(t), passThroughOnException() {} });
  assert.equal(qCalls.length, 0);
  await qApp.request("/api/spaces/space/agent-registrations?quota=refresh", {}, {}, { waitUntil: (t) => waited.push(t), passThroughOnException() {} });
  await Promise.all(waited);
  assert.deepEqual(qCalls, [{ actorUserId: "member", spaceId: "space" }]);

  const dRow = (p = {}) => ({ owner: "owner", machine: "machine", harness: "claude", environment_version: 3, quota_pool_id: "pool", hostname: "host", connection_epoch: 5, recently_probed: false, ...p });
  const rDb = (role, daemons) => ({
    cacheMode: "disabled", openSession() { return { ...this, close: async () => {} }; },
    transaction: async (_c, cb) => cb({ query: async ({ name }) => (name === "space_placement_resolve_v1" ? [{ space_id: "space", shard_id: "s1", placement_epoch: 7, state: "active", target_shard_id: null, plan_class: "default" }] : name === "registration_control_member_v1" ? (role ? [{ role }] : []) : name === "registration_quota_probe_registrations_v1" ? [{ owner_user_id: "owner", machine_id: "machine", harness: "claude" }] : daemons) }),
  });
  const issued = [];
  const probes = { machines: { getDaemon: async () => ({ daemon: { id: "d", email: "o@t", status: "online", capabilities: ["machine_quota_probe_v2"] } }) }, issue: async (c) => { issued.push(c); return {}; } };
  assert.deepEqual(await refreshAgentRegistrationQuota({}, { actorUserId: "member", spaceId: "space" }, { database: rDb("member", [dRow()]), quotaProbes: probes }), { issued: 1 });
  assert.equal(issued[0].payload.probe.windowLabels, true);
  assert.deepEqual(await refreshAgentRegistrationQuota({}, { actorUserId: "member", spaceId: "space" }, { database: rDb("member", [dRow({ recently_probed: true })]), quotaProbes: probes }), { issued: 0 });
  assert.deepEqual(await refreshAgentRegistrationQuota({}, { actorUserId: "member", spaceId: "space" }, { database: rDb("member", [dRow({ recently_probed: true }), dRow({ hostname: "h2" })]), quotaProbes: probes }), { issued: 0 });
  await assert.rejects(refreshAgentRegistrationQuota({}, { actorUserId: "outsider", spaceId: "space" }, { database: rDb(null, [dRow()]), quotaProbes: probes }), (e) => e instanceof ControlError && e.status >= 400);
});

test("account quota sharing, tuple deduplication, storage hibernation, viewer revocation, and presence delivery", async () => {
  const now = new Date().toISOString();
  const qKey = { ownerUserId: "owner", machineId: "machine", harness: "claude" };
  const quota = (percent) => ({ quotaSource: "provider_api", quotaObservedAt: now, quotaUsages: [{ label: "5h", percent }] });
  const mkChan = (id, reg = qKey) => ({ id, spaceId: "space", name: id, mode: "open", createdAt: now, updatedAt: now, memberPresence: { [id]: { kind: "agent", registration: reg, instances: [{ id, status: "idle", channelInstanceId: "1", connectedAt: now, lastSeenAt: now, usage: { totalTokens: 7, ...quota(99) } }] } } });
  const mkSnap = (id) => ({ ownerUserId: "owner", agentId: id, instanceId: id, agentName: "claude", runId: `r-${id}`, channelId: id, channelInstanceId: "1", machineId: "machine", hostId: "host", status: "idle", connectedAt: now, lastSeenAt: now, presentation: { usage: { totalTokens: 3, ...quota(99) } } });

  // Tuple dedup + holds + counter isolation + unknown withdrawal.
  const chans = [mkChan("a"), mkChan("b"), mkChan("c", { ...qKey, ownerUserId: "other" }), mkChan("d", { ...qKey, harness: "codex" })];
  await projectRegistrationQuota({ transaction: async (_c, cb) => cb({ query: async (s) => { assert.equal(JSON.parse(s.values[0]).length, 3); return [{ owner_user_id: "owner", machine_id: "machine", harness: "claude", remaining: 88, observed_at: now, expires_at: new Date(Date.now() + 60_000).toISOString(), windows_json: [{ label: "5h", usedPercent: 12 }] }]; } }) }, chans, "read");
  const proj = overlayLiveInstances(chans, chans.map((c) => mkSnap(c.id)));
  assert.deepEqual([proj[0].memberPresence.a.usage.quotaUsages[0].percent, proj[0].memberPresence.a.instances[0].usage.totalTokens, proj[2].memberPresence.c.usage.quotaUsages], [12, 3, undefined]);
  assert.deepEqual([withRegistrationQuota({ totalTokens: 7, contextUsedTokens: 3 }, { ...quota(12), totalTokens: 999 }).totalTokens, withRegistrationQuota({ totalTokens: 7, ...quota(99) }, { quotaState: "unknown", quotaObservedAt: now }).quotaUsages], [7, undefined]);

  const held = [mkChan("held")];
  await projectRegistrationQuota({ transaction: async (_c, cb) => cb({ query: async () => [{ owner_user_id: "owner", machine_id: "machine", harness: "claude", source: "daemon", remaining: 0, observed_at: now, expires_at: new Date(Date.now() + 60_000).toISOString(), windows_json: null }] }) }, held, "held");
  assert.equal(overlayLiveInstances(held, [mkSnap("held")])[0].memberPresence.held.usage.quotaState, "exhausted");

  // Production port factory: owner quota dedup, daemon probe, hibernation storage cache, viewer revocation, catalog invalidation, presence delivery.
  const values = new Map();
  const storage = { get: async (k) => structuredClone(values.get(k)), put: async (k, v) => { values.set(k, structuredClone(v)); }, delete: async (ks) => { for (const k of [ks].flat()) values.delete(k); }, list: async ({ prefix }) => new Map([...values].filter(([k]) => k.startsWith(prefix))) };
  const makeFactory = (viewersFn) => {
    const chReads = []; const qReads = []; const readers = { a: ["owner", "viewer"] };
    const readings = { owner: [{ registration: qKey, usage: quota(12) }, { registration: { ...qKey, machineId: "m2" }, usage: quota(12) }] };
    const pool = { usage: quota(12) };
    const channels = { a: mkChan("a") }; channels.a.memberPresence.a.usage = quota(12);
    const factory = createProductionRelayRuntimeProductPortFactory({}, {
      readChannel: async (id) => { chReads.push(id); return { channel: channels[id], openChannelHumanMemberIdsBySpace: { space: ["user:owner", "user:viewer"] } }; },
      readViewers: viewersFn ?? (async (id) => readers[id] ?? []),
      readOwnerQuota: async (o) => readings[o] ?? [],
      readQuota: async (r) => { qReads.push(r); return pool.usage; },
      storage, analytics: { writeDataPoint() {} }, readHistory: async () => { throw Error("unexpected"); },
    });
    const session = { principal: { ownerUserId: "owner", agentId: "a", agentName: "claude", spaceId: "space", runId: "r-a", executionKey: "a", channelId: "a", machineId: "machine", hostId: "host" }, run: { runId: "r-a", agentId: "a", instanceId: "a", executionKey: "a", channelId: "a", channelInstanceId: "1", machineId: "machine", hostId: "host", status: "running", instanceStatus: "idle" }, connectedAt: now, lastSeenAt: now, presentation: { usage: quota(99) }, clientVersion: "0.16.705", clientProtocolVersion: 2 };
    new AgentInstanceRuntimeTransport(factory.agentInstance()).rehydrate(new FakeSocket(), { version: 1, domain: "agent_instance", expiresAt: new Date(Date.now() + 60_000).toISOString(), session });
    return { factory, session, chReads, qReads, readers, readings, pool };
  };

  const f1 = makeFactory();
  const frames = [];
  const rec = { deliver: (u, f) => frames.push({ u, f }), deliverAgentPresence: (u, _c, card, ch) => { if (card) frames.push({ u, f: card }); if (ch) frames.push({ u, f: ch }); }, deliverPresenceChannel: (u, ch) => frames.push({ u, f: ch }) };
  await f1.factory.onAgentPresenceChange({ reason: "connect", session: f1.session, ...rec });
  assert.equal(frames.filter((x) => x.f.type === "registration_quota").length, 1);
  // Woken cell after hibernation reads zero channels/quota and respects viewer revocation.
  const f2 = makeFactory();
  f2.readers.a = ["owner"];
  frames.length = 0;
  await f2.factory.onAgentPresenceChange({ reason: "update", session: f2.session, ...rec });
  assert.deepEqual([f2.chReads, f2.qReads, frames.map((x) => [x.u, x.f.type])], [[], [], [["owner", "enhanced_presence"]]]);

  // Catalog change clears kept audiences; failed readViewers falls back to owner; daemon probe sends changed readings only.
  f2.factory.onChannelCatalogChanged("space");
  await new Promise((r) => setTimeout(r, 0));
  assert.equal([...values.keys()].filter((k) => k.startsWith("presence-audience:")).length, 0);
  const fErr = makeFactory(async () => { throw new Error("pg down"); });
  frames.length = 0;
  await fErr.factory.onAgentPresenceChange({ reason: "connect", session: fErr.session, ...rec });
  frames.length = 0;
  await fErr.factory.onAgentPresenceChange({ reason: "update", session: fErr.session, ...rec });
  assert.deepEqual([...new Set(frames.map((x) => x.u))], ["owner"]);

  const fProbe = makeFactory();
  const probeFrames = [];
  await fProbe.factory.onRegistrationQuotaChange({ ownerUserId: "owner", deliver: (u, f) => probeFrames.push({ u, f }) });
  assert.equal(probeFrames.length, 2);
  fProbe.readings.owner[1] = { ...fProbe.readings.owner[1], usage: quota(40) };
  probeFrames.length = 0;
  await fProbe.factory.onRegistrationQuotaChange({ ownerUserId: "owner", deliver: (u, f) => probeFrames.push({ u, f }) });
  assert.deepEqual(probeFrames.map((x) => x.f.usage.quotaUsages[0].percent), [40]);
});

test("parameter control results, Agent Run human parity routes, upload scopes, and live Run admission/recovery", async () => {
  // Parameter control results record in place, handle pending/query/error/mention-escape, and refuse other channels.
  const { port, commands } = recordingAgentInstancePort();
  const sess = channelInstanceSession();
  const res = { type: "agent_parameter_control_result", channelId: "channel", sourceMessageId: "c1", parameter: "fast", action: "toggle", current: "on", choices: ["on", "off"] };
  await port.execute(sess, res);
  assert.deepEqual([commands[0].family, commands[0].input.key, commands[0].input.entry.note.text], ["record-command-result", "parameter-control:instance-1", "Set `fast` to `on` for codex:2."]);
  await port.execute(sess, { ...res, action: "select", current: "off", pending: "on" });
  assert.match(commands[1].input.entry.note.text, /Selected `fast` to `on`.*awaiting provider confirmation/u);
  await assert.rejects(port.execute(sess, { ...res, channelId: "elsewhere" }));
  assert.equal(parameterControlNotice("codex:2", { parameter: "fast", action: "query", current: "off", choices: ["on", "off"], notice: "cooldown" }), "codex:2 `fast`: `off` (cooldown). Choices: on, off.");
  assert.doesNotMatch(parameterControlNotice("@auto", { action: "select", error: "ask @auto" }), /[@＠]/u);
  assert.match(parameterControlNotice("codex:2", { ...res, current: undefined }), /not reported/);

  // Agent Run human parity route matrix + multipart uploads + upload scopes + createdBy + Human actor.
  const routeChecks = [
    ["POST", "/api/channels/channel-1/document/append", true],
    ["POST", "/api/channels/channel-1/document/append/receipt", true],
    ["POST", "/api/channels/channel-1/document/transactions", true],
    ["POST", "/api/channels/channel-1/document/cutover", false],
    ["POST", "/api/channels/channel-1/document/session", false],
    ["POST", "/api/channels", true],
    ["PATCH", "/api/channels/channel-2", true],
    ["PATCH", "/api/channels/channel-2/messages/m1", true],
    ["DELETE", "/api/channels/channel-2/messages/m1", true],
    ["POST", "/api/channels/channel-2/messages/m1/move", true],
    ["POST", "/api/channels/channel-2/messages/m1/move/revert", true],
    ["GET", "/api/channels/channel-2/messages/m1/moves", true],
    ["POST", "/api/spaces/space-1/channels/channel-2/agent-instances/inst-1/interrupt", true],
    ["DELETE", "/api/spaces/space-1/channels/channel-2/agent-instances/inst-1/interrupt", false],
    ["POST", "/api/spaces/space-1/pages", true],
    ["PUT", "/api/spaces/space-1/pages/p1/publication", true],
    ["POST", "/api/spaces/space-1/agent-registrations/commands", true],
    ["POST", "/api/agent-environments/query", false],
    ["POST", "/api/secrets", true],
    ["GET", "/api/secrets", false],
    ["POST", "/api/run-secrets", true],
    ["POST", "/api/secret-requests", true],
    ["POST", "/api/secret-requests/fulfill", false],
    ["POST", "/api/settings-requests", true],
    ["GET", "/api/settings-requests/status", true],
    ["DELETE", "/api/channels/channel-2", false],
    ["POST", "/api/dangerous-action-requests/r1", false],
    ["POST", "/api/spaces/space-1/members", false],
    ["DELETE", "/api/spaces/space-1", false],
  ];
  for (const [method, path, expected] of routeChecks) assert.equal(allowed(method, path), expected, `${method} ${path}`);

  const writer = { ...run, permissions: ["channel.attachments.write"] };
  assert.deepEqual([allowed("POST", "/api/relay-v2/private-r2/uploads/i1/multipart/scope/channel:channel-1", writer), allowed("PUT", "/api/relay-v2/private-r2/uploads/i1/multipart/parts/1", writer), allowed("PUT", "/api/relay-v2/private-r2/uploads/i1/multipart/parts/0", writer), allowed("POST", "/api/relay-v2/private-r2/uploads/i1/multipart")], [true, true, false, false]);
  assert.deepEqual([agentRunUploadScopeId("c1", { mode: "open", spaceId: "s1" }), agentRunUploadScopeId("c1", { mode: "closed", spaceId: "s1" }), agentRunUploadScopeId("c1", undefined)], ["space:s1", "channel:c1", "channel:c1"]);
  assert.equal((await messageMutationActor({}, { id: "u1", email: "u@t", name: "U" }, "c2")).run, undefined);
  assert.equal(agentRunCreatedByMetadata(run).createdByRunId, "run-1");

  // Live Run token context mismatch & recoverable launch failures.
  const liveRun = { channelId: "c1", status: "starting", metadata: { executionKey: "exec:abc", machineId: "m1", hostId: "H" }, instanceId: "i1" };
  const liveBody = { agentId: "i1", channelId: "c1", executionKey: "exec:abc" };
  assert.equal(agentRunTokenContextMismatch({ run: liveRun, body: liveBody }), undefined);
  assert.equal(agentRunTokenContextMismatch({ run: { ...liveRun, status: "running" }, body: liveBody }), undefined);
  assert.match(agentRunTokenContextMismatch({ run: { ...liveRun, status: "failed" }, body: liveBody }), new RegExp(`${AGENT_RUN_TOKEN_CONTEXT_MISMATCH}.*status=failed`, "u"));
  assert.match(agentRunTokenContextMismatch({ run: liveRun, body: { ...liveBody, agentId: "other" } }), /agentId/u);
  const snap = snapshotLiveRunFromProductGateway(liveRun);
  assert.equal(liveRunIsAdmitted(snap, { ...liveBody, machineId: "other" }, LIVE_RUN_LAUNCH_FIELDS), true);
  assert.deepEqual(liveRunAdmissionMismatches(snap, { ...liveBody, machineId: "other", hostId: "H" }, LIVE_RUN_PRINCIPAL_FIELDS), ["machineId"]);
  assert.deepEqual(liveRunAdmissionMismatches(snap, { ...liveBody, machineId: "m1", hostId: "H", instanceId: "other" }, LIVE_RUN_PRINCIPAL_FIELDS), ["instanceId"]);
  for (const ok of [AGENT_RUN_TOKEN_CONTEXT_MISMATCH, "command lease does not belong to this daemon connection epoch", "allocation_daemon_reconnected", "Request failed with status 503 Service Unavailable", "PostgreSQL Runtime authority is unavailable"]) {
    assert.equal(isRecoverableLaunchFailure(ok), true, ok);
  }
  for (const no of ["Agent run token context does not match the live Authority run (agentId)", "wrapper_startup_failed", "allocation_daemon_changed", "403 Forbidden", "disk_exhausted"]) {
    assert.equal(isRecoverableLaunchFailure(no), false, no);
  }
});
