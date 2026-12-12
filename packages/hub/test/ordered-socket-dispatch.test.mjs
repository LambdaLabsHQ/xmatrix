import assert from "node:assert/strict";
import test from "node:test";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

import { OrderedSocketDispatch, RuntimeSocketState } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { refuseConnect } from "../src/runtime-transport/runtime-socket-admission.ts";
import { runtimeFailureOrigin } from "../src/runtime-transport/runtime-operation-failure.ts";
import { AgentInstanceConnectionController } from "../src/connections/agent-instance/controller.ts";
import { HumanConnectionController } from "../src/connections/human/controller.ts";

const socket = () => ({});
const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("frames on one socket keep their order", async () => {
  const dispatch = new OrderedSocketDispatch("test", 1_000);
  const ws = socket();
  const seen = [];
  const first = dispatch.enqueue(ws, "frame", async () => { await tick(20); seen.push("first"); });
  const second = dispatch.enqueue(ws, "frame", async () => { seen.push("second"); });
  await Promise.all([first, second]);
  assert.deepEqual(seen, ["first", "second"]);
});

test("a stalled frame releases socket ordering and reports the domain and operation once", async (t) => {
  const envelopes = captureErrorReports(t);
  const dispatch = new OrderedSocketDispatch("Machine Daemon", 30);
  const ws = socket();
  const other = socket();
  let hungStarts = 0;
  t.mock.method(console, "warn", () => {});

  const hung = dispatch.run(ws, "machine_text_task_result", () => {
    hungStarts++;
    dispatch.schedule(new Promise(() => {}));
  });
  const seen = [];
  const next = dispatch.enqueue(ws, "frame", async () => { seen.push("next"); });
  await dispatch.enqueue(other, "frame", async () => { seen.push("other"); });
  assert.deepEqual(seen, ["other"]);
  await Promise.all([hung, next]);
  assert.deepEqual(seen, ["other", "next"]);
  assert.equal(hungStarts, 1, "the stalled operation is not repeated");
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.equal(events[0].tags.operation, "runtime.ordered_socket_budget");
  assert.match(events[0].exception.values[0].value, /Machine Daemon · machine_text_task_result · 30 ms/u);
});

test("a failing operation still releases the next frame", async () => {
  const dispatch = new OrderedSocketDispatch("test", 1_000);
  const ws = socket();
  const failed = dispatch.enqueue(ws, "frame", async () => { throw new Error("boom"); });
  await assert.rejects(failed, /boom/);
  let ran = false;
  await dispatch.enqueue(ws, "frame", async () => { ran = true; });
  assert.equal(ran, true);
});

// XMATRIX-HUB-AX: a peer socket closing while an async operation finishes
// must not turn reply delivery into an unclassified runtime.session_failed error.
test("RuntimeSocketState.sendOutput warns when the caller socket closed mid-operation (XMATRIX-HUB-AX)", async (t) => {
  const errors = [];
  const warnings = [];
  t.mock.method(console, "error", (...args) => { errors.push(args); });
  t.mock.method(console, "warn", (...args) => { warnings.push(args); });
  const sockets = new RuntimeSocketState("machine_daemon", (requestId, message, failure) => ({ requestId, message, failure }), () => {});

  // 1. Cloudflare workerd throws TypeError("Can't call WebSocket send() after close().") even before readyState flips.
  let attempts = 0;
  const closedOnSend = {
    readyState: 1,
    send() {
      attempts += 1;
      throw new TypeError("Can't call WebSocket send() after close().");
    },
  };
  let delivered = true;
  await sockets.answerOperation(closedOnSend, "req-1", "Report failed", async () => {
    delivered = sockets.sendOutput(closedOnSend, { ok: true });
  });
  assert.equal(delivered, false);
  assert.equal(attempts, 1, "sendFailure must not retry sending onto the closed socket");
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 1);

  // 2. A socket whose readyState is already CLOSED skips ws.send() completely.
  let closedCalls = 0;
  const alreadyClosed = { readyState: 3, send() { closedCalls += 1; } };
  await sockets.answerOperation(alreadyClosed, "req-2", "Report failed", async () => {
    delivered = sockets.sendOutput(alreadyClosed, { ok: true });
  });
  assert.equal(delivered, false);
  assert.equal(closedCalls, 0);
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 2);

  // 3. A failed operation whose socket also closed logs its real error once without throwing from sendFailure.
  await sockets.answerOperation(closedOnSend, "req-3", "Report failed", async () => {
    throw new Error("real backend failure");
  });
  assert.equal(errors.length, 1);

  // 4. Serialization defects are never masked as a closed socket.
  await sockets.answerOperation(alreadyClosed, "req-4", "Report failed", async () => {
    sockets.sendOutput(alreadyClosed, { bad: 1n });
  });
  assert.equal(errors.length, 2);

  // 5. Direct send() still throws so reverse-delivery lease release (claimPending) keeps its failure signal.
  assert.throws(() => sockets.send(closedOnSend, { ok: true }), /after close/u);

  // 6. workerd's punctuated close sentence maps to its fixed shape token rather than unlisted_17_80.
  assert.equal(runtimeFailureOrigin(new TypeError("Can't call WebSocket send() after close().")).errorShape,
    "websocket_send_after_close");
});

