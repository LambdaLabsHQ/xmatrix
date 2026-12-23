import assert from "node:assert/strict";
import { test } from "node:test";
import { ConnectivityBreaker, createAuthorityDatabase, DatabaseCircuitOpenError } from "@xmatrix/db";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { retryPool } from "../../db/test/retry-pool.fixture.mjs";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import {
  parseAgentInstanceHibernationAttachment,
  serializeAgentInstanceHibernationAttachment,
} from "../src/runtime-transport/agent-instance-hibernation.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { agentInstancePresenceCommand } from "../src/runtime-transport/agent-instance-presence-command.ts";
import { agentInstanceUnregisterIsTerminal } from "../src/runtime-transport/agent-instance-unregister.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { forAll } from "./support/property.mjs";
import {
  PostgresAgentInstancePort,
  queryAgentInstanceRun,
  RuntimeControlError,
  runtimeOperationFailure,
} from "./support/runtime-run-read-recovery.mjs";
import { FakeSocket } from "./support/runtime-transport.mjs";

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function fixture(overrides = {}) {
  const principal = {
    ownerUserId: "owner", agentId: "instance", agentName: "Agent", spaceId: "space",
    runId: "run", executionKey: "execution", channelId: "channel", machineId: "machine", hostId: "host",
  };
  const state = {
    id: "run", channelId: "channel", status: "starting", instanceId: "instance",
    instanceStatus: "offline", instanceVersion: 1,
    metadata: { executionKey: "execution", machineId: "machine", hostId: "host" },
  };
  const commands = [];
  const queries = [];
  const live = new Map();
  const hooks = {};
  const port = new PostgresAgentInstancePort({
    atomicInstanceConnect: true,
    authenticate: async () => ({ id: "owner", email: "owner@example.test", agentRun: principal }),
    runtime: {
      async getRun() { queries.push("get-run"); return { run: structuredClone(state) }; },
      async transition(input) {
        commands.push(input);
        if (input.kind === "instance_connect") {
          if (input.expectedVersion !== state.instanceVersion) throw new Error("Instance changed before connection claim");
          state.instanceStatus = "online";
          state.status = "running";
          const result = { entityVersion: ++state.instanceVersion };
          await hooks.connected?.(result);
          return result;
        }
        assert.equal(input.kind, "instance_transition");
        await hooks.disconnecting?.();
        if (input.expectedVersion !== state.instanceVersion) throw new Error("Instance version changed");
        state.instanceStatus = input.status;
        return { entityVersion: ++state.instanceVersion };
      },
    },
    history: overrides.history ?? { async join() {}, async leave() {}, async replay() {}, async history() {} },
    signals: {
      async publish() {},
      connected(session) { live.set(session.run.instanceId, session); },
      disconnected(session) { live.delete(session.run.instanceId); },
    },
  });
  const message = {
    type: "agent_instance_connect", token: "test-token", identityId: "instance", name: "Agent",
    runtime: { kind: "codex", clientVersion: "0.16.698", protocolVersion: 2 },
    runContext: { runId: "run", executionKey: "execution", autoJoinChannelId: "channel", machineId: "machine", hostId: "host" },
  };
  const session = (binding) => ({
    principal: binding.principal, run: binding.run,
    connectedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(),
  });
  return { principal, state, port, message, session, commands, queries, live, hooks };
}

