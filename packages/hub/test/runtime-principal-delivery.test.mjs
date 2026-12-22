import assert from "node:assert/strict";
import { test } from "node:test";
import v8 from "node:v8";
import {
  ControlError,
  MachineControlError,
  MessageAuthorityError,
  PostgresMachineControlRepository,
  PostgresMachineLifecycleRepository,
  PostgresMessageRepository,
  PostgresSpaceControlRepository,
  retryBeforeCommit,
} from "@xmatrix/db";
import { reportError, sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { InvalidAuthTokenError } from "../src/auth.ts";
import { publishChannelLiveDelivery } from "../src/channel-messages.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { RelayXUploadExecutor } from "../src/connectors/x-upload-executor-do.ts";
import { RelayPageSession } from "../src/page-session-do.ts";
import { RelayPostgresAgentLaunchChannel } from "../src/postgres-agent-launch-channel-do.ts";
import { relayChannelCatalogPublishCommittedChanges } from "../src/relay-channel-catalog-notification-delivery.ts";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import * as bounds from "../src/runtime-transport/hibernation-bounds.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import * as machineHib from "../src/runtime-transport/machine-daemon-hibernation.ts";
import * as machine from "../src/runtime-transport/machine-daemon-port.ts";
import { RuntimeSocketState, runtimeTransportError } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { PostgresAgentInstancePort } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";
import { PostgresMachineDaemonPort } from "../src/runtime-transport/postgres-machine-daemon-port.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import { createRelayRuntimeProductAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import {
  isRelayRuntimeOwnerCell,
  RELAY_RUNTIME_SELECTED_CELL,
  relayRuntimeOwnerCellName,
} from "../src/runtime-transport/runtime-cell-locator.ts";
import { channelHistoryAs, messageCall } from "../src/runtime-transport/runtime-messages.ts";
import {
  RuntimeApprovalOperationError,
  RuntimeAuthorityOperationError,
  RuntimeClientOperationError,
  runtimeFailureOrigin,
  runtimeOperationFailure,
  runtimeSessionOriginMetadata,
} from "../src/runtime-transport/runtime-operation-failure.ts";
import {
  loadRuntimePresenceSnapshotEntries,
  tryLoadRuntimePresenceSnapshotEntries,
} from "../src/runtime-transport/runtime-presence-snapshot.ts";
import {
  deliverToAudience,
  runAsDeliveryInvocation,
  runAsRuntimeCell,
  RUNTIME_CHANNEL_AGENT_PRESENCE_URL,
  RUNTIME_CHANNEL_MESSAGE_URL,
  RUNTIME_COMMITTED_EVENT_URL,
  RUNTIME_DELIVERY_INVOCATION_BUDGET,
  runtimeDeliveryPlan,
  runtimeJsonRequest,
} from "../src/runtime-transport/runtime-principal-delivery.ts";
import { notifyWorkspaceResource } from "../src/workspace-resource-notification.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import {
  createCallbackCell,
  createHumanCell,
  createRuntimeEnv,
  daemonAttachment,
  humanAttachment,
  silentAuthority,
} from "./support/runtime-cells-harness.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { agentInstanceAttachment, AttachedSocket, FakeSocket, machineDaemonConnectFrame } from "./support/runtime-transport.mjs";

const NOW = new Date().toISOString();
const MSG = { channelId: "channel-1", messageId: "m1", sequence: 1, body: "hello", from: { kind: "user", identityId: "user:sender", userId: "sender", label: "Sender" }, sentAt: NOW };
const humanAuth = (userId) => ({
  authenticate: async (m) => ({ user: { id: userId, email: `${userId}@example.test` }, connected: { type: "human_connected", requestId: m.requestId, user: { id: userId, email: `${userId}@example.test` } } }),
  focusChannel: async () => undefined,
  disconnected: async () => {},
});
const humanConnect = JSON.stringify({ type: "human_connect", requestId: "c", token: "t", device: { client: "web", version: "5.0.2", protocolVersion: 2 } });

