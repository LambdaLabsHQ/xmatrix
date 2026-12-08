import assert from "node:assert/strict";
import test from "node:test";

import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { createAuthorityDatabase } from "@xmatrix/db";

import {
  channelAgentPresenceDeliveryBody,
  parseChannelAgentPresenceDelivery,
} from "../src/runtime-transport/channel-agent-presence-delivery.ts";
import {
  AgentInstanceRuntimeTransport,
  REPROJECT_MACHINE_CONCURRENCY,
} from "../src/runtime-transport/agent-instance-port.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { agentInstanceAttachment, AttachedSocket, FakeSocket, productionAgentInstanceTransport } from "./support/runtime-transport.mjs";

const channelId = "channel-1";
const instanceId = "channel-1:1";

/** The record the database answers for a written report at `sequence`. */
function record(sequence, status = "busy") {
  return {
    id: instanceId, channelId, channelInstanceId: "1", label: "Agent:1", agentName: "Agent",
    registration: { ownerUserId: "user-1", machineId: "machine-1", harness: "codex" },
    connectedAt: "2026-11-06T19:00:00.000Z", lastSeenAt: "2026-11-06T19:00:00.000Z", status,
    revision: { version: 3, sequence },
  };
}

/** A runtime that answers each ordered presentation write with its record. */
function recordingRuntime() {
  const writes = [];
  return { writes, runtime: {
    async getRun() { throw Error("unexpected Run read"); },
    async transition(command) {
      if (command.kind !== "instance_presentation") throw Error("unexpected Instance transition");
      writes.push(command);
      return { instanceId: command.instanceId, recorded: true,
        ...(command.ordering ? { record: record(command.ordering.presenceSequence, command.status) } : {}) };
    },
    async holdUsageLimit() { throw Error("unexpected usage-limit hold"); },
  } };
}

function connection(run = {}) {
  const authority = recordingRuntime();
  const { factory, transport } = productionAgentInstanceTransport(authority.runtime);
  const socket = new FakeSocket();
  assert.equal(transport.rehydrate(socket, agentInstanceAttachment({
    run: { instanceId, connectionVersion: 3, ...run },
  })), true);
  return { factory, transport, socket, writes: authority.writes };
}

const report = (fields) => JSON.stringify({ type: "presence_update", ...fields });

test("each report is the connection's next: it is written in order and the count survives hibernation", async () => {
  const { transport, socket, writes } = connection({ presenceSequence: 7 });
  await transport.handleFrame(socket, report({ status: "busy", model: "gpt" }));
  await transport.handleFrame(socket, report({ status: "idle", model: "gpt" }));
  assert.deepEqual(writes.map((write) => write.ordering), [
    { expectedVersion: 3, runId: "run-1", presenceSequence: 8 },
    { expectedVersion: 3, runId: "run-1", presenceSequence: 9 },
  ]);
  const saved = transport.hibernationAttachment(socket);
  assert.equal(saved.session.run.presenceSequence, 9);
  // A restored connection continues the count instead of repeating it.
  const { transport: restored } = productionAgentInstanceTransport(recordingRuntime().runtime);
  const again = new FakeSocket();
  assert.equal(restored.rehydrate(again, saved), true);
  assert.equal(restored.hibernationAttachment(again).session.run.presenceSequence, 9);
  for (const presenceSequence of [0, -1, 1.5]) {
    const invalid = structuredClone(saved);
    invalid.session.run.presenceSequence = presenceSequence;
    assert.equal(restored.rehydrate(new FakeSocket(), invalid), false);
  }
});

test("a report shows the record the database answered, then its work, ahead of the legacy card", async () => {
  const { factory, transport, socket } = connection();
  await transport.handleFrame(socket, report({ status: "busy", model: "gpt", activity: "Running tests" }));
  const [session] = transport.liveSessions();
  const sent = [];
  await factory.onAgentPresenceChange({
    reason: "update", session, status: "busy",
    deliver: (userId, frame) => { sent.push([userId, frame]); return true; },
    deliverAgentPresence: (userId, _channel, card) => { if (card) sent.push([userId, card]); return true; },
    deliverPresenceChannel: () => true,
  });
  assert.deepEqual(sent.map(([userId, frame]) => [userId, frame.type]), [
    ["user-1", "instance_records"], ["user-1", "instance_activity"], ["user-1", "enhanced_presence"],
  ]);
  assert.deepEqual(sent[0][1].records, [record(1)], "the record is the database's answer, not composed here");
  assert.deepEqual(sent[1][1].activities, [{ instanceId, channelId, revision: { version: 3, sequence: 1 },
    activity: "Running tests" }]);
});

test("a cross-cell presence body carries records and work for its own Channel only", () => {
  const activity = { instanceId, channelId, revision: { version: 3, sequence: 2 }, intent: "fix" };
  const recipients = [{ userId: "user-2", digest: false, card: false, channel: false, immediate: [] }];
  const body = channelAgentPresenceDeliveryBody({ channelId, reason: "update", records: [record(2)],
    activities: [activity], recipients });
  const parsed = parseChannelAgentPresenceDelivery(JSON.parse(body));
  assert.deepEqual(parsed.records, [record(2)]);
  assert.deepEqual(parsed.activities, [activity]);
  assert.equal(parseChannelAgentPresenceDelivery({ ...JSON.parse(body),
    records: [{ ...record(2), channelId: "channel-2" }] }), undefined);
  assert.equal(parseChannelAgentPresenceDelivery({ ...JSON.parse(body), records: [{ id: instanceId }] }), undefined);
  // Temporary work never carries durable status.
  const { status: _status, ...withoutStatus } = record(2);
  assert.equal(parseChannelAgentPresenceDelivery({ ...JSON.parse(body), records: [withoutStatus] }), undefined);
});

