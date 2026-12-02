import assert from "node:assert/strict";
import test from "node:test";

import {
  AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_RUNTIME_TURN_INTERRUPT,
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
} from "@xmatrix/protocol";
import { patchCommandResultControls, recordCommandResult } from "../src/command-result.ts";
import { applyQueuedSwitchSettlementToOutcomes } from "../src/product-agent-model-effort.ts";
import {
  dispatchProductAgentTurnInterruptAfterAuthorityMessage,
  formatTurnInterruptReceipt,
} from "../src/product-agent-turn-interrupt.ts";
import {
  productMessageControlFinishesBeforeResponse,
  productMessageWakesRestingInstances,
} from "../src/product-message-post-commit.ts";
import { agentChannelMessageDeliveryIntent } from "../src/runtime-transport/channel-message-frame.ts";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import {
  AgentInstanceControlResultWaiterRegistry,
  AgentInstanceRuntimeSignalRouter,
} from "../src/runtime-transport/agent-instance-runtime-signals.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { PostgresAgentInstancePort } from "../src/runtime-transport/postgres-agent-instance-port.ts";

class FakeSocket {
  sent = [];
  closed = false;
  send(data) {
    this.sent.push(JSON.parse(String(data)));
  }
  close() {
    this.closed = true;
  }
}

function createWaiterSignalPair() {
  const waiters = new AgentInstanceControlResultWaiterRegistry();
  const signalRouter = new AgentInstanceRuntimeSignalRouter(
    { writeDataPoint() {} },
    { publish() {} },
    waiters,
  );
  return { waiters, signalRouter };
}

function createHarness() {
  const { waiters, signalRouter } = createWaiterSignalPair();
  const watcherFrames = [];
  const liveOutput = new ChannelLiveOutput({
    storage: {
      async get() { return undefined; },
      async put() {},
    },
    keepAlive() {},
    want() {},
    deliverLocal(_userId, frames) {
      watcherFrames.push(...frames);
    },
  });
  liveOutput.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "user-1" });

  let settledReceipt = null;
  const backend = {
    awaitControlResult: (binding, timeoutMs) => waiters.register(binding, timeoutMs),
    async authenticate() {
      return {
        principal: {
          ownerUserId: "user-1",
          agentId: "agent:ch-1:1",
          agentName: "claude",
          spaceId: "sp-1",
          runId: "run-1",
          executionKey: "exec-key-1",
          channelId: "ch-1",
          machineId: "mach-1",
          hostId: "host-1",
        },
        run: {
          runId: "run-1",
          agentId: "agent:ch-1:1",
          instanceId: "agent:ch-1:1",
          executionKey: "exec-key-1",
          channelId: "ch-1",
          machineId: "mach-1",
          hostId: "host-1",
          status: "running",
          instanceStatus: "busy",
          channelInstanceId: "1",
        },
        presentation: {
          model: "claude-sonnet-4-6",
          effort: "medium",
          models: [
            { model: "claude-sonnet-4-6", supportedReasoningEfforts: [{ effort: "medium" }] },
            { model: "claude-opus-4-6", supportedReasoningEfforts: [{ effort: "high" }, { effort: "medium" }] },
          ],
        },
        connected: {
          type: "agent_instance_connected",
          agent: { id: "agent:ch-1:1", name: "claude", status: "busy", channelInstanceId: "1" },
          agents: [],
          hubCapabilities: [AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH],
        },
      };
    },
    async refresh() { throw new Error("unused"); },
    async execute(session, message) {
      if (message.type === "agent_control_switch_applied") {
        settledReceipt = message;
        return { type: "pong", requestId: message.requestId, ts: new Date().toISOString() };
      }
      await signalRouter.route(session, message);
      return undefined;
    },
  };

  const transport = new AgentInstanceRuntimeTransport(
    backend,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      frame: (session, message) => liveOutput.frame(
        { instanceId: session.run.instanceId, channelId: session.run.channelId, actorName: "claude:1" },
        message,
      ),
      wantedForMs: (channelId) => liveOutput.wantedForMs(channelId),
      clearAgent: (instanceId, channelId) => liveOutput.clearAgent(instanceId, channelId),
    },
  );
  const ws = new FakeSocket();
  return { transport, ws, liveOutput, watcherFrames, getSettledReceipt: () => settledReceipt };
}