test("cell locator, principal delivery plans, self-shortcut, concurrency, committed events, and 1000-reader fanout", async (t) => {
  assert.deepEqual(
    [relayRuntimeOwnerCellName("user_1-a"), relayRuntimeOwnerCellName("not a user"), relayRuntimeOwnerCellName("x".repeat(129)), isRelayRuntimeOwnerCell("user-user_1-a"), isRelayRuntimeOwnerCell("user-"), isRelayRuntimeOwnerCell(RELAY_RUNTIME_SELECTED_CELL)],
    ["user-user_1-a", undefined, undefined, true, false, false],
  );
  assert.deepEqual([...runtimeDeliveryPlan({ humans: ["reader", "owner", "not a user"], instanceOwners: ["owner", "other"] })], [
    ["user-reader", { owner: "reader", human: true, instances: false }],
    ["user-owner", { owner: "owner", human: true, instances: true }],
    ["user-other", { owner: "other", human: false, instances: true }],
  ]);

  // Self local shortcut vs skipSelf, partial failure aggregation, concurrency cap.
  const calls = []; const local = [];
  const env = { RELAY_RUNTIME: recordingRuntimeNamespace(calls, async (c) => (c === "user-down" ? Response.json({ error: "refused" }, { status: 400 }) : Response.json({}))) };
  const self = { cellName: "user-reader", fetch: async (r) => { local.push(new URL(r.url).pathname); return Response.json({}); } };
  const req = (s) => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, { owner: s.owner });
  assert.equal(await deliverToAudience({ env, audience: { humans: ["reader", "peer"] }, label: "t", self, request: req }), 2);
  assert.deepEqual([local, calls.map((c) => c.cell)], [["/internal/product/channel-message"], ["user-peer"]]);
  calls.length = 0; local.length = 0;
  assert.equal(await deliverToAudience({ env, audience: { humans: ["reader", "peer"] }, label: "t", self, skipSelf: true, request: req }), 1);
  assert.deepEqual([local, calls.map((c) => c.cell)], [[], ["user-peer"]]);
  await assert.rejects(deliverToAudience({ env, audience: { humans: ["down", "up1", "up2"] }, label: "t", request: req }), (e) => e.name === "RuntimeDeliveryError" && e.failures.length === 1);

  let inFlight = 0; let peak = 0;
  await deliverToAudience({
    env: { RELAY_RUNTIME: recordingRuntimeNamespace([], async () => { inFlight += 1; peak = Math.max(peak, inFlight); await new Promise((r) => setTimeout(r, 1)); inFlight -= 1; return Response.json({}); }) },
    audience: { humans: Array.from({ length: 24 }, (_, i) => `r-${i}`) }, label: "t", concurrency: 4, request: req,
  });
  assert.equal(peak, 4);

  // Space catalog & workspace resource committed events + workspace rejection validation.
  const reader = createHumanCell("reader", { focusedChannelId: "channel-1" });
  const outsider = createHumanCell("outsider");
  const { env: rEnv, calls: rCalls } = createRuntimeEnv(new Map([["user-reader", createCallbackCell(reader.human)], ["user-outsider", createCallbackCell(outsider.human)]]));
  await relayChannelCatalogPublishCommittedChanges({ env: rEnv, changes: [{ spaceId: "space-1", revision: 7, recipientUserIds: ["reader"] }] });
  t.mock.method(console, "error", () => {});
  await notifyWorkspaceResource(rEnv, { spaceId: "space-1", resource: "launch_targets", recipientUserIds: ["reader"] });
  assert.deepEqual([reader.socket.sent.map((f) => f.type), outsider.socket.sent, rCalls.map((c) => c.cell)], [["space_channel_catalog_changed", "workspace_resource_changed"], [], ["user-reader", "user-reader"]]);

  const valCell = createCallbackCell();
  valCell.env = { CF_VERSION_METADATA: { id: "12345678-1234-1234-1234-123456789012" } };
  const wsEv = { type: "workspace_resource_changed", spaceId: "private-s", resource: "launch_targets", revision: 7 };
  const wsEnv = { channelId: "workspace-resource", changeSeq: 7, event: wsEv, recipientPrincipalIds: ["private-o"] };
  for (const [reason, ov] of [["message", { event: { ...wsEv, revision: 0 } }], ["envelope", { extra: 1 }], ["channel", { channelId: "bad" }], ["revision", { changeSeq: 8 }], ["recipients", { recipientPrincipalIds: [] }]]) {
    const r = await valCell.fetch(runtimeJsonRequest(RUNTIME_COMMITTED_EVENT_URL, { ...wsEnv, ...ov }));
    const txt = await r.text();
    assert.deepEqual([r.status, JSON.parse(txt).reason, txt.includes("private-")], [400, reason, false]);
  }

  // publishChannelLiveDelivery: self cell without RPC, 1000 readers deliver once to Agent, tombstone, instances:false flag.
  const ag = new AgentInstanceRuntimeTransport({});
  const agSock = new FakeSocket();
  assert.equal(ag.rehydrate(agSock, agentInstanceAttachment()), true);
  const { env: fanEnv, calls: fanCalls } = createRuntimeEnv(new Map([["user-user-1", createCallbackCell(undefined, ag)], ["user-reader", createCallbackCell(reader.human)]]));
  const readers1k = ["user-1", ...Array.from({ length: 1000 }, (_, i) => `r-${i}`)];
  await publishChannelLiveDelivery(fanEnv, () => {}, "channel-1", MSG, undefined, { recipientUserIds: readers1k, recipientNotifications: [], instanceOwnerUserIds: ["user-1"] });
  assert.deepEqual([agSock.sent.filter((f) => f.type === "channel_message_received").length, fanCalls.length], [1, 1001]);
  await publishChannelLiveDelivery(fanEnv, () => {}, "channel-1", { ...MSG, body: "", deliveryKind: "update", entityVersion: 2, recalledAt: NOW }, undefined, { recipientUserIds: ["reader"], recipientNotifications: [], instanceOwnerUserIds: ["user-1"] });
  assert.deepEqual([reader.socket.sent.filter((f) => f.type === "channel_message_updated").length, agSock.sent.filter((f) => f.type === "channel_message_updated").length], [1, 1]);
  const cellAg = createCallbackCell(undefined, ag);
  await cellAg.fetch(runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, { ...MSG, recipientUserIds: [], instances: false }));
  assert.equal(agSock.sent.filter((f) => f.type === "channel_message_received").length, 1);
});

