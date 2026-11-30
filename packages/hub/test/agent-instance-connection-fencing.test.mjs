import assert from "node:assert/strict";
import { test } from "node:test";

// The port receives all operational dependencies below. Platform classes are
// imported by its production factory but must never execute in these tests.
// Resolve only: a synchronous load hook cannot forward tsx CommonJS loads
// whose source is supplied asynchronously (notably pg on Node 22).
import {
  PostgresAgentInstancePort,
} from "../src/runtime-transport/postgres-agent-instance-port.ts";
import {
  AgentInstanceRuntimeTransport,
} from "../src/runtime-transport/agent-instance-port.ts";
import {
  parseAgentInstanceHibernationAttachment,
} from "../src/runtime-transport/agent-instance-hibernation.ts";

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

class Socket {
  readyState = 1;
  sent = [];
  send(frame) { this.sent.push(JSON.parse(frame)); }
  close() { this.readyState = 3; }
}

function fixture() {
  const principal = { ownerUserId: "owner", agentId: "instance", agentName: "Agent",
    spaceId: "space", runId: "run", executionKey: "execution", channelId: "channel",
    machineId: "machine", hostId: "host" };
  const state = { id: "run", channelId: "channel", status: "starting",
    instanceId: "instance", instanceStatus: "offline", instanceVersion: 1,
    metadata: { executionKey: "execution", machineId: "machine", hostId: "host" } };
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
    history: { async join() {}, async leave() {}, async replay() {}, async history() {} },
    signals: {
      async publish() {},
      connected(session) { live.set(session.run.instanceId, session); },
      disconnected(session) { live.delete(session.run.instanceId); },
    },
  });
  const message = { type: "agent_instance_connect", token: "test-token", identityId: "instance",
    name: "Agent", runtime: { kind: "codex", clientVersion: "0.16.698", protocolVersion: 2 },
    runContext: { runId: "run", executionKey: "execution", autoJoinChannelId: "channel",
      machineId: "machine", hostId: "host" } };
  const session = (binding) => ({ principal: binding.principal, run: binding.run,
    connectedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString() });
  return { principal, state, port, message, session, commands, queries, live, hooks };
}

test("unregister carries its connection version and cannot stop a successor", async () => {
  const f = fixture();
  const old = f.session(await f.port.authenticate(f.message));
  const current = f.session(await f.port.authenticate(f.message));
  await assert.rejects(f.port.execute(old, { type: "unregister", requestId: "old" }), /version/i);
  assert.equal(f.state.instanceStatus, "online");
  const response = await f.port.execute(current, { type: "unregister", requestId: "current" });
  assert.equal(response.type, "unregistered");
  assert.equal(f.commands.at(-1).expectedVersion, current.run.connectionVersion);
  assert.equal(f.state.instanceStatus, "offline");
});

test("a legacy unregister cannot borrow the current connection version", async () => {
  const f = fixture();
  const session = f.session(await f.port.authenticate(f.message));
  delete session.run.connectionVersion;
  const count = f.commands.length;
  await assert.rejects(f.port.execute(session, { type: "unregister" }), /connectionVersion/);
  assert.equal(f.commands.length, count);
  assert.equal(f.state.instanceStatus, "online");
});

test("every handshake claims its own version; stale close and refresh cannot adopt the successor", async () => {
  const f = fixture();
  f.state.metadata.remoteRepo = "LambdaLabsHQ/xmatrix";
  const old = f.session(await f.port.authenticate(f.message));
  const current = f.session(await f.port.authenticate(f.message));
  assert.equal(current.run.repository, "LambdaLabsHQ/xmatrix");
  assert.equal(old.run.connectionVersion, 2);
  assert.equal(current.run.connectionVersion, 3);
  assert.notEqual(f.commands[0].commandId, f.commands[1].commandId);
  const reads = f.queries.length;
  await f.port.disconnected(old);
  assert.equal(f.commands.at(-1).expectedVersion, 2);
  assert.equal(f.queries.length, reads, "disconnect must not borrow the current database version");
  assert.equal(f.state.instanceStatus, "online");
  const commandCount = f.commands.length;
  await assert.rejects(f.port.refresh("test-token", old), /superseded/u);
  await f.port.refresh("test-token", current);
  assert.equal(f.commands.length, commandCount, "token refresh must not claim another connection");
  await f.port.disconnected(current);
  assert.equal(f.state.instanceStatus, "offline");
});