test("property: monotonic connection-generation fencing rejects every stale unregister, disconnect, and refresh", async () => {
  await forAll(0xfe4c1099, 30, async (rng) => {
    const f = fixture();
    const sessions = [];
    const steps = rng.int(4, 12);
    for (let step = 0; step < steps; step += 1) {
      const action = sessions.length === 0 ? "connect" : rng.pick(["connect", "refresh", "disconnect", "unregister"]);
      if (action === "connect") {
        const s = f.session(await f.port.authenticate(f.message));
        assert.equal(s.run.connectionVersion, f.state.instanceVersion);
        if (sessions.length > 0) assert.ok(s.run.connectionVersion > sessions.at(-1).run.connectionVersion);
        sessions.push(s);
        assert.equal(f.state.instanceStatus, "online");
      } else {
        const current = sessions.at(-1);
        const target = sessions.length > 1 && rng.bool(0.75) ? sessions[rng.int(0, sessions.length - 2)] : current;
        const isCurrent = target === current;
        if (action === "refresh") {
          if (isCurrent) await f.port.refresh("test-token", target);
          else await assert.rejects(f.port.refresh("test-token", target), /superseded/u);
        } else if (action === "unregister") {
          if (isCurrent && f.state.instanceStatus === "online") {
            assert.equal((await f.port.execute(target, { type: "unregister", requestId: `u-${step}` })).type, "unregistered");
            assert.equal(f.state.instanceStatus, "offline");
            sessions.length = 0;
          } else if (!isCurrent) {
            await assert.rejects(f.port.execute(target, { type: "unregister", requestId: `u-${step}` }), /version/i);
            assert.equal(f.state.instanceStatus, "online");
          }
        } else {
          await f.port.disconnected(target);
          if (isCurrent) {
            assert.equal(f.state.instanceStatus, "offline");
            sessions.length = 0;
          } else {
            assert.equal(f.state.instanceStatus, "online");
          }
        }
      }
    }
  });
});