test("channel focus presence/quota refresh, stalled-cell timeout, cell admission, delivery budgets, daemon completion, and instance_records", async (t) => {
  const mkOwnerCell = (machineOnline = true) => {
    const ag = new AgentInstanceRuntimeTransport({});
    ag.rehydrate(new FakeSocket(), agentInstanceAttachment({ principal: { ownerUserId: "owner-1" }, run: { channelInstanceId: "1", instanceStatus: "idle" }, session: { presentation: { model: "gpt-5.6-sol", gitBranch: "fix/p" } } }));
    const d = new machine.MachineDaemonRuntimeTransport({});
    if (machineOnline) d.rehydrate(new FakeSocket(), daemonAttachment());
    return createCallbackCell(undefined, ag, d);
  };
  const mkViewer = (cells, { owners = ["owner-1"], readable = true, usage } = {}) => {
    const qRef = []; const { env, calls } = createRuntimeEnv(cells);
    const factory = createProductionRelayRuntimeProductPortFactory(env, {
      readChannel: async (c) => (readable && c === "channel-1" ? { openChannelHumanMemberIdsBySpace: {}, channel: { id: c, spaceId: "s1", name: "c", mode: "open", createdAt: NOW, updatedAt: NOW, memberPresence: Object.fromEntries(owners.map((o, i) => [`a-${i}`, { kind: "agent", label: "A", registration: { ownerUserId: o, machineId: "machine-1", harness: "codex" }, instances: [{ id: `instance-${i + 1}`, channelId: c, channelInstanceId: String(i + 1), status: "idle", connectedAt: NOW, lastSeenAt: NOW, ...(usage ? { usage } : {}) }] }])) } } : undefined),
      refreshChannelQuota: async (i) => qRef.push(i),
      readHistory: async () => { throw new Error("unused"); },
      analytics: { writeDataPoint() {} },
      runtimeSelf: { cellName: () => "user-viewer-1", fetch: () => { throw new Error("unused"); } },
    });
    let started = Promise.resolve();
    const human = new HumanRuntimeTransport({ focusChannel: async () => undefined, disconnected: async () => {} }, { onChannelFocus: (i) => (started = factory.onChannelFocus(i)) });
    const sock = new FakeSocket();
    human.rehydrate(sock, humanAttachment("viewer-1"));
    return { sock, qRef, calls, focus: (c = "channel-1") => human.handleFrame(sock, JSON.stringify({ type: "user_focus_channel", requestId: `f-${c}`, channelId: c })), close: () => human.handleClose(sock, 1000, "c", true), shown: () => started, cards: () => sock.sent.filter((f) => f.type === "enhanced_presence").map((f) => f.agent.instances[0]) };
  };

  // Focus shows online/offline cards, triggers quota refresh only when unknown/exhausted, and refuses unreadable channels.
  const vOk = mkViewer(new Map([["user-owner-1", mkOwnerCell(true)]]), { usage: { quotaState: "unknown", quotaObservedAt: NOW } });
  await vOk.focus(); await vOk.shown(); await Promise.resolve();
  assert.deepEqual([vOk.cards()[0].model, vOk.qRef.length], ["gpt-5.6-sol", 1]);
  const vCur = mkViewer(new Map([["user-owner-1", mkOwnerCell(false)]]), { usage: { quotaState: "observed", quotaSource: "provider_api", quotaObservedAt: NOW, quotaUsages: [{ label: "5h", percent: 12 }] } });
  await vCur.focus(); await vCur.shown(); await Promise.resolve();
  assert.deepEqual([vCur.cards()[0].offlineReason, vCur.qRef.length], ["machine_offline", 0]);
  const vNo = mkViewer(new Map([["user-owner-1", mkOwnerCell()]]), { readable: false });
  await vNo.focus(); await vNo.shown();
  assert.deepEqual([vNo.cards(), vNo.qRef], [[], []]);

  // Stalled cell body cancels at deadline without blocking healthy owner; focus switch drops stale read.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let cancelled = false;
  const stalled = { fetch: async () => new Response(new ReadableStream({ start() {}, cancel() { cancelled = true; } })) };
  const vStall = mkViewer(new Map([["user-owner-1", mkOwnerCell()], ["user-owner-2", stalled]]), { owners: ["owner-1", "owner-2"] });
  await vStall.focus();
  for (let i = 0; i < 10 && vStall.cards().length === 0; i += 1) await new Promise((r) => setImmediate(r));
  assert.deepEqual(vStall.cards().map((c) => c.id), ["instance-1"]);
  t.mock.timers.tick(1_000); await vStall.shown();
  assert.equal(cancelled, true);

  // presenceCoverage & instance_records_v1 negotiation + background digest buffering.
  const { human: covH, socket: covS } = createHumanCell("reader", { focusedChannelId: "channel-1", presenceCoverage: true });
  const legS = new FakeSocket(); covH.rehydrate(legS, humanAttachment("reader", { focusedChannelId: "channel-1" }));
  covH.deliverAgentPresence("reader", "channel-1", { type: "enhanced_presence", agent: { id: "a" } }, { type: "channel_updated", channel: { id: "channel-1", memberPresence: {}, presenceCoverage: "agents" } });
  assert.deepEqual([covS.sent.map((f) => f.type), legS.sent.map((f) => f.type)], [["enhanced_presence", "channel_updated"], ["enhanced_presence"]]);

  const instRec = { type: "instance_records", records: [] };
  const instAct = { type: "instance_activity", activities: [{ instanceId: "c1:1", channelId: "c1", revision: { version: 1, sequence: 1 }, intent: "W" }] };
  const recH = new HumanRuntimeTransport(humanAuth("reader"));
  const modS = new FakeSocket(); recH.accept(modS);
  await recH.handleFrame(modS, JSON.stringify({ type: "human_connect", token: "t", device: { client: "web", version: "5.0.2", protocolVersion: 2, capabilities: ["instance_records_v1", "presence_digest"] } }));
  const oldS = new FakeSocket(); const modAtt = recH.hibernationAttachment(modS);
  const oldAtt = structuredClone(modAtt); delete oldAtt.session.instanceRecords;
  recH.rehydrate(oldS, oldAtt);
  modS.sent.length = 0;
  recH.deliverToUser("reader", instRec); recH.deliverToUser("reader", instAct);
  assert.deepEqual([modS.sent, oldS.sent], [[instRec], []]);
  t.mock.timers.tick(1_050);
  assert.deepEqual(modS.sent, [instRec, instAct]);
  t.mock.timers.reset();

  // Cell admission for Human/Agent/Daemon on connect AND hibernation restore, plus daemon connect no-epoch-advance on refusal.
  const ownerOnly = (u) => (u === "owner" ? "admitted" : "foreign_cell");
  const admitCell = Object.create(RelayRuntimeLive.prototype);
  assert.equal(admitCell.admit("reader"), "upgrade_required");
  admitCell.ownerCell = "user-reader";
  assert.deepEqual([admitCell.admit("reader"), admitCell.admit("intruder")], ["admitted", "foreign_cell"]);

  const hT = new HumanRuntimeTransport(humanAuth("intruder"), { admit: ownerOnly });
  const hF = new FakeSocket(); hT.accept(hF);
  await hT.handleFrame(hF, humanConnect);
  assert.equal(hF.sent.at(-1).failure.code, "runtime_cell_foreign");
  const hRe = new FakeSocket(); hT.rehydrate(hRe, humanAttachment("stranger"));
  assert.equal(hRe.closed[0].code, 1008);

  const aT = new AgentInstanceRuntimeTransport({ connected() {} }, undefined, undefined, undefined, ownerOnly);
  const aRe = new FakeSocket(); aT.rehydrate(aRe, agentInstanceAttachment({ principal: { ownerUserId: "stranger" } }));
  assert.equal(aRe.closed[0].code, 1008);

  const dCmds = [];
  const dPrin = { ownerUserId: "owner", ownerEmail: "o@t", machineId: "machine-1", hostId: "host-1" };
  const dPort = new PostgresMachineDaemonPort({
    authenticate: async () => dPrin,
    daemonCommand: async (i) => { dCmds.push(i.action); return { connectionEpoch: dCmds.length, daemon: { id: "d", userId: "owner", email: "o@t", machineId: "machine-1", name: "L", status: "online", connectedAt: NOW, lastSeenAt: NOW } }; },
    runLifecycleReport: async () => ({}), launchUpdate: async () => undefined,
  });
  for (const adm of ["foreign_cell", "upgrade_required"]) {
    const dt = new machine.MachineDaemonRuntimeTransport(dPort, undefined, undefined, () => adm);
    const ds = new FakeSocket(); dt.accept(ds);
    await dt.handleFrame(ds, machineDaemonConnectFrame(dPrin));
    assert.equal(dt.session(ds), undefined);
  }
  assert.deepEqual(dCmds, []);

  // runAsRuntimeCell isolation, shared invocation budget across DO entrypoints, and daemon completion fanout.
  const bCalls = []; const bEnv = { RELAY_RUNTIME: recordingRuntimeNamespace(bCalls, async () => Response.json({})) };
  const anyReq = () => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, {});
  await runAsDeliveryInvocation(async () => {
    await deliverToAudience({ env: bEnv, audience: { humans: Array.from({ length: RUNTIME_DELIVERY_INVOCATION_BUDGET - 2 }, (_, i) => `a-${i}`) }, label: "a", request: anyReq });
    await assert.rejects(
      runAsRuntimeCell({ cellName: "user-own", fetch: async () => Response.json({}) }, () => deliverToAudience({ env: bEnv, audience: { humans: ["own", "b1", "b2", "b3", "b4"] }, label: "b", request: anyReq })),
      /unreached=2 of=5/,
    );
  });
  assert.equal(bCalls.length, RUNTIME_DELIVERY_INVOCATION_BUDGET);

  for (const entry of [
    (run) => Object.assign(Object.create(RelayPostgresAgentLaunchChannel.prototype), { state: { storage: { get: async () => undefined, put: async () => {}, setAlarm: async () => {} } }, lanes: { claim: run } }).alarm(),
    (run) => Object.assign(Object.create(RelayXUploadExecutor.prototype), { executor: { alarm: run, enqueue: run } }).alarm(),
    (run) => Object.assign(Object.create(RelayPageSession.prototype), { onAlarm: run }).alarm(),
  ]) {
    const c = []; const e = { RELAY_RUNTIME: recordingRuntimeNamespace(c, async () => Response.json({})) };
    let err;
    await entry(async () => {
      try {
        await deliverToAudience({ env: e, audience: { humans: Array.from({ length: RUNTIME_DELIVERY_INVOCATION_BUDGET - 1 }, (_, i) => `x-${i}`) }, label: "p", request: anyReq });
        await deliverToAudience({ env: e, audience: { humans: ["last", "over"] }, label: "p", request: anyReq });
      } catch (caught) { err = caught; }
    });
    assert.deepEqual([c.length, err?.name], [RUNTIME_DELIVERY_INVOCATION_BUDGET, "RuntimeDeliveryError"]);
  }

  t.mock.method(PostgresMachineControlRepository.prototype, "command", async () => ({}));
  t.mock.method(PostgresMachineLifecycleRepository.prototype, "apply", async () => ({ changedRunIds: ["run"] }));
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space");
  t.mock.method(PostgresMessageRepository.prototype, "liveRecipientUserIds", async () => ["owner", "reader"]);
  const dcCalls = []; const dcLocal = [];
  const dcFactory = createProductionRelayRuntimeProductPortFactory(
    { RELAY_POSTGRES: { connectionString: "postgres://invalid/x" }, RELAY_POSTGRES_SHARD_ID: "s0", RELAY_RUNTIME: recordingRuntimeNamespace(dcCalls, async () => Response.json({ delivered: 1 })) },
    { runtimeSelf: { cellName: () => "user-owner", fetch: async (r) => { dcLocal.push(new URL(r.url).pathname); return Response.json({ delivered: 1 }); } } },
  );
  assert.equal((await dcFactory.machineDaemon().execute({ principal: dPrin, connectionEpoch: 1, capabilities: [] }, { type: "machine_spawn_result", requestId: "s", runId: "run", channelId: "c", ok: true, spawnedAt: NOW })).type, "machine_command_completion_acked");
  assert.deepEqual([dcLocal, dcCalls.map((c) => c.cell)], [["/internal/product/channel-observable-event"], ["user-reader"]]);
});