test("interrupt command is context-only, never wakes sleeping instances, and has distinct receipt wording", () => {
  const intent = agentChannelMessageDeliveryIntent(
    {
      messageId: "m-1",
      channelId: "ch-1",
      sequence: 1,
      body: "@claude:1:interrupt",
      sentAt: "2026-12-02T03:00:00Z",
      from: { kind: "user", identityId: "user:1", label: "Ada" },
    },
    { instanceId: "agent:ch-1:1", agentName: "claude", channelInstanceId: "1" },
  );
  assert.equal(intent, "context");
  assert.equal(productMessageControlFinishesBeforeResponse("@claude:1:interrupt"), true);
  assert.equal(productMessageWakesRestingInstances("@claude:1:interrupt"), false);
  assert.match(
    formatTurnInterruptReceipt("@claude:1", [{ status: "interrupted", mentionTarget: "claude:1" }]),
    /已中断 @claude:1 的当前轮，实例仍在运行/u,
  );
});

test("queued switch receipt updates in place to applied or refusal text without creating new messages", () => {
  const initial = [
    {
      kind: "model",
      target: "claude:1",
      status: "switched",
      selected: "claude-opus-4-6",
      nextTurn: true,
      summary: "下一轮起用 claude-opus-4-6",
    },
  ];
  const applied = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1",
    kind: "model",
    selected: "claude-opus-4-6",
    current: "claude-opus-4-6",
  });
  assert.deepEqual(applied, [
    {
      kind: "model",
      target: "claude:1",
      status: "switched",
      selected: "claude-opus-4-6",
      settlement: "applied",
      summary: "已切到 claude-opus-4-6",
    },
  ]);

  const refused = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1",
    kind: "model",
    selected: "claude-opus-4-6",
    current: "claude-sonnet-4-6",
    error: "provider overloaded",
  });
  assert.deepEqual(refused, [
    {
      kind: "model",
      target: "claude:1",
      status: "error",
      settlement: "refused",
      message: "没切成，仍是 claude-sonnet-4-6（provider overloaded）",
      summary: "没切成，仍是 claude-sonnet-4-6（provider overloaded）",
    },
  ]);

  const superseded = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1",
    kind: "model",
    selected: "claude-opus-4-6",
    current: "claude-sonnet-4-6",
    error: "superseded",
  });
  assert.equal(superseded[0].settlement, "superseded");
  assert.equal(superseded[0].summary, "已取消，仍是 claude-sonnet-4-6（被后一条切换取代）");

  const cancelled = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1",
    kind: "model",
    selected: "claude-opus-4-6",
    current: "claude-sonnet-4-6",
    error: "cancelled",
  });
  assert.equal(cancelled[0].settlement, "cancelled");
  assert.equal(cancelled[0].summary, "已取消，仍是 claude-sonnet-4-6");
});