test("connection fencing: legacy unregister, concurrent close/handshake races, hibernation restore, and foreign-cell refusal", async () => {
  // Legacy unregister without connectionVersion refuses without mutating DB; repository preserved across handshake.
  const f1 = fixture();
  f1.state.metadata.remoteRepo = "LambdaLabsHQ/xmatrix";
  const old = f1.session(await f1.port.authenticate(f1.message));
  const current = f1.session(await f1.port.authenticate(f1.message));
  assert.equal(current.run.repository, "LambdaLabsHQ/xmatrix");
  assert.notEqual(f1.commands[0].commandId, f1.commands[1].commandId);
  const legacySession = structuredClone(current);
  delete legacySession.run.connectionVersion;
  await assert.rejects(f1.port.execute(legacySession, { type: "unregister" }), /connectionVersion/);
  const qBefore = f1.queries.length;
  await f1.port.disconnected(old);
  assert.deepEqual([f1.queries.length, f1.state.instanceStatus], [qBefore, "online"]);

  // Reconnect during predecessor's DB close preserves live delivery and Human presence.
  const f2 = fixture();
  const changes = [];
  const t2 = new AgentInstanceRuntimeTransport(f2.port, 1000, (c) => changes.push(c.reason));
  const sOld = new FakeSocket(); t2.accept(sOld);
  await t2.handleFrame(sOld, JSON.stringify(f2.message));
  const reached = deferred(); const release = deferred();
  f2.hooks.disconnecting = async () => { reached.resolve(); await release.promise; };
  const closing = t2.handleClose(sOld, 1006, "timeout", false);
  await reached.promise;
  const sCur = new FakeSocket(); t2.accept(sCur);
  await t2.handleFrame(sCur, JSON.stringify(f2.message));
  release.resolve(); await closing;
  assert.deepEqual([f2.state.instanceStatus, f2.live.get("instance"), changes, t2.liveSessions().length], ["online", t2.session(sCur), ["connect", "connect"], 1]);

  // Hibernation wake restores live delivery without emitting a join; invalid connectionVersion or initialJoinSince rejected.
  const woken = new AgentInstanceRuntimeTransport(f2.port, 1000, (c) => changes.push(c.reason));
  const att = t2.hibernationAttachment(sCur);
  assert.equal(woken.rehydrate(sCur, att), true);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual([changes, f2.live.get("instance")], [["connect", "connect"], woken.session(sCur)]);
  for (const bad of [0, -1, 1.5, "2", Number.MAX_SAFE_INTEGER + 1]) {
    const inv = structuredClone(att); inv.session.run.connectionVersion = bad;
    assert.equal(parseAgentInstanceHibernationAttachment(inv), undefined);
  }
  const watermark = { snapshotAt: "2026-12-14T15:00:35.358Z", contentRevision: 2, snapshotFromSequence: 1, editedVersions: { "m-1": 2 } };
  const withSince = serializeAgentInstanceHibernationAttachment({
    ...att.session,
    run: { ...att.session.run, initialJoinSince: "2026-12-14T15:00:35.146Z", initialJoinWatermark: watermark },
  });
  const parsedSince = parseAgentInstanceHibernationAttachment(withSince);
  assert.deepEqual([parsedSince?.session.run.initialJoinSince, parsedSince?.session.run.initialJoinWatermark], ["2026-12-14T15:00:35.146Z", watermark]);
  assert.equal(parseAgentInstanceHibernationAttachment({ ...withSince, session: { ...withSince.session, run: { ...withSince.session.run, initialJoinSince: "not-a-date" } } }), undefined);

  // Legacy attachment without connectionVersion closes on refresh_auth to force clean reconnect; stale restore closes immediately.
  const legacyAtt = structuredClone(att); delete legacyAtt.session.run.connectionVersion;
  const staleRestore = new FakeSocket();
  assert.equal(t2.rehydrate(staleRestore, { ...att, session: { ...att.session, run: { ...att.session.run, connectionVersion: 1 } } }), true);
  assert.deepEqual([staleRestore.readyState, t2.session(staleRestore)], [3, undefined]);
  const fLeg = fixture();
  const tLeg = new AgentInstanceRuntimeTransport(fLeg.port);
  const sLeg = new FakeSocket();
  assert.equal(tLeg.rehydrate(sLeg, legacyAtt), true);
  await tLeg.handleFrame(sLeg, JSON.stringify({ type: "refresh_auth", token: "test-token" }));
  assert.equal(sLeg.readyState, 3);

  // Slower earlier handshake loses to newer authenticated connection.
  const f3 = fixture();
  const r3 = deferred(); const rel3 = deferred();
  f3.hooks.connected = async ({ entityVersion }) => { if (entityVersion === 2) { r3.resolve(); await rel3.promise; } };
  const t3 = new AgentInstanceRuntimeTransport(f3.port);
  const slow = new FakeSocket(); t3.accept(slow);
  const pending = t3.handleFrame(slow, JSON.stringify(f3.message));
  await r3.promise;
  const fast = new FakeSocket(); t3.accept(fast);
  await t3.handleFrame(fast, JSON.stringify(f3.message));
  rel3.resolve(); await pending;
  assert.deepEqual([t3.session(slow), t3.session(fast).run.connectionVersion, slow.sent.at(-1).type], [undefined, 3, "error"]);

  // Foreign/upgrade cell refusal claims no version and leaves live connection untouched; rejected handshake keeps healthy predecessor.
  const f4 = fixture();
  const healthySession = f4.session(await f4.port.authenticate(f4.message));
  const vBefore = f4.state.instanceVersion;
  for (const decision of ["foreign_cell", "upgrade_required"]) {
    const mis = new AgentInstanceRuntimeTransport(f4.port, 1000, undefined, undefined, () => decision);
    const sock = new FakeSocket(); mis.accept(sock);
    await mis.handleFrame(sock, JSON.stringify({ ...f4.message, requestId: decision }));
    assert.deepEqual([mis.session(sock), f4.state.instanceVersion], [undefined, vBefore]);
  }
  assert.equal((await f4.port.refresh("test-token", healthySession)).ownerUserId, "owner");

  // Setup failure phases emit diagnosticId without leaking private dependency text and clean up socket.
  for (const phase of ["relay.authenticate", "relay.bind_delivery", "relay.publish_presence"]) {
    const f = fixture();
    const fail = () => { throw new Error("PRIVATE_SENTINEL password=secret"); };
    if (phase === "relay.authenticate") f.port.authenticate = fail;
    if (phase === "relay.bind_delivery") f.port.connected = fail;
    const t = new AgentInstanceRuntimeTransport(f.port, 1000, phase === "relay.publish_presence" ? fail : undefined);
    const s = new FakeSocket(); t.accept(s);
    await t.handleFrame(s, JSON.stringify(f.message));
    const err = s.sent.at(-1);
    assert.deepEqual([err.type, err.failure.stage, s.readyState], ["error", phase, 3]);
    assert.match(err.failure.diagnosticId, /^diag_[a-f0-9-]{36}$/);
    assert.doesNotMatch(JSON.stringify(err), /PRIVATE_SENTINEL|password|secret/);
    await t.handleClose(s, 1011, "failed", false).catch(() => {});
    assert.equal(f.state.instanceStatus, "offline");
  }
});