test("hibernation restore grace, V8 clone bounds, presence snapshots, and retired channel family fail-closed", async () => {
  // channelHistoryAs fails closed without PG binding and never touches retired DO namespaces.
  const poisoned = { idFromName() { assert.fail("retired DO"); }, get() { assert.fail("retired DO"); } };
  await assert.rejects(channelHistoryAs({ RELAY_CHANNEL_FAMILY_DIRECTORY: poisoned, RELAY_CHANNEL_FAMILY_DATA: poisoned }, { channelId: "c1", limit: 10, principal: { kind: "user", id: "u1" } }), /PostgreSQL rejected channel-history/u);

  // Hibernation grace, Machine Daemon attachment restore, hostname-agnostic route key, and V8 clone size bound.
  const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
  assert.deepEqual([
    bounds.hibernationValidExpiry(oneHourAgo),
    bounds.hibernationValidExpiry(new Date(Date.now() - bounds.RUNTIME_HIBERNATION_RESTORE_GRACE_MS - 1_000).toISOString()),
    bounds.hibernationValidExpiry(new Date(Date.now() + bounds.RUNTIME_HIBERNATION_MAX_AGE_MS + 5_000).toISOString()),
  ], [true, false, false]);

  const staleAtt = daemonAttachment({ expiresAt: oneHourAgo, session: { connectionEpoch: 7 } });
  assert.equal(machineHib.parseMachineDaemonHibernationAttachment(staleAtt)?.session.connectionEpoch, 7);
  const sOk = new AttachedSocket(staleAtt);
  const sBad = new AttachedSocket({ version: 1, domain: "machine_daemon", expiresAt: "nope" });
  const prod = createRelayRuntimeProductAdapter({ getWebSockets: () => [sOk, sBad] }, { human: silentAuthority, agentInstance: silentAuthority, machineDaemon: silentAuthority });
  assert.deepEqual([prod.owns(sOk), prod.owns(sBad), sBad.closed[0].code], [true, false, 1008]);

  const p = staleAtt.session.principal;
  assert.equal(machine.machineDaemonRouteKey(p), machine.machineDaemonRouteKey({ ...p, hostId: "renamed" }));
  assert.notEqual(machine.machineDaemonRouteKey(p), machine.machineDaemonRouteKey({ ...p, machineId: "m2" }));
  const hostOnly = machineHib.serializeMachineDaemonHibernationAttachment({ ...staleAtt.session, principal: { ownerUserId: p.ownerUserId, ownerEmail: p.ownerEmail, machineId: p.machineId, hostname: "box" } });
  assert.equal(machineHib.parseMachineDaemonHibernationAttachment(hostOnly).session.principal.hostname, "box");
  assert.throws(() => machineHib.serializeMachineDaemonHibernationAttachment({ ...staleAtt.session, machineMetadata: { pad: "x".repeat(bounds.RUNTIME_HIBERNATION_MAX_ATTACHMENT_BYTES) } }), /bounded hibernation attachment/u);

  const twoByte = { text: "—".padEnd(8_195, "a") };
  assert.deepEqual([v8.serialize(twoByte).byteLength > bounds.RUNTIME_HIBERNATION_MAX_ATTACHMENT_BYTES, bounds.hibernationBoundedJson(twoByte)], [true, false]);
  for (const sample of [{ s: "a".repeat(16_370) }, { nested: { label: "中文—abc", items: ["a", "😀", { "键": "值" }] } }]) {
    assert.ok(bounds.hibernationStructuredCloneMaxBytes(sample) >= v8.serialize(sample).byteLength);
  }

  // Presence snapshots: split UTF-8 chunks, error body cancellation, keepAlive drain grace & caller abort.
  const url = new URL("https://runtime.test/internal/human-presence");
  const bytes = new TextEncoder().encode(JSON.stringify({ sessions: [{ userId: "v", name: "在线用户" }] }));
  assert.deepEqual(await tryLoadRuntimePresenceSnapshotEntries({ fetch: async () => new Response(new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(Uint8Array.of(b)); c.close(); } })) }, url, 50), [{ userId: "v", name: "在线用户" }]);
  assert.deepEqual([await tryLoadRuntimePresenceSnapshotEntries({ fetch: async () => Response.json({ sessions: null }) }, url, 50), await loadRuntimePresenceSnapshotEntries({ fetch: async () => Response.json({ sessions: null }) }, url)], [null, []]);
  let bodyCancelled = false;
  assert.equal(await tryLoadRuntimePresenceSnapshotEntries({ fetch: async () => new Response(new ReadableStream({ cancel() { bodyCancelled = true; } }), { status: 503 }) }, url, 50), null);
  assert.equal(bodyCancelled, true);

  let finish; let sig; const kept = [];
  const timedOut = await tryLoadRuntimePresenceSnapshotEntries({ fetch(r) { sig = r.signal; return new Promise((res) => { finish = res; }); } }, url, 15, { keepAlive: (p) => kept.push(p), drainGraceMs: 300 });
  assert.deepEqual([timedOut, sig.aborted, kept.length], [null, false, 1]);
  let drained = false;
  finish(new Response(new ReadableStream({ cancel() { drained = true; } })));
  await Promise.all(kept);
  assert.equal(drained, true);

  const ac = new AbortController(); let sig2; const kept2 = [];
  const aborted = tryLoadRuntimePresenceSnapshotEntries({ fetch(r) { sig2 = r.signal; return new Promise((_, rej) => { r.signal.addEventListener("abort", () => rej(new Error("aborted"))); }); } }, url, 5_000, { keepAlive: (p) => kept2.push(p), signal: ac.signal });
  ac.abort();
  assert.deepEqual([await aborted, sig2.aborted], [null, true]);
  await Promise.all(kept2);
});