test("reconnect during the predecessor's database close preserves live delivery and Human presence", async () => {
  const f = fixture();
  const changes = [];
  const transport = new AgentInstanceRuntimeTransport(f.port, 1000, (change) => { changes.push(change.reason); });
  const old = new Socket(); transport.accept(old);
  await transport.handleFrame(old, JSON.stringify(f.message));
  const reached = deferred(); const release = deferred();
  f.hooks.disconnecting = async () => { reached.resolve(); await release.promise; };
  const closing = transport.handleClose(old, 1006, "registration timed out", false);
  await reached.promise;
  const current = new Socket(); transport.accept(current);
  await transport.handleFrame(current, JSON.stringify(f.message));
  release.resolve(); await closing;
  assert.equal(f.state.instanceStatus, "online");
  assert.equal(f.live.get("instance"), transport.session(current));
  assert.deepEqual(changes, ["connect", "connect"]);
  assert.equal(transport.liveSessions().length, 1);
});

test("a socket restored from hibernation keeps its Instance's presence instead of announcing a join", async () => {
  const f = fixture();
  const changes = [];
  const record = (change) => { changes.push(change.reason); };
  const awake = new AgentInstanceRuntimeTransport(f.port, 1000, record);
  const socket = new Socket(); awake.accept(socket);
  await awake.handleFrame(socket, JSON.stringify(f.message));
  assert.deepEqual(changes, ["connect"]);
  // Any frame wakes a hibernated object into a fresh transport.
  const woken = new AgentInstanceRuntimeTransport(f.port, 1000, record);
  assert.equal(woken.rehydrate(socket, awake.hibernationAttachment(socket)), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(changes, ["connect"], "a wake is not a join");
  assert.equal(f.live.get("instance"), woken.session(socket), "live delivery is bound again");
});

test("a slower earlier handshake cannot replace the newer authenticated connection", async () => {
  const f = fixture();
  const reached = deferred(); const release = deferred();
  f.hooks.connected = async ({ entityVersion }) => {
    if (entityVersion === 2) { reached.resolve(); await release.promise; }
  };
  const transport = new AgentInstanceRuntimeTransport(f.port);
  const old = new Socket(); transport.accept(old);
  const connecting = transport.handleFrame(old, JSON.stringify(f.message));
  await reached.promise;
  const current = new Socket(); transport.accept(current);
  await transport.handleFrame(current, JSON.stringify(f.message));
  release.resolve(); await connecting;
  assert.equal(transport.session(old), undefined);
  assert.equal(transport.session(current).run.connectionVersion, 3);
  assert.equal(old.sent.at(-1).type, "error");
  assert.equal(f.live.get("instance"), transport.session(current));
});

test("hibernation retains connection ownership and legacy attachments cannot borrow it", async () => {
  const f = fixture();
  const transport = new AgentInstanceRuntimeTransport(f.port);
  const socket = new Socket(); transport.accept(socket);
  await transport.handleFrame(socket, JSON.stringify(f.message));
  const attachment = transport.hibernationAttachment(socket);
  const parsed = parseAgentInstanceHibernationAttachment(attachment);
  assert.equal(parsed.session.run.connectionVersion, 2);
  for (const bad of [0, -1, 1.5, "2", Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = structuredClone(attachment); invalid.session.run.connectionVersion = bad;
    assert.equal(parseAgentInstanceHibernationAttachment(invalid), undefined);
  }
  const legacy = structuredClone(attachment); delete legacy.session.run.connectionVersion;
  assert.ok(parseAgentInstanceHibernationAttachment(legacy));
  const count = f.commands.length;
  await f.port.disconnected(legacy.session);
  assert.equal(f.commands.length, count);
  assert.equal(f.state.instanceStatus, "online");
  const successor = new Socket(); transport.accept(successor);
  await transport.handleFrame(successor, JSON.stringify(f.message));
  const staleRestore = new Socket();
  assert.equal(transport.rehydrate(staleRestore, attachment), true);
  assert.equal(staleRestore.readyState, 3);
  assert.equal(transport.session(staleRestore), undefined);
  const legacyRestore = new Socket();
  assert.equal(transport.rehydrate(legacyRestore, legacy), true);
  assert.equal(transport.session(legacyRestore), undefined);
  assert.equal(transport.session(successor).run.connectionVersion, 3);
});

test("mismatched or terminal Run credentials cannot claim a connection generation", async () => {
  const f = fixture();
  f.principal.executionKey = "wrong-execution";
  await assert.rejects(f.port.authenticate(f.message), /does not match/u);
  assert.equal(f.commands.length, 0);
  f.principal.executionKey = "execution";
  f.state.status = "stopped";
  await assert.rejects(f.port.authenticate(f.message), error => error.failure?.code === "agent_run_not_live");
  assert.equal(f.commands.length, 0);
});

test("a legacy restored socket refreshes through a new handshake without reviving state in token refresh", async () => {
  const f = fixture();
  const original = new AgentInstanceRuntimeTransport(f.port);
  const old = new Socket(); original.accept(old);
  await original.handleFrame(old, JSON.stringify(f.message));
  const attachment = original.hibernationAttachment(old);
  delete attachment.session.run.connectionVersion;
  // A pre-fix close has left the retained socket's durable row offline.
  f.state.instanceStatus = "offline";
  f.state.instanceVersion = 3;
  const restored = new AgentInstanceRuntimeTransport(f.port);
  const socket = new Socket();
  assert.equal(restored.rehydrate(socket, attachment), true);
  const count = f.commands.length;
  await restored.handleFrame(socket, JSON.stringify({ type: "refresh_auth", token: "test-token" }));
  assert.equal(socket.readyState, 3, "existing CLIs reconnect on transport close without restarting the provider");
  assert.equal(f.commands.length, count);
  assert.equal(f.state.instanceStatus, "offline");
  await restored.handleClose(socket, 1012, "refresh claim", true);
  const successor = new Socket(); restored.accept(successor);
  await restored.handleFrame(successor, JSON.stringify(f.message));
  assert.equal(restored.session(successor).run.connectionVersion, 4);
  assert.equal(f.state.instanceStatus, "online");
});


test("registration failures identify the actual phase without exposing dependency text", async () => {
  for (const phase of ["relay.authenticate", "relay.bind_delivery", "relay.publish_presence"]) {
    const f = fixture();
    const fail = () => { throw new Error("PRIVATE_CONNECTION_SENTINEL password=secret"); };
    if (phase === "relay.authenticate") f.port.authenticate = fail;
    if (phase === "relay.bind_delivery") f.port.connected = fail;
    const transport = new AgentInstanceRuntimeTransport(f.port, 1000,
      phase === "relay.publish_presence" ? fail : undefined);
    const socket = new Socket(); transport.accept(socket);
    await transport.handleFrame(socket, JSON.stringify(f.message));
    const error = socket.sent.at(-1);
    assert.equal(error.type, "error");
    assert.equal(error.failure.stage, phase);
    assert.equal(socket.readyState, 3, "failed setup cannot leave a usable half-initialized socket");
    await transport.handleClose(socket, 1011, "Agent connection setup failed", false).catch(() => {});
    assert.equal(transport.session(socket), undefined);
    assert.equal(f.state.instanceStatus, "offline");
    assert.match(error.failure.diagnosticId, /^diag_[a-f0-9-]{36}$/);
    assert.doesNotMatch(JSON.stringify(error), /PRIVATE_CONNECTION_SENTINEL|password|secret/);
  }
});


test("a rejected new handshake closes only that socket and preserves a healthy predecessor", async () => {
  const f = fixture();
  const transport = new AgentInstanceRuntimeTransport(f.port);
  const healthy = new Socket(); transport.accept(healthy);
  await transport.handleFrame(healthy, JSON.stringify(f.message));
  f.port.authenticate = async () => { throw new Error("unavailable"); };
  const failed = new Socket(); transport.accept(failed);
  await transport.handleFrame(failed, JSON.stringify(f.message));
  assert.equal(failed.readyState, 3);
  await transport.handleClose(failed, 1011, "Agent connection setup failed", false);
  assert.equal(healthy.readyState, 1);
  assert.equal(transport.session(healthy).run.instanceId, "instance");
  assert.equal(f.state.instanceStatus, "online");
});

test("a handshake refused for another owner's cell claims nothing, so the owner's live connection keeps its version", async () => {
  const f = fixture();
  const healthy = f.session(await f.port.authenticate(f.message));
  const claimed = f.state.instanceVersion;
  const commands = f.commands.length;
  const misrouted = new AgentInstanceRuntimeTransport(f.port, 1000, undefined, undefined, false, () => "foreign_cell");
  const socket = new Socket();
  misrouted.accept(socket);
  await misrouted.handleFrame(socket, JSON.stringify({ ...f.message, requestId: "misrouted" }));
  assert.equal(misrouted.session(socket), undefined);
  assert.equal(socket.sent.at(-1).failure.code, "runtime_cell_foreign");
  assert.equal(f.state.instanceVersion, claimed);
  assert.equal(f.commands.length, commands, "no connect was claimed for the refused socket");
  assert.equal((await f.port.refresh("test-token", healthy)).ownerUserId, "owner", "the live connection is not fenced");
  // A socket that named no owner is told to upgrade, and claims nothing either.
  const ownerless = new AgentInstanceRuntimeTransport(f.port, 1000, undefined, undefined, false, () => "upgrade_required");
  const legacy = new Socket();
  ownerless.accept(legacy);
  await ownerless.handleFrame(legacy, JSON.stringify({ ...f.message, requestId: "ownerless" }));
  assert.equal(ownerless.session(legacy), undefined);
  assert.equal(f.state.instanceVersion, claimed);
});

// Existing fencing tests protect connection ownership, but did not prove that
// a refused binding identifies its failed comparison in one private-safe report.
test("binding failures retain their source and field once, without compared values (HUB-C1/C2)", async (t) => {
  const { captureErrorReports, exceptionEvents } = await import("./support/error-reports.mjs");
  const { sendErrorReports } = await import("@xmatrix/protocol/error-reporting");
  const { sentryEventMetadata } = await import("../src/connectors/actions/sentry-event-metadata.ts");
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const cases = [
    ["connect_message", "token", f => { f.message.token = " "; }],
    ["connect_message", "agentId", f => { f.message.identityId = "PRIVATE_SENTINEL"; }],
    ["connect_message", "agentName", f => { f.message.name = "PRIVATE_SENTINEL"; }],
    ...[["runId", "runId"], ["executionKey", "executionKey"], ["channelId", "autoJoinChannelId"],
      ["machineId", "machineId"]].map(([field, contextKey]) => ["connect_message", field,
      f => { f.message.runContext[contextKey] = "PRIVATE_SENTINEL"; }]),
    ...["agentId", "channelId", "executionKey", "machineId"].map(field => ["authority_snapshot", field,
      f => { f.principal[field] = "PRIVATE_SENTINEL"; }]),
    ["authority_binding", "runId", f => { f.state.id = "PRIVATE_SENTINEL"; }],
    ...["agentId", "executionKey", "channelId", "machineId", "instanceId", "status", "instanceStatus"].map(field =>
      ["authority_binding", field, f => {
        const authenticate = f.port.authenticate.bind(f.port);
        f.port.authenticate = async (...args) => {
          const binding = await authenticate(...args);
          binding.run[field] = field === "instanceId" ? "" : "PRIVATE_SENTINEL";
          return binding;
        };
      }]),
    ["refresh_principal", "ownerUserId", f => { f.principal.ownerUserId = "PRIVATE_SENTINEL"; }, true],
  ];
  let count = 0;
  for (const [source, field, corrupt, refresh = false] of cases) {
    const f = fixture();
    if (!refresh) corrupt(f);
    const transport = new AgentInstanceRuntimeTransport(f.port);
    const socket = new Socket(); transport.accept(socket);
    await transport.handleFrame(socket, JSON.stringify(f.message));
    if (refresh) {
      corrupt(f);
      await transport.handleFrame(socket, JSON.stringify({ type: "refresh_auth", token: "test-token" }));
      assert.equal(transport.session(socket).principal.ownerUserId, "owner", "refused refresh cannot replace the principal");
    } else {
      assert.equal(socket.readyState, 3);
      assert.equal(transport.session(socket), undefined);
    }
    assert.equal(socket.sent.length, refresh ? 2 : 1);
    const response = socket.sent.at(-1);
    assert.equal(response.failure.code, "agent_run_binding_mismatch");
    assert.equal(response.failure.retryable, false);
    assert.equal(response.message, "Agent credential does not match the live Authority run");
    assert.doesNotMatch(JSON.stringify(response), /PRIVATE_SENTINEL|agent_binding_/u);
    await sendErrorReports();
    const events = exceptionEvents(envelopes);
    assert.equal(events.length, ++count, `${source}/${field}: exactly one event`);
    const event = events.at(-1);
    assert.deepEqual(event.fingerprint, ["agent-run-binding", source, field]);
    assert.equal(event.extra.diagnosticId, response.failure.diagnosticId);
    const metadata = sentryEventMetadata({ context: event.extra });
    assert.ok(metadata.includes(`Agent binding failure: ${source} · ${field}`));
    assert.doesNotMatch(JSON.stringify(event), /PRIVATE_SENTINEL|test-token|owner@example/u);
  }
  for (const extra of [{ agent_binding_source: "PRIVATE_SENTINEL", agent_binding_field: "agentId" },
    { agent_binding_source: "connect_message", agent_binding_field: "PRIVATE_SENTINEL" }]) {
    assert.deepEqual(sentryEventMetadata({ context: extra }), []);
  }
});

test("agent_instance_connect with joinChannel advertises connect_join_channel_v1 and joins in the same round trip", async () => {
  const joined = [];
  const f = fixture();
  const port = new PostgresAgentInstancePort({
    atomicInstanceConnect: true,
    authenticate: async () => ({ id: "owner", email: "owner@example.test", agentRun: f.principal }),
    runtime: {
      async getRun() { return { run: structuredClone(f.state) }; },
      async transition(input) {
        if (input.kind === "instance_connect") {
          f.state.instanceStatus = "online";
          f.state.status = "running";
          return { entityVersion: ++f.state.instanceVersion };
        }
        return { entityVersion: ++f.state.instanceVersion };
      },
    },
    history: {
      async join(_session, message) {
        joined.push(message);
        return [{
          type: "channel_joined",
          requestId: message.requestId,
          channelId: message.channelId,
          agent: { id: "instance", name: "Agent" },
        }];
      },
      async leave() {},
      async replay() {},
      async history() {},
    },
    signals: { async publish() {}, connected() {}, disconnected() {} },
  });
  const transport = new AgentInstanceRuntimeTransport(port);
  const socket = new Socket();
  transport.accept(socket);
  await transport.handleFrame(socket, JSON.stringify({
    ...f.message,
    requestId: "connect-1",
    joinChannel: { requestId: "join-1", channelId: "channel", historyLimit: 0, afterSequence: 12 },
  }));
  assert.equal(socket.readyState, 1);
  assert.equal(socket.sent.length, 2);
  assert.equal(socket.sent[0].type, "agent_instance_connected");
  assert.ok(socket.sent[0].hubCapabilities.includes("connect_join_channel_v1"));
  assert.deepEqual(socket.sent[1], {
    type: "channel_joined",
    requestId: "join-1",
    channelId: "channel",
    agent: { id: "instance", name: "Agent" },
  });
  assert.deepEqual(joined, [{
    type: "join_channel",
    requestId: "join-1",
    channelId: "channel",
    historyLimit: 0,
    afterSequence: 12,
  }]);
});

test("inline joinChannel fails closed on foreign channels, malformed payloads, and refused connects", async () => {
  // Foreign channel: fails closed with an error frame on the live authenticated socket.
  const f1 = fixture();
  const t1 = new AgentInstanceRuntimeTransport(f1.port);
  const s1 = new Socket(); t1.accept(s1);
  await t1.handleFrame(s1, JSON.stringify({
    ...f1.message,
    joinChannel: { requestId: "join-foreign", channelId: "other-channel", historyLimit: 0 },
  }));
  assert.equal(s1.readyState, 1);
  assert.equal(s1.sent.length, 2);
  assert.equal(s1.sent[0].type, "agent_instance_connected");
  assert.equal(s1.sent[1].type, "error");
  assert.equal(s1.sent[1].requestId, "join-foreign");

  // Malformed joinChannel payload: rejected with error frame, socket stays connected.
  const f2 = fixture();
  const t2 = new AgentInstanceRuntimeTransport(f2.port);
  const s2 = new Socket(); t2.accept(s2);
  await t2.handleFrame(s2, JSON.stringify({
    ...f2.message,
    joinChannel: { requestId: "join-bad", channelId: "channel", historyLimit: "not-a-number", extra: true },
  }));
  assert.equal(s2.readyState, 1);
  assert.equal(s2.sent.length, 2);
  assert.equal(s2.sent[1].type, "error");
  assert.equal(s2.sent[1].requestId, "join-bad");

  // Refused connect: inline joinChannel must never execute.
  let joinCalled = false;
  const f3 = fixture();
  const t3 = new AgentInstanceRuntimeTransport(
    Object.assign(f3.port, {}),
    undefined, undefined, undefined, false,
    () => ({ allowed: false, code: "wrong_cell", retryAfterMs: 100 }),
  );
  const origExecute = f3.port.execute.bind(f3.port);
  f3.port.execute = async (session, message) => {
    if (message.type === "join_channel") joinCalled = true;
    return origExecute(session, message);
  };
  const s3 = new Socket(); t3.accept(s3);
  await t3.handleFrame(s3, JSON.stringify({
    ...f3.message,
    joinChannel: { requestId: "join-refused", channelId: "channel", historyLimit: 0 },
  }));
  assert.equal(joinCalled, false);
});