test("HUB-C1/C2 binding failures report exact source/field once without values; inline joinChannel & edit catch-up dedup", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const cases = [
    ["connect_message", "token", (f) => { f.message.token = " "; }],
    ["connect_message", "agentId", (f) => { f.message.identityId = "PRIVATE_SENTINEL"; }],
    ["connect_message", "agentName", (f) => { f.message.name = "PRIVATE_SENTINEL"; }],
    ...[["runId", "runId"], ["executionKey", "executionKey"], ["channelId", "autoJoinChannelId"], ["machineId", "machineId"]].map(
      ([field, key]) => ["connect_message", field, (f) => { f.message.runContext[key] = "PRIVATE_SENTINEL"; }],
    ),
    ...["agentId", "channelId", "executionKey", "machineId"].map((field) => ["authority_snapshot", field, (f) => { f.principal[field] = "PRIVATE_SENTINEL"; }]),
    ["authority_binding", "runId", (f) => { f.state.id = "PRIVATE_SENTINEL"; }],
    ...["agentId", "executionKey", "channelId", "machineId", "instanceId", "status", "instanceStatus"].map((field) => [
      "authority_binding", field, (f) => {
        const auth = f.port.authenticate.bind(f.port);
        f.port.authenticate = async (...args) => {
          const b = await auth(...args);
          b.run[field] = field === "instanceId" ? "" : "PRIVATE_SENTINEL";
          return b;
        };
      },
    ]),
    ["refresh_principal", "ownerUserId", (f) => { f.principal.ownerUserId = "PRIVATE_SENTINEL"; }, true],
  ];
  let count = 0;
  for (const [source, field, corrupt, refresh = false] of cases) {
    const f = fixture();
    if (!refresh) corrupt(f);
    const tr = new AgentInstanceRuntimeTransport(f.port);
    const s = new FakeSocket(); tr.accept(s);
    await tr.handleFrame(s, JSON.stringify(f.message));
    if (refresh) {
      corrupt(f);
      await tr.handleFrame(s, JSON.stringify({ type: "refresh_auth", token: "test-token" }));
      assert.equal(tr.session(s).principal.ownerUserId, "owner");
    } else {
      assert.deepEqual([s.readyState, tr.session(s)], [3, undefined]);
    }
    const resp = s.sent.at(-1);
    assert.deepEqual([resp.failure.code, resp.failure.retryable], ["agent_run_binding_mismatch", false]);
    assert.doesNotMatch(JSON.stringify(resp), /PRIVATE_SENTINEL|agent_binding_/u);
    await sendErrorReports();
    const events = exceptionEvents(envelopes);
    assert.equal(events.length, ++count);
    const ev = events.at(-1);
    assert.deepEqual(ev.fingerprint, ["agent-run-binding", source, field]);
    assert.ok(sentryEventMetadata({ context: ev.extra }).includes(`Agent binding failure: ${source} · ${field}`));
    assert.doesNotMatch(JSON.stringify(ev), /PRIVATE_SENTINEL|test-token|owner@example/u);
  }
  assert.deepEqual(sentryEventMetadata({ context: { agent_binding_source: "PRIVATE_SENTINEL", agent_binding_field: "agentId" } }), []);

  // Inline joinChannel succeeds in one round trip and fails closed on foreign/malformed/refused connects.
  const joined = [];
  const fJoin = fixture({
    history: {
      async join(_s, m) { joined.push(m); return [{ type: "channel_joined", requestId: m.requestId, channelId: m.channelId, agent: { id: "instance", name: "Agent" } }]; },
      async leave() {}, async replay() {}, async history() {},
    },
  });
  const tJoin = new AgentInstanceRuntimeTransport(fJoin.port);
  const sJoin = new FakeSocket(); tJoin.accept(sJoin);
  await tJoin.handleFrame(sJoin, JSON.stringify({ ...fJoin.message, requestId: "c-1", joinChannel: { requestId: "j-1", channelId: "channel", historyLimit: 0, afterSequence: 12 } }));
  assert.ok(sJoin.sent[0].hubCapabilities.includes("connect_join_channel_v1"));
  assert.equal(sJoin.sent[1].type, "channel_joined");
  assert.equal(joined[0].afterSequence, 12);

  for (const badJoin of [
    { requestId: "j-foreign", channelId: "other-channel", historyLimit: 0 },
    { requestId: "j-bad", channelId: "channel", historyLimit: "nan", extra: true },
  ]) {
    const f = fixture(); const tr = new AgentInstanceRuntimeTransport(f.port); const s = new FakeSocket(); tr.accept(s);
    await tr.handleFrame(s, JSON.stringify({ ...f.message, joinChannel: badJoin }));
    assert.deepEqual([s.readyState, s.sent[1].type, s.sent[1].requestId], [1, "error", badJoin.requestId]);
  }
  let joinCalled = false;
  const fRef = fixture();
  const origExec = fRef.port.execute.bind(fRef.port);
  fRef.port.execute = async (s, m) => { if (m.type === "join_channel") joinCalled = true; return origExec(s, m); };
  const tRef = new AgentInstanceRuntimeTransport(fRef.port, undefined, undefined, undefined, () => ({ allowed: false, code: "wrong_cell", retryAfterMs: 100 }));
  const sRef = new FakeSocket(); tRef.accept(sRef);
  await tRef.handleFrame(sRef, JSON.stringify({ ...fRef.message, joinChannel: { requestId: "j-ref", channelId: "channel", historyLimit: 0 } }));
  assert.equal(joinCalled, false);

  // Live edit + join_channel catch-up deduplicate same (messageId, entityVersion) in both orders + silent v4 wakeEntityVersion.
  const editedMsg = {
    messageId: "m-1", channelId: "channel", sequence: 1, entityVersion: 2,
    from: { kind: "user", label: "Daniel", userId: "owner", email: "owner@example.test" },
    editedBy: { kind: "user", label: "Daniel", userId: "owner", email: "owner@example.test" },
    body: "OpenNext?", sentAt: "2026-12-14T15:00:33.007Z", editedAt: "2026-12-14T15:00:36.112Z",
  };
  const editHarness = () => {
    const f = fixture();
    const orig = f.port.execute.bind(f.port);
    f.port.execute = async (s, m) => m.type === "join_channel"
      ? [{ type: "channel_joined", requestId: m.requestId, channelId: m.channelId, agent: { id: "instance", name: "Agent" } },
        { type: "channel_message_updated", channelId: m.channelId, message: editedMsg },
        { type: "channel_message_received", message: editedMsg, ackRequired: true, interruptRequested: true, steerAllowed: true }]
      : orig(s, m);
    const tr = new AgentInstanceRuntimeTransport(f.port); const s = new FakeSocket(); tr.accept(s);
    return { f, tr, s };
  };
  const a = editHarness();
  await a.tr.handleFrame(a.s, JSON.stringify(a.f.message));
  a.tr.deliverChannelMessage({ ...editedMsg, deliveryKind: "update", wakeAllLiveAgents: true });
  await a.tr.handleFrame(a.s, JSON.stringify({ type: "join_channel", requestId: "ja", channelId: "channel", historyLimit: 0, afterSequence: 2 }));
  assert.equal(a.s.sent.filter((m) => m.type === "channel_message_received").length, 1);

  const b = editHarness();
  await b.tr.handleFrame(b.s, JSON.stringify({ ...b.f.message, joinChannel: { requestId: "jb", channelId: "channel", historyLimit: 0, afterSequence: 2 } }));
  b.tr.deliverChannelMessage({ ...editedMsg, deliveryKind: "update", wakeAllLiveAgents: true });
  assert.equal(b.s.sent.filter((m) => m.type === "channel_message_received").length, 1);
  b.tr.deliverChannelMessage({ ...editedMsg, entityVersion: 3, body: "v3", editedAt: "2026-12-14T15:00:42.000Z", deliveryKind: "update", wakeAllLiveAgents: true });
  const silentV4 = { ...editedMsg, entityVersion: 4, body: "v4 silent", editedAt: "2026-12-14T15:00:43.000Z" };
  b.f.port.execute = async (_s, m) => m.type === "join_channel"
    ? [{ type: "channel_joined", requestId: m.requestId, channelId: m.channelId, agent: { id: "instance", name: "Agent" }, pendingEditCatchupCount: 2 },
      { type: "channel_message_updated", channelId: m.channelId, message: silentV4 },
      { type: "channel_message_received", message: silentV4, wakeEntityVersion: 3, ackRequired: true, interruptRequested: true, steerAllowed: true }]
    : undefined;
  await b.tr.handleFrame(b.s, JSON.stringify({ type: "join_channel", requestId: "jv4", channelId: "channel", historyLimit: 0, afterSequence: 2 }));
  assert.equal(b.s.sent.filter((m) => m.type === "channel_message_received").length, 2);
  assert.equal(b.s.sent.find((m) => m.type === "channel_joined" && m.requestId === "jv4")?.pendingEditCatchupCount, 1);
});