test("same-message model+effort queued switches settle independently without overwriting each other, even if settlement arrives before recordCommandResult", async () => {
  // In-memory atomic annotation store mirroring data.messages FOR UPDATE patch.
  const store = new Map();
  const published = [];
  const deps = {
    patchAnnotate: async (_env, input) => {
      const prev = store.get(input.annotationId);
      const next = input.transform(prev);
      if (!next) return null;
      store.set(input.annotationId, next);
      return { id: input.annotationId, payload: next };
    },
    publish: async (_env, event) => {
      published.push(event);
    },
  };

  const queuedEntry = (kind, selected) => ({
    kind, target: "claude:1", status: "switched", selected, nextTurn: true, summary: `下一轮起用 ${selected}`,
  });

  // Case 1: Normal order — two queued switches in one message settle sequentially.
  await recordCommandResult({}, {
    channelId: "ch-1",
    messageId: "msg-multi",
    key: "controls",
    entry: {
      controls: [queuedEntry("model", "claude-opus-4-6"), queuedEntry("effort", "high")],
    },
  }, deps);
  await patchCommandResultControls({}, {
    channelId: "ch-1",
    messageId: "msg-multi",
    settlement: { target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6" },
  }, deps);
  await patchCommandResultControls({}, {
    channelId: "ch-1",
    messageId: "msg-multi",
    settlement: { target: "claude:1", kind: "effort", selected: "high", current: "high" },
  }, deps);
  const finalMulti = store.get(`${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-multi:controls`).controls;
  assert.equal(finalMulti[0].summary, "已切到 claude-opus-4-6");
  assert.equal(finalMulti[0].nextTurn, undefined, "model settlement must NOT be reverted when effort settles");
  assert.equal(finalMulti[1].summary, "已切到 high");
  assert.equal(finalMulti[1].nextTurn, undefined);

  // Case 2: Fast-turn race — settlement arrives BEFORE recordCommandResult writes initial controls.
  await patchCommandResultControls({}, {
    channelId: "ch-1",
    messageId: "msg-race",
    settlement: { target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6" },
  }, deps);
  await recordCommandResult({}, {
    channelId: "ch-1",
    messageId: "msg-race",
    key: "controls",
    entry: { controls: [queuedEntry("model", "claude-opus-4-6")] },
  }, deps);
  const finalRace = store.get(`${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-race:controls`);
  assert.equal(finalRace.earlySettlements, undefined);
  assert.equal(finalRace.controls[0].summary, "已切到 claude-opus-4-6");
  assert.equal(finalRace.controls[0].nextTurn, undefined);
});

function connectFrame(capabilities) {
  return JSON.stringify({
    type: "agent_instance_connect",
    token: "tok",
    identityId: "agent:ch-1:1",
    name: "claude",
    runContext: {
      runId: "run-1",
      executionKey: "exec-key-1",
      autoJoinChannelId: "ch-1",
      machineId: "mach-1",
    },
    runtime: {
      kind: "claude",
      clientVersion: "99.0.0",
      protocolVersion: 2,
      capabilities,
    },
  });
}

test("combined flow: busy /model X queues without continuation, then :interrupt lands X, clears working presence, and leaves instance idle", async () => {
  const { transport, ws, liveOutput, watcherFrames, getSettledReceipt } = createHarness();
  transport.accept(ws);
  await transport.handleFrame(ws, connectFrame([AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH]));

  // Simulate active working presence while busy.
  await transport.handleFrame(ws, JSON.stringify({
    type: "live_output",
    channelId: "ch-1",
    seq: 1,
    segmentId: "seg-1",
    state: "writing",
    append: "drafting...",
  }));
  assert.equal(liveOutput.activeWorkingPresence("ch-1").length, 1);

  // 1. Busy /model switch queues for next turn (no continuation!).
  const switchPromise = transport.switchInstanceControl({
    channelId: "ch-1",
    target: "claude:1",
    kind: "model",
    value: "claude-opus-4-6",
  });
  const switchFrame = ws.sent.find((frame) => frame.type === "agent_model_switch_requested");
  assert.ok(switchFrame);
  await transport.handleFrame(ws, JSON.stringify({
    type: "presence_update",
    status: "busy",
    pendingModel: "claude-opus-4-6",
  }));
  await transport.handleFrame(ws, JSON.stringify({
    type: "agent_model_switch_result",
    requestId: switchFrame.requestId,
    model: "claude-opus-4-6",
    queued: true,
  }));
  const switchOutcome = await switchPromise;
  assert.equal(switchOutcome.status, "switched");
  assert.equal(switchOutcome.nextTurn, true);
  assert.equal(switchOutcome.summary, "下一轮起用 claude-opus-4-6");
  assert.equal(switchOutcome.continuation, undefined);

  // Effort switch while model is pending resolves against pendingModel (`claude-opus-4-6` supports `high`).
  const effortPromise = transport.switchInstanceControl({
    channelId: "ch-1",
    target: "claude:1",
    kind: "effort",
    value: "high",
  });
  const effortFrame = ws.sent.find((frame) => frame.type === "agent_effort_switch_requested");
  assert.ok(effortFrame, "effort switch should validate against pendingModel catalog");
  await transport.handleFrame(ws, JSON.stringify({
    type: "agent_effort_switch_result",
    requestId: effortFrame.requestId,
    effort: "high",
    queued: true,
  }));
  const effortOutcome = await effortPromise;
  assert.equal(effortOutcome.status, "switched");
  assert.equal(effortOutcome.nextTurn, true);

  // 2. Standalone :interrupt arrives -> CLI applies queued switch, publishes idle, clears working presence, and answers interrupted.
  const interruptPromise = transport.interruptInstanceTurn({
    channelId: "ch-1",
    instanceIds: ["agent:ch-1:1"],
    reason: "stop current turn",
  });
  const interruptFrame = ws.sent.find((frame) => frame.type === "agent_turn_interrupt_requested");
  assert.ok(interruptFrame);
  await transport.handleFrame(ws, JSON.stringify({
    type: "agent_control_switch_applied",
    requestId: "rep-1",
    switchRequestId: switchFrame.requestId,
    kind: "model",
    selected: "claude-opus-4-6",
    current: "claude-opus-4-6",
  }));
  await transport.handleFrame(ws, JSON.stringify({
    type: "presence_update",
    status: "idle",
    model: "claude-opus-4-6",
    effort: "high",
    pendingModel: null,
    pendingEffort: null,
  }));
  await transport.handleFrame(ws, JSON.stringify({
    type: "agent_turn_interrupt_result",
    requestId: interruptFrame.requestId,
    outcome: "interrupted",
    executionId: "exec-42",
  }));
  const [interruptOutcome] = await interruptPromise;
  assert.equal(interruptOutcome.status, "interrupted");
  assert.equal(interruptOutcome.executionId, "exec-42");
  assert.equal(ws.closed, false, "interrupt must never close the Instance socket");
  assert.equal(getSettledReceipt()?.current, "claude-opus-4-6");
  assert.equal(liveOutput.activeWorkingPresence("ch-1").length, 0, "working presence must be cleared on interrupt");
  assert.ok(
    watcherFrames.some((frame) => frame.type === "working_presence" && frame.record?.verb === "idle"),
    "watchers must receive idle working_presence when interrupt settles",
  );
  assert.equal(
    ws.sent.some((frame) => frame.type === "agent_switch_continuation"),
    false,
    "no switch continuation frame may be sent",
  );
});

test("harness_question_closed with reason=interrupted marks card cancelled due to interrupt", async () => {
  const notices = [];
  const settlements = [];
  const port = new PostgresAgentInstancePort({
    authenticate: async () => { throw new Error("unused"); },
    messages: {
      append: async (input) => {
        notices.push(input);
        return { message: { messageId: "notice-1", sequence: 2 }, committedAt: "2026-12-02T03:00:00Z" };
      },
      acknowledge: async () => {},
      editWorkActivity: async () => null,
    },
    runtime: {
      getRun: async () => { throw new Error("unused"); },
      transition: async () => ({}),
    },
    history: {
      join: async () => undefined,
      leave: async () => undefined,
      replay: async () => undefined,
      history: async () => undefined,
    },
    signals: { publish: async () => undefined },
    settleQuestionnaire: async (input) => {
      settlements.push(input);
      return { changed: true };
    },
  });
  const session = {
    principal: {
      ownerUserId: "user-1", agentId: "agent:ch-1:1", agentName: "claude",
      spaceId: "sp-1", runId: "run-1", executionKey: "ek-1",
      channelId: "ch-1", machineId: "mach-1", hostId: "host-1",
    },
    run: {
      runId: "run-1", agentId: "agent:ch-1:1", instanceId: "agent:ch-1:1",
      executionKey: "ek-1", channelId: "ch-1", machineId: "mach-1", hostId: "host-1",
      status: "running", instanceStatus: "busy", channelInstanceId: "1",
    },
    connectedAt: "2026-12-02T03:00:00Z",
    lastSeenAt: "2026-12-02T03:00:00Z",
  };
  await port.execute(session, {
    type: "harness_question_closed",
    requestId: "req-q-1",
    channelId: "ch-1",
    cardRequestId: "card-1",
    reason: "interrupted",
  });
  assert.equal(settlements.length, 1);
  assert.equal(settlements[0].settlement.state, "cancelled");
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /已随中断取消/u);
  assert.equal(notices[0].residual?.appMetadata?.xmatrixQuestionnaireState?.reason, "interrupted");
});

test("interrupt timeout never escalates to stop and old CLI without capability returns unsupported", async () => {
  const { transport, ws } = createHarness();
  transport.accept(ws);
  await transport.handleFrame(ws, connectFrame([]));
  const [unsupported] = await transport.interruptInstanceTurn({
    channelId: "ch-1",
    instanceIds: ["agent:ch-1:1"],
  });
  assert.equal(unsupported.status, "unsupported");
  assert.equal(ws.closed, false);

  const timeoutHarness = createHarness();
  timeoutHarness.transport.accept(timeoutHarness.ws);
  await timeoutHarness.transport.handleFrame(timeoutHarness.ws, connectFrame([AGENT_RUNTIME_TURN_INTERRUPT]));
  const [timedOut] = await timeoutHarness.transport.interruptInstanceTurn({
    channelId: "ch-1",
    instanceIds: ["agent:ch-1:1"],
    timeoutMs: 25,
  });
  assert.equal(timedOut.status, "error");
  assert.match(timedOut.message ?? "", /仍在运行/u);
  assert.equal(timeoutHarness.ws.closed, false, "timeout must never escalate to closing or stopping the Instance");
  assert.equal(
    timeoutHarness.ws.sent.some((frame) => frame.type === "agent_instance_stop_requested"),
    false,
    "timeout must never send a stop request",
  );
});

test("two owners in one channel: /interrupt all only interrupts instances authorized for the caller", async () => {
  const { waiters, signalRouter } = createWaiterSignalPair();
  const byToken = {
    "tok-a": { ownerUserId: "owner-a", instanceId: "inst-a", runId: "run-a", executionKey: "ek-a", channelInstanceId: "1" },
    "tok-b": { ownerUserId: "owner-b", instanceId: "inst-b", runId: "run-b", executionKey: "ek-b", channelInstanceId: "2" },
  };
  const transport = new AgentInstanceRuntimeTransport({
    awaitControlResult: (binding, timeoutMs) => waiters.register(binding, timeoutMs),
    async authenticate(message) {
      const spec = byToken[message.token];
      return {
        principal: {
          ownerUserId: spec.ownerUserId,
          agentId: spec.instanceId,
          agentName: "claude",
          spaceId: "sp-1",
          runId: spec.runId,
          executionKey: spec.executionKey,
          channelId: "ch-1",
          machineId: "mach-1",
          hostId: "host-1",
        },
        run: {
          runId: spec.runId,
          agentId: spec.instanceId,
          instanceId: spec.instanceId,
          executionKey: spec.executionKey,
          channelId: "ch-1",
          machineId: "mach-1",
          hostId: "host-1",
          status: "running",
          instanceStatus: "busy",
          channelInstanceId: spec.channelInstanceId,
        },
        connected: {
          type: "agent_instance_connected",
          agent: { id: spec.instanceId, name: "claude", status: "busy", channelInstanceId: spec.channelInstanceId },
          agents: [],
          hubCapabilities: [AGENT_RUNTIME_TURN_INTERRUPT],
        },
      };
    },
    async refresh() { throw new Error("unused"); },
    async execute(session, message) {
      await signalRouter.route(session, message);
      return undefined;
    },
  });

  const wsA = new FakeSocket();
  const wsB = new FakeSocket();
  transport.accept(wsA);
  transport.accept(wsB);
  for (const [ws, token, spec] of [[wsA, "tok-a", byToken["tok-a"]], [wsB, "tok-b", byToken["tok-b"]]]) {
    await transport.handleFrame(ws, JSON.stringify({
      type: "agent_instance_connect",
      token,
      identityId: spec.instanceId,
      name: "claude",
      runContext: {
        runId: spec.runId,
        executionKey: spec.executionKey,
        autoJoinChannelId: "ch-1",
        machineId: "mach-1",
      },
      runtime: {
        kind: "claude",
        clientVersion: "99.0.0",
        protocolVersion: 2,
        capabilities: [AGENT_RUNTIME_TURN_INTERRUPT],
      },
    }));
  }

  const receipts = [];
  const dispatchPromise = dispatchProductAgentTurnInterruptAfterAuthorityMessage(
    {
      env: {},
      channelId: "ch-1",
      messageId: "msg-int-all",
      body: "/interrupt all",
      actorUserId: "owner-a",
    },
    {
      // Caller owner-a is only authorized for inst-a (NOT owner-b's inst-b).
      listAuthorizedTargets: async () => [
        { instanceId: "inst-a", mentionTarget: "claude:1", ownerUserId: "owner-a" },
      ],
      dispatchToCells: async (targets, channelId, reason) =>
        transport.interruptInstanceTurn({
          channelId,
          instanceIds: targets.map((item) => item.instanceId),
          ...(reason ? { reason } : {}),
        }),
      recordReceipt: async (entry) => { receipts.push(entry); },
    },
  );

  // Wait a microtask for interrupt frame to hit wsA.
  await new Promise((resolve) => setTimeout(resolve, 10));
  const frameA = wsA.sent.find((frame) => frame.type === "agent_turn_interrupt_requested");
  const frameB = wsB.sent.find((frame) => frame.type === "agent_turn_interrupt_requested");
  assert.ok(frameA, "authorized inst-a must receive interrupt request");
  assert.equal(frameB, undefined, "unauthorized owner-b inst-b in same channel must NEVER receive interrupt request");

  await transport.handleFrame(wsA, JSON.stringify({
    type: "agent_turn_interrupt_result",
    requestId: frameA.requestId,
    outcome: "interrupted",
  }));
  const result = await dispatchPromise;
  assert.equal(result.outcomes.length, 1);
  assert.equal(result.outcomes[0].instanceId, "inst-a");
  assert.equal(result.outcomes[0].status, "interrupted");
  assert.equal(receipts.length, 1);
  assert.match(receipts[0].text, /已中断 @claude:1/u);
  assert.deepEqual(receipts[0].outcomes, [
    { status: "interrupted", instanceId: "inst-a", mentionTarget: "claude:1" },
  ]);
});