test("transport error classification, structured failure reporting, DO fetch/alarm reporting, and delivery diagnostics", async (t) => {
  const answered = async (err, stage) => {
    const out = [];
    const s = new RuntimeSocketState("test", (id, message, failure) => ({ id, message, failure }), () => {});
    const op = typeof err === "function" ? err : async () => { throw err; };
    const logged = await capturingConsole(() => s.answerOperation({ send: (v) => out.push(JSON.parse(v)) }, "r1", "Request failed", op, stage));
    return { frame: out[0], logged };
  };

  assert.equal(runtimeTransportError(new RuntimeClientOperationError("channel_access_changed"), "x"), "You no longer have access to this Channel");
  assert.equal(runtimeTransportError(new Error("Durable Object storage failed"), "Request failed"), "Request failed");
  assert.equal(new RuntimeAuthorityOperationError("m", 404, { code: "run_not_found" }).failure.code, "run_not_found");
  assert.equal(new RuntimeAuthorityOperationError("m", 404, { code: "postgres_relation_missing" }).failure.code, "runtime.authority_rejected");
  assert.equal(new RuntimeApprovalOperationError("s", 404, { code: "secret_not_found" }).failure.code, "secret_not_found");
  assert.match(new RuntimeApprovalOperationError("s", 403, { code: "secret_not_admitted" }).publicMessage, /code=secret_not_admitted/);

  // Deploy reset, deadlock, messageCall single report, HUB-7S/FE/7F/8R/AA/7P/F0/65/HR classification.
  assert.deepEqual([(await answered(new Error("Durable Object reset because its code was updated."))).frame.failure.code, (await answered(Object.assign(new Error("deadlock"), { code: "40P01" }))).frame.failure.code], ["service_restarting", "transaction_conflict"]);

  const msgOut = await capturingConsole(async () => messageCall("acknowledge-message", async () => { throw new Error("Connection terminated unexpectedly"); }).catch((e) => e));
  const msgAns = await answered(await messageCall("acknowledge-message", async () => { throw new Error("Connection terminated unexpectedly"); }).catch((e) => e));
  assert.deepEqual([msgOut.error.length, msgAns.logged.error.length, msgAns.frame.failure.retryable], [0, 0, true]);

  for (const err of [
    Object.assign(new ControlError("launch_transition_conflict", 409, "c"), { reason: "cancelled_to_failed" }),
    Object.assign(new ControlError("machine_command_stale_lease", 409, "s"), { reason: "renew.expired", commandType: "harness_action", leaseTiming: { leaseWindowMs: 10_000, leaseExpiredForMs: 2_000, commandAgeMs: 120_000 } }),
    new ControlError("agent_launch_handover_unavailable", 503, "down", true),
    new MachineControlError("idempotency_mismatch", 409, "reused"),
    new ControlError("space_migrating", 503, "moving", true),
    () => { throw new RuntimeClientOperationError("agent_run_not_live"); },
    () => { throw new RuntimeClientOperationError("agent_delivery_binding_stale"); },
    () => messageCall("acknowledge-message", async () => { throw new MessageAuthorityError("ack_ahead_of_commit", 409, "ahead"); }),
    () => messageCall("append-message", async () => { throw new MessageAuthorityError("agent_run_forbidden", 403, "ended", false, "run_not_live"); }),
  ]) {
    const r = await answered(err, () => "relay.authenticate");
    assert.equal(r.logged.error.length, 0);
  }
  const f0Err = await answered(() => messageCall("append-message", async () => { throw new MessageAuthorityError("agent_run_forbidden", 403, "bad", false, "principal_mismatch"); }));
  assert.equal(f0Err.logged.error.length, 1);

  const invPort = new PostgresAgentInstancePort({ authenticate: async () => { throw new InvalidAuthTokenError(); }, runtime: { async getRun() { return {}; }, async transition() { return {}; } }, history: { async join() {}, async leave() {}, async replay() {}, async history() {} }, signals: { async publish() {} } });
  const invCred = await answered(() => invPort.authenticate({ type: "agent_instance_connect", token: "stale", identityId: "agent", name: "Agent" }), () => "relay.authenticate");
  assert.deepEqual([invCred.frame.failure.code, invCred.logged.error.length], ["agent_run_credential_invalid", 0]);
  const chGone = await answered(() => new PostgresHumanPort({ authenticate: async () => ({}), readHistory: () => messageCall("channel-history", async () => { throw new MessageAuthorityError("channel_not_found", 404, "gone"); }) }).focusChannel({ user: { id: "u1" } }, { channelId: "c", historyLimit: 10 }));
  assert.deepEqual([chGone.frame.failure.code, chGone.logged.error.length], ["channel_not_found", 0]);

  // Origin metadata & futureSkewSec logging.
  function authBind() { throw new TypeError("token for user-secret@example.test"); }
  let caught; try { authBind(); } catch (e) { caught = e; }
  const orig = runtimeFailureOrigin(caught);
  assert.deepEqual([orig.errorClass, orig.origin.split(",")[0], orig.errorShape], ["TypeError", "authBind", "unlisted_17_80"]);
  assert.deepEqual(runtimeSessionOriginMetadata({ errorClass: "bad space", origin: "leak user-secret", errorShape: "user@example.test" }), []);
  const skewLog = await capturingConsole(() => runtimeOperationFailure(Object.assign(new ControlError("machine_command_result_mismatch", 409, "PRIVATE"), { reason: "complete.quota_probe.observation_in_future", commandType: "quota_probe", futureSkewSec: 720 })));
  assert.equal(skewLog.error[0][1].futureSkewSec, 720);

  // HUB-A6 & HUB-BQ Sentry reporting + HUB-EF alarm reset + RelayRuntime.fetch + HUB-9Y stackless delivery diagnostics.
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const driverErr = Object.assign(new Error("Internal error."), { code: "58000" });
  const diagDb = createDiagnosticDatabase({ connectionString: "postgres://PRIVATE", shardId: "s0", clientFactory: () => ({ connect: async () => {}, end: async () => {}, async query(q) { if (q !== "ROLLBACK") throw driverErr; return { rows: [] }; } }) });
  await answered(() => retryBeforeCommit(() => diagDb.transaction({ requestId: "PRIVATE", operation: "machine.report" }, async () => {})));
  await sendErrorReports();
  const dbEv = exceptionEvents(envelopes).at(-1);
  assert.equal(dbEv.extra.runtime_database_reason, "hyperdrive_internal");
  assert.ok(sentryEventMetadata({ context: dbEv.extra }).includes("Runtime database reason: hyperdrive_internal"));
  assert.doesNotMatch(JSON.stringify(dbEv), /PRIVATE/);

  // RelayRuntime.fetch reports exception before RPC obscures it; alarm() warns on transient DO reset and reports bugs structurally.
  const pending = [];
  const rt = Object.create(RelayRuntimeLive.prototype);
  const fetchErr = new Error("receiving socket failed");
  let alarmStorageErr = new Error("Internal error in Durable Object storage caused object to be reset");
  Object.assign(rt, {
    ctx: { id: { toString: () => "c" }, waitUntil: (p) => pending.push(p), storage: { getAlarm: async () => null, setAlarm: async () => { if (alarmStorageErr) throw alarmStorageErr; } } },
    productAdapter: { evictSilentMachineDaemons: () => 0, machineDaemonRunNeedsWatch: () => true, deliverChannelAgentPresence() { throw fetchErr; } },
  });
  await assert.rejects(rt.fetch(new Request("https://rt/internal/product/channel-agent-presence", { method: "POST", body: JSON.stringify({ channelId: "c", reason: "update", card: { id: "a" }, recipients: [{ userId: "u", digest: false, card: true, channel: false, immediate: [] }] }) })), (e) => e === fetchErr);
  await rt.alarm();
  alarmStorageErr = new TypeError("alarm contract bug");
  await rt.alarm();
  await Promise.all(pending);
  assert.ok(exceptionEvents(envelopes).some((e) => e.tags?.operation === "RelayRuntime.fetch"));
  assert.ok(exceptionEvents(envelopes).some((e) => e.tags?.operation === "relay_runtime.machine_daemon_watch"));

  // HUB-9Y stackless delivery diagnostics retain ingress & hop context without private identities.
  const dEnv = { RELAY_RUNTIME: recordingRuntimeNamespace([], async () => { const e = new Error("Subrequest depth limit exceeded."); e.stack = undefined; throw e; }) };
  const rtDiag = Object.create(RelayRuntimeLive.prototype);
  rtDiag.productAdapter = { evictSilentMachineDaemons: () => 0, machineDaemonRunNeedsWatch: () => false, owns: () => true, webSocketClose: () => deliverToAudience({ env: dEnv, label: "Agent presence", reason: "disconnect", audience: { humans: ["private-s", "private-t"] }, self: { cellName: "user-private-s", fetch: async () => { throw new Error("local"); } }, skipSelf: true, request: () => runtimeJsonRequest(RUNTIME_CHANNEL_AGENT_PRESENCE_URL, { reason: "disconnect" }) }) };
  const closeErr = await rtDiag.webSocketClose({}, 1000, "private-r").catch((e) => e);
  assert.match(closeErr.cause.message, /ingress=socket_close delivery=presence route=principal source=owner target=owner reason=disconnect phase=fetch attempts=1/);
  reportError(closeErr);
  await sendErrorReports();
  assert.doesNotMatch(envelopes.join("\n"), /private-(?:s|t|r)/);
});