test("HUB-HR/HS concurrent stop recovery, Run read recovery, presence command routing, and unregister terminality", async (t) => {
  // HUB-HR/HS: reconnect racing stop returns ordinary agent_run_not_live without console.error; 403/uncommitted/committed recovery.
  const errors = [];
  const warns = [];
  t.mock.method(console, "error", (...a) => errors.push(a));
  t.mock.method(console, "warn", (...a) => warns.push(a));
  const onlineF = (transition) => {
    const f = fixture();
    f.state.status = "running"; f.state.instanceStatus = "online"; f.state.instanceVersion = 2;
    f.port.dependencies.runtime.transition = transition;
    return f;
  };
  for (const [label, code, expectedQ] of [["typed", "agent_run_not_live", 1], ["legacy-conflict", "conflict", 2]]) {
    errors.length = 0; warns.length = 0;
    const f = onlineF(async () => { f.state.status = "stopping"; throw new RuntimeControlError(code, 409, "terminal"); });
    const tr = new AgentInstanceRuntimeTransport(f.port); const s = new FakeSocket(); tr.accept(s);
    await tr.handleFrame(s, JSON.stringify({ ...f.message, requestId: label }));
    assert.deepEqual([s.readyState, s.sent.at(-1).failure.code, f.queries.length, errors.length], [3, "agent_run_not_live", expectedQ, 0]);
    assert.deepEqual(warns.map(([m]) => m), ["xMatrix runtime product rejection", "xMatrix runtime failure stage"]);
  }
  await assert.rejects(onlineF(async () => { throw new RuntimeControlError("registration_revoked", 403, "revoked"); }).port.authenticate(fixture().message), (e) => e.code === "registration_revoked" && e.status === 403);
  await assert.rejects(onlineF(async () => { throw new Error("transient before commit"); }).port.authenticate(fixture().message), /transient before commit/u);
  const committed = onlineF(async () => { committed.state.instanceVersion = 3; throw new Error("reply lost"); });
  assert.equal((await committed.port.authenticate(committed.message)).run.connectionVersion, 3);

  // queryAgentInstanceRun read recovery: 3 attempts on code-less pg timeout, non-retryable / 53300 / circuit-open stop immediately, revalidates terminal/execution.
  const binding = { runId: "run:sched", ownerUserId: "owner" };
  const timeout = () => new Error("Query read timeout");
  const makeRt = (respond) => { const calls = []; return { calls, runtime: { async getRun(i) { calls.push(i); return respond(calls.length); } } }; };

  const ok = makeRt((n) => (n < 3 ? (() => { throw timeout(); })() : { run: { runId: binding.runId, status: "running", version: 9 } }));
  assert.equal((await queryAgentInstanceRun(ok.runtime, binding)).run.version, 9);
  assert.equal(ok.calls.length, 3);

  const fail = makeRt(() => { throw timeout(); });
  await assert.rejects(queryAgentInstanceRun(fail.runtime, binding), (e) => runtimeOperationFailure(e).code === "postgres_runtime_unavailable" && runtimeOperationFailure(e).retryable === true);
  assert.equal(fail.calls.length, 3);

  const refused = () => Object.assign(new Error("no slots"), { code: "53300" });
  const pool = retryPool(/single_read/u, [refused(), refused()]);
  const db = createAuthorityDatabase({ connectionString: "postgres://fixture", shardId: "shard-0", poolFactory: pool.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") });
  await assert.rejects(queryAgentInstanceRun(makeRt(() => db.transaction({ requestId: "t", operation: "r", statement: "single_read" }, (tx) => tx.query({ name: "space_placement_resolve_v1", text: "SELECT 1", maxRows: 1 }))).runtime, binding), { code: "53300" });
  assert.equal(pool.checkouts.length, 2);
  const circuit = makeRt(() => { throw new DatabaseCircuitOpenError("shard-0", 5000); });
  await assert.rejects(queryAgentInstanceRun(circuit.runtime, binding), DatabaseCircuitOpenError);
  assert.equal(circuit.calls.length, 1);

  const denied = makeRt((n) => { throw n === 1 ? timeout() : new RuntimeControlError("forbidden", 403, "private"); });
  await assert.rejects(queryAgentInstanceRun(denied.runtime, binding), (e) => e.code === "forbidden");
  assert.equal(denied.calls.length, 2);

  for (const err of [new RuntimeControlError("not_found", 404, "missing", true), new RuntimeControlError("postgres_runtime_unavailable", 503, "down", false), Object.assign(new Error("col"), { code: "42703" })]) {
    const r = makeRt(() => { throw err; });
    await assert.rejects(queryAgentInstanceRun(r.runtime, binding), (e) => e === err);
    assert.equal(r.calls.length, 1);
  }

  for (const changed of ["terminal", "execution"]) {
    const principal = { ...binding, channelId: "channel", spaceId: "space", agentId: "agent", agentName: "Agent", executionKey: "execution", machineId: "machine", hostId: "host" };
    const run = { id: binding.runId, runId: binding.runId, channelId: "channel", status: changed === "terminal" ? "failed" : "running", metadata: { executionKey: changed === "execution" ? "successor" : "execution", machineId: "machine", hostId: "host" } };
    const rt = makeRt((n) => { if (n === 1) throw timeout(); return { run }; });
    const transitions = [];
    const port = new PostgresAgentInstancePort({
      authenticate: async () => ({ id: "owner", email: "owner@example.test", agentRun: principal }),
      runtime: { ...rt.runtime, async transition(c) { transitions.push(c); return {}; } },
      history: { async join() {}, async leave() {}, async replay() {}, async history() {} },
      signals: { async publish() {} },
    });
    await assert.rejects(port.authenticate({ type: "agent_instance_connect", token: "fixture", identityId: "agent", name: "Agent" }), (e) => e.failure?.code === (changed === "terminal" ? "agent_run_not_live" : "agent_run_binding_mismatch"));
    assert.deepEqual([rt.calls.length, transitions.length], [2, 0]);
  }

  // Presence command routing & unregister terminality.
  for (const atomic of [true, false]) {
    const cmd = agentInstancePresenceCommand({ atomicInstanceConnect: atomic, commandId: "c1", principal: { ownerUserId: "o1", spaceId: "s1", channelId: "ch1" }, instanceId: "i1", expectedVersion: 3, at: "2026-09-06T00:00:00.000Z" });
    assert.deepEqual([cmd.kind, cmd.status, cmd.spaceId, cmd.expectedVersion], [atomic ? "instance_connect" : "instance_transition", atomic ? undefined : "online", "s1", 3]);
  }
  const off = agentInstancePresenceCommand({ atomicInstanceConnect: false, commandId: "off:i1:4", principal: { ownerUserId: "o1", spaceId: "s1", channelId: "ch1" }, instanceId: "i1", expectedVersion: 4, at: "2026-09-11T11:00:00.000Z", status: "offline" });
  assert.deepEqual([off.status, off.terminal], ["offline", undefined]);
  assert.deepEqual(
    [
      agentInstanceUnregisterIsTerminal({ routedAs: "agent_mention" }),
      agentInstanceUnregisterIsTerminal({ routedAs: "agent_mention_spawn", spawnControlId: "sc" }),
      agentInstanceUnregisterIsTerminal({ routedAs: "agent_mention_spawn" }),
      agentInstanceUnregisterIsTerminal({ spawnControlId: " " }),
    ],
    [true, false, true, true],
  );
});