test("endpointPort().sendError and refuseConnect warn instead of throwing when a peer socket already closed", async (t) => {
  const errors = [];
  const warnings = [];
  t.mock.method(console, "error", (...args) => { errors.push(args); });
  t.mock.method(console, "warn", (...args) => { warnings.push(args); });

  const sockets = new RuntimeSocketState(
    "agent_instance",
    (requestId, message, failure) => ({ type: "error", requestId, message, failure }),
    () => {},
  );
  const controller = new AgentInstanceConnectionController({
    ...sockets.endpointPort(),
    connect: () => {},
    ping: (ws, requestId) => { sockets.sendOutput(ws, { type: "pong", requestId, ts: new Date().toISOString() }); },
    refreshAuth: () => {},
    liveOutput: () => {},
    traceHistoryResult: () => {},
    dispatch: () => {},
  });

  // Simulate workerd closing the socket on frame 1 while frame 2 is already queued in OrderedSocketDispatch.
  let closed = false;
  const sent = [];
  const closes = [];
  const ws = {
    readyState: 1,
    send(payload) {
      if (closed) throw new TypeError("Can't call WebSocket send() after close().");
      sent.push(JSON.parse(payload));
    },
    close(code, reason) {
      closed = true;
      closes.push({ code, reason });
    },
  };
  controller.socket.accept(ws);

  const frame = JSON.stringify({ type: "presence_update", status: "busy" });
  await Promise.all([
    sockets.ordered.run(ws, "frame", () => controller.handleFrame(ws, frame)),
    sockets.ordered.run(ws, "frame", () => controller.handleFrame(ws, frame)),
  ]);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "error");
  assert.equal(closes.length, 2);
  assert.equal(closes[0].code, 1008);
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 1);

  // An upgrade_required refusal on a closed socket still removes and closes the socket cleanly.
  const closedRefusalCloses = [];
  const alreadyClosedWs = {
    readyState: 3,
    send() { throw new TypeError("Can't call WebSocket send() after close()."); },
    close(code, reason) { closedRefusalCloses.push({ code, reason }); },
  };
  controller.socket.accept(alreadyClosedWs);
  assert.equal(controller.socket.owns(alreadyClosedWs), true);
  refuseConnect(sockets, alreadyClosedWs, "req-upgrade", "upgrade_required", "Could not connect");
  assert.equal(controller.socket.owns(alreadyClosedWs), false);
  assert.equal(closedRefusalCloses.length, 1);
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 2);
});

// HUB-F2: Agent Instance and Human frames previously reported generic "frame" on budget
// overrun; each must resolve to its validated protocol message type (even when pipelined
// behind a pending handshake) without exposing payload fields.
test("Agent Instance and Human ordered frames report validated message types on budget overrun (HUB-F2)", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});

  const basePort = (isConnected) => ({
    isConnected, touch: () => {}, onAccepted: () => {}, onDisconnected: () => {},
    sendError: () => {}, close: () => {}, ping: () => {},
  });

  const agentDispatch = new OrderedSocketDispatch("Agent Instance", 30);
  const agentConnected = new Set();
  const agentController = new AgentInstanceConnectionController({
    ...basePort((ws) => agentConnected.has(ws)),
    connect: (ws) => agentDispatch.schedule(tick(10).then(() => { agentConnected.add(ws); })),
    refreshAuth: () => {},
    liveOutput: () => {},
    traceHistoryResult: () => {},
    dispatch: () => agentDispatch.schedule(new Promise(() => {})),
  });
  const agentWs = socket();
  const agentConnect = agentDispatch.run(agentWs, "frame", () => agentController.handleFrame(agentWs, JSON.stringify({
    type: "agent_instance_connect", token: "private-token",
  })));
  const agentStalled = agentDispatch.run(agentWs, "frame", () => agentController.handleFrame(agentWs, JSON.stringify({
    type: "presence_update", status: "busy", activity: { summary: "private-summary" },
  })));
  await Promise.all([agentConnect, agentStalled]);

  const humanDispatch = new OrderedSocketDispatch("Human", 30);
  const humanWs = socket();
  const humanController = new HumanConnectionController({
    ...basePort(() => true),
    connect: () => {},
    focusChannel: () => humanDispatch.schedule(new Promise(() => {})),
    watchChannelLive: () => {},
    workingPresence: () => {},
  });
  await humanDispatch.run(humanWs, "frame", () => humanController.handleFrame(humanWs, JSON.stringify({
    type: "user_focus_channel", channelId: "private-channel-id",
  })));

  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 2);
  assert.match(events[0].exception.values[0].value, /Agent Instance · presence_update · 30 ms/u);
  assert.match(events[1].exception.values[0].value, /Human · user_focus_channel · 30 ms/u);
  assert.doesNotMatch(JSON.stringify(events), /private-/u);
});