test("a machine that becomes unreachable, or returns, is the connection's next checkpoint, in its socket's order", async () => {
  const authority = recordingRuntime();
  const { factory } = productionAgentInstanceTransport(authority.runtime);
  const backend = factory.agentInstance();
  let reachable = true;
  backend.observeMachineReachability(() => reachable);
  const shown = [];
  const transport = new AgentInstanceRuntimeTransport(backend, undefined,
    async ({ reason, session }) => { shown.push([reason, session.run.presenceSequence]); });
  const attachment = agentInstanceAttachment({ run: { instanceId, connectionVersion: 3 } });
  const socket = new AttachedSocket(attachment);
  assert.equal(transport.rehydrate(socket, attachment), true);
  await transport.handleFrame(socket, report({ status: "busy", model: "gpt" }));
  // Anything after it on the socket runs after the checkpoint.
  const settled = () => transport.handleFrame(socket, JSON.stringify({ type: "ping", requestId: "settle" }));
  reachable = false;
  transport.reprojectMachine(() => true);
  await settled();
  reachable = true;
  transport.reprojectMachine(() => true);
  await settled();
  assert.deepEqual(authority.writes.map((write) => [write.ordering.presenceSequence, write.presentation.offlineReason,
    write.status]), [[1, undefined, "busy"], [2, "machine_offline", "busy"], [3, undefined, "busy"]],
  "its own status stays live; only what it is shown as changes");
  assert.deepEqual(shown, [["update", 1], ["update", 2], ["update", 3]]);
  assert.equal(socket.attachment.session.run.presenceSequence, 3, "the count survives hibernation");
  // A connection on another machine is not touched.
  transport.reprojectMachine(() => false);
  await settled();
  assert.equal(authority.writes.length, 3);
});

test("reprojectMachine bounds cross-socket concurrency, coalesces queued flaps, and reports DB failures structurally (HUB-C9)", async (t) => {
  const envelopes = captureErrorReports(t);
  const consoleErrors = [];
  t.mock.method(console, "error", (...args) => consoleErrors.push(args));
  t.mock.method(console, "warn", () => {});

  const slotError = Object.assign(
    new Error("remaining connection slots are reserved for roles with the SUPERUSER attribute"),
    { code: "53300" },
  );
  const failingDb = createAuthorityDatabase({
    connectionString: "postgres://reproject-fixture",
    shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, query: async () => { throw slotError; } }),
  });
  let capturedDbError;
  try {
    await failingDb.transaction(
      { requestId: "reproject-53300", operation: "runtime.instance.presentation" },
      (tx) => tx.query({ name: "runtime_instance_presentation_v6", text: "SELECT 1", maxRows: 1 }),
    );
  } catch (error) {
    capturedDbError = error;
  }

  let inFlight = 0;
  let peakInFlight = 0;
  const started = [];
  const gates = [];
  let failSecond = true;

  const backend = {
    async authenticate() { throw Error("unused"); },
    async connected() {},
    async disconnected() {},
    async execute() { return undefined; },
    async reproject(session) {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      started.push(session.run.instanceId);
      try {
        await new Promise((resolve) => gates.push(resolve));
        if (failSecond && session.run.instanceId === "channel-1:2") {
          failSecond = false;
          throw capturedDbError;
        }
      } finally {
        inFlight -= 1;
      }
    },
  };

  const transport = new AgentInstanceRuntimeTransport(backend);
  const sockets = Array.from({ length: 6 }, (_, index) => {
    const id = `channel-1:${index + 1}`;
    const attachment = agentInstanceAttachment({ run: { instanceId: id, connectionVersion: 3 } });
    const socket = new AttachedSocket(attachment);
    assert.equal(transport.rehydrate(socket, attachment), true);
    return socket;
  });

  // Trigger two flaps synchronously; queued sockets must coalesce into one checkpoint.
  transport.reprojectMachine(() => true);
  transport.reprojectMachine(() => true);

  // Drain all batches one wave at a time.
  const settled = Promise.all(
    sockets.map((socket, index) => transport.handleFrame(socket, JSON.stringify({ type: "ping", requestId: `settle-${index}` }))),
  );
  while (started.length < sockets.length || gates.length > 0) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    while (gates.length > 0) gates.shift()();
  }
  await settled;
  await sendErrorReports();

  assert.equal(peakInFlight, REPROJECT_MACHINE_CONCURRENCY,
    "machine reachability fanout must never exceed REPROJECT_MACHINE_CONCURRENCY");
  assert.equal(started.length, sockets.length,
    "queued sockets must coalesce rapid flaps instead of double-writing");
  assert.equal(consoleErrors.length, 0,
    "database failures in reprojectMachine must not pass raw Error objects to console.error");
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1, "DB failure must emit one structured RuntimeDatabaseFailure report");
  assert.equal(events[0].exception.values[0].type, "RuntimeDatabaseFailure");
  assert.match(String(events[0].extra?.database_failure_1 ?? ""), /runtime\.instance\.presentation.*53300/);
});
