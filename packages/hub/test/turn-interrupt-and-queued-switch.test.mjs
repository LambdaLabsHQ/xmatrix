import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import {
  AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_RUNTIME_TURN_INTERRUPT,
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
} from "@xmatrix/protocol";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { patchCommandResultControls, recordCommandResult } from "../src/command-result.ts";
import { registerStandbyCollaboratorRoutes } from "../src/index-routes-standby-collaborator.ts";
import { presenceRests, reconcileIdleSleeps } from "../src/instance-idle-sleep.ts";
import { machineCommandStatus, machineRepository } from "../src/machines.ts";
import { applyQueuedSwitchSettlementToOutcomes } from "../src/product-agent-model-effort.ts";
import { interruptAgentInstanceDirect } from "../src/product-agent-turn-interrupt.ts";
import {
  dispatchRestingInstanceWake,
  productMessageControlFinishesBeforeResponse,
  productMessageWakesRestingInstances,
} from "../src/product-message-post-commit.ts";
import { continuationStopStatusQuery } from "../src/reborn-reconcile.ts";
import { rankStandbyCollaborators, registrationLaunchChooser } from "../src/registration-launch-choice.ts";
import { addressedRestingWakeRejections } from "../src/registration-launch-dispatch.ts";
import {
  AgentInstanceRuntimeTransport,
  REPROJECT_MACHINE_CONCURRENCY,
} from "../src/runtime-transport/agent-instance-port.ts";
import {
  AgentInstanceControlResultWaiterRegistry,
  AgentInstanceRuntimeSignalRouter,
} from "../src/runtime-transport/agent-instance-runtime-signals.ts";
import {
  channelAgentPresenceDeliveryBody,
  parseChannelAgentPresenceDelivery,
} from "../src/runtime-transport/channel-agent-presence-delivery.ts";
import { agentChannelMessageDeliveryIntent } from "../src/runtime-transport/channel-message-frame.ts";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import {
  parseMachineDaemonHibernationAttachment,
  serializeMachineDaemonHibernationAttachment,
} from "../src/runtime-transport/machine-daemon-hibernation.ts";
import { PresenceAudiences } from "../src/runtime-transport/presence-audiences.ts";
import {
  authorizedTraceChannelIds,
  traceAuthorizationChecksForChannels,
} from "../src/trace-authorization-batch.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import { createObservabilityMemoryApp } from "./support/observability-memory-routes.mjs";
import {
  agentInstanceAttachment,
  AttachedSocket,
  FakeSocket,
  productionAgentInstanceTransport,
  socketFrame,
} from "./support/runtime-transport.mjs";

const CH_1 = "channel-1";
const INST_1 = "channel-1:1";

function createSignalPair() {
  const waiters = new AgentInstanceControlResultWaiterRegistry();
  const signalRouter = new AgentInstanceRuntimeSignalRouter({ writeDataPoint() {} }, { publish() {} }, waiters);
  return { waiters, signalRouter };
}

function makeAuthReply(spec, hubCapabilities, presentation) {
  const base = {
    runId: spec.runId,
    agentId: spec.instanceId,
    executionKey: spec.executionKey,
    channelId: "ch-1",
    machineId: "mach-1",
    hostId: "host-1",
  };
  return {
    principal: { ...base, ownerUserId: spec.ownerUserId, agentName: "claude", spaceId: "sp-1" },
    run: { ...base, instanceId: spec.instanceId, status: "running", instanceStatus: "busy", channelInstanceId: spec.channelInstanceId },
    ...(presentation ? { presentation } : {}),
    connected: {
      type: "agent_instance_connected",
      agent: { id: spec.instanceId, name: "claude", status: "busy", channelInstanceId: spec.channelInstanceId },
      agents: [],
      hubCapabilities,
    },
  };
}

function connectAgentFrame(token, spec, capabilities) {
  return socketFrame("agent_instance_connect", {
    token,
    identityId: spec.instanceId,
    name: "claude",
    runContext: { runId: spec.runId, executionKey: spec.executionKey, autoJoinChannelId: "ch-1", machineId: "mach-1" },
    runtime: { kind: "claude", clientVersion: "99.0.0", protocolVersion: 2, capabilities },
  });
}

function createTurnHarness() {
  const { waiters, signalRouter } = createSignalPair();
  const watcherFrames = [];
  const liveOutput = new ChannelLiveOutput({
    storage: { async get() { return undefined; }, async put() {} },
    keepAlive() {},
    want() {},
    deliverLocal(_userId, frames) { watcherFrames.push(...frames); },
  });
  liveOutput.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "user-1" });
  const spec = { ownerUserId: "user-1", instanceId: "agent:ch-1:1", runId: "run-1", executionKey: "exec-key-1", channelInstanceId: "1" };
  let settledReceipt = null;
  const transport = new AgentInstanceRuntimeTransport(
    {
      awaitControlResult: (binding, timeoutMs) => waiters.register(binding, timeoutMs),
      authenticate: async () => makeAuthReply(
        spec,
        [AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH],
        {
          model: "claude-sonnet-4-6",
          effort: "medium",
          models: [
            { model: "claude-sonnet-4-6", supportedReasoningEfforts: [{ effort: "medium" }] },
            { model: "claude-opus-4-6", supportedReasoningEfforts: [{ effort: "high" }, { effort: "medium" }] },
          ],
        },
      ),
      refresh: async () => { throw new Error("unused"); },
      execute: async (session, message) => {
        if (message.type === "agent_control_switch_applied") {
          settledReceipt = message;
          return { type: "pong", requestId: message.requestId, ts: new Date().toISOString() };
        }
        await signalRouter.route(session, message);
        return undefined;
      },
    },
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
  return { transport, ws: new FakeSocket(), spec, liveOutput, watcherFrames, getSettledReceipt: () => settledReceipt };
}

test("interrupt command intent, queued switch settlement wording, and atomic multi-switch / race patching", async () => {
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

  const initial = [{
    kind: "model", target: "claude:1", status: "switched", selected: "claude-opus-4-6",
    nextTurn: true, summary: "下一轮起用 claude-opus-4-6",
  }];
  assert.deepEqual(applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6",
  }), [{
    kind: "model", target: "claude:1", status: "switched", selected: "claude-opus-4-6",
    settlement: "applied", summary: "已切到 claude-opus-4-6",
  }]);
  assert.deepEqual(applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-sonnet-4-6", error: "provider overloaded",
  }), [{
    kind: "model", target: "claude:1", status: "error", settlement: "refused",
    message: "没切成，仍是 claude-sonnet-4-6（provider overloaded）",
    summary: "没切成，仍是 claude-sonnet-4-6（provider overloaded）",
  }]);
  const superseded = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-sonnet-4-6", error: "superseded",
  });
  assert.equal(superseded[0].settlement, "superseded");
  assert.equal(superseded[0].summary, "已取消，仍是 claude-sonnet-4-6（被后一条切换取代）");
  const cancelled = applyQueuedSwitchSettlementToOutcomes(initial, {
    target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-sonnet-4-6", error: "cancelled",
  });
  assert.equal(cancelled[0].settlement, "cancelled");
  assert.equal(cancelled[0].summary, "已取消，仍是 claude-sonnet-4-6");

  // Same-message model+effort queued switches settle independently and handle fast-turn race before recordCommandResult.
  const store = new Map();
  const deps = {
    patchAnnotate: async (_env, input) => {
      const next = input.transform(store.get(input.annotationId));
      if (!next) return null;
      store.set(input.annotationId, next);
      return { id: input.annotationId, payload: next };
    },
    publish: async () => {},
  };
  const queuedEntry = (kind, selected) => ({
    kind, target: "claude:1", status: "switched", selected, nextTurn: true, summary: `下一轮起用 ${selected}`,
  });
  await recordCommandResult({}, {
    channelId: "ch-1", messageId: "msg-multi", key: "controls",
    entry: { controls: [queuedEntry("model", "claude-opus-4-6"), queuedEntry("effort", "high")] },
  }, deps);
  await patchCommandResultControls({}, {
    channelId: "ch-1", messageId: "msg-multi",
    settlement: { target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6" },
  }, deps);
  await patchCommandResultControls({}, {
    channelId: "ch-1", messageId: "msg-multi",
    settlement: { target: "claude:1", kind: "effort", selected: "high", current: "high" },
  }, deps);
  const finalMulti = store.get(`${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-multi:controls`).controls;
  assert.deepEqual(finalMulti.map((c) => [c.summary, c.nextTurn]), [
    ["已切到 claude-opus-4-6", undefined], ["已切到 high", undefined],
  ]);

  await patchCommandResultControls({}, {
    channelId: "ch-1", messageId: "msg-race",
    settlement: { target: "claude:1", kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6" },
  }, deps);
  await recordCommandResult({}, {
    channelId: "ch-1", messageId: "msg-race", key: "controls",
    entry: { controls: [queuedEntry("model", "claude-opus-4-6")] },
  }, deps);
  const finalRace = store.get(`${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-race:controls`);
  assert.equal(finalRace.earlySettlements, undefined);
  assert.equal(finalRace.controls[0].summary, "已切到 claude-opus-4-6");
  assert.equal(finalRace.controls[0].nextTurn, undefined);
});

test("busy queued /model + /effort + :interrupt lifecycle, unsupported/timeout safety, and multi-owner isolation", async () => {
  const { transport, ws, spec, liveOutput, watcherFrames, getSettledReceipt } = createTurnHarness();
  transport.accept(ws);
  await transport.handleFrame(ws, connectAgentFrame("tok", spec, [AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH]));
  await transport.handleFrame(ws, socketFrame("live_output", {
    channelId: "ch-1", seq: 1, segmentId: "seg-1", state: "writing", append: "drafting...",
  }));
  assert.equal(liveOutput.activeWorkingPresence("ch-1").length, 1);

  const switchPromise = transport.switchInstanceControl({ channelId: "ch-1", target: "claude:1", kind: "model", value: "claude-opus-4-6" });
  const switchFrame = ws.sent.find((f) => f.type === "agent_model_switch_requested");
  assert.ok(switchFrame);
  await transport.handleFrame(ws, socketFrame("presence_update", { status: "busy", pendingModel: "claude-opus-4-6" }));
  await transport.handleFrame(ws, socketFrame("agent_model_switch_result", {
    requestId: switchFrame.requestId, model: "claude-opus-4-6", queued: true,
  }));
  const switchOutcome = await switchPromise;
  assert.deepEqual([switchOutcome.status, switchOutcome.nextTurn, switchOutcome.summary, switchOutcome.continuation],
    ["switched", true, "下一轮起用 claude-opus-4-6", undefined]);

  const effortPromise = transport.switchInstanceControl({ channelId: "ch-1", target: "claude:1", kind: "effort", value: "high" });
  const effortFrame = ws.sent.find((f) => f.type === "agent_effort_switch_requested");
  assert.ok(effortFrame, "effort validates against pendingModel catalog");
  await transport.handleFrame(ws, socketFrame("agent_effort_switch_result", {
    requestId: effortFrame.requestId, effort: "high", queued: true,
  }));
  assert.deepEqual([(await effortPromise).status, (await effortPromise).nextTurn], ["switched", true]);

  const interruptPromise = transport.interruptInstanceTurn({ channelId: "ch-1", instanceIds: ["agent:ch-1:1"], reason: "stop current turn" });
  const interruptFrame = ws.sent.find((f) => f.type === "agent_turn_interrupt_requested");
  assert.ok(interruptFrame);
  await transport.handleFrame(ws, socketFrame("agent_control_switch_applied", {
    requestId: "rep-1", switchRequestId: switchFrame.requestId, kind: "model", selected: "claude-opus-4-6", current: "claude-opus-4-6",
  }));
  await transport.handleFrame(ws, socketFrame("presence_update", {
    status: "idle", model: "claude-opus-4-6", effort: "high", pendingModel: null, pendingEffort: null,
  }));
  await transport.handleFrame(ws, socketFrame("agent_turn_interrupt_result", {
    requestId: interruptFrame.requestId, outcome: "interrupted", executionId: "exec-42",
  }));
  const [interruptOutcome] = await interruptPromise;
  assert.deepEqual([interruptOutcome.status, interruptOutcome.executionId], ["interrupted", "exec-42"]);
  assert.equal(ws.closed.length, 0);
  assert.equal(getSettledReceipt()?.current, "claude-opus-4-6");
  assert.equal(liveOutput.activeWorkingPresence("ch-1").length, 0);
  assert.ok(watcherFrames.some((f) => f.type === "working_presence" && f.record?.verb === "idle"));
  assert.equal(ws.sent.some((f) => f.type === "agent_switch_continuation"), false);

  // Interrupted harness_question_closed settles in place without timeline message.
  const { port, commands } = recordingAgentInstancePort({ settleQuestionnaire: async () => ({ changed: true }) });
  await port.execute(channelInstanceSession(), {
    type: "harness_question_closed", requestId: "req-q-1", channelId: "channel", cardRequestId: "card-1", reason: "interrupted",
  });
  assert.deepEqual(commands.map((c) => [c.family, c.input.settlement]), [["settle-questionnaire", { state: "cancelled", reason: "interrupted" }]]);

  // Unsupported old CLI and timeout never escalate to stop/close.
  const oldCli = createTurnHarness();
  oldCli.transport.accept(oldCli.ws);
  await oldCli.transport.handleFrame(oldCli.ws, connectAgentFrame("tok", oldCli.spec, []));
  assert.equal((await oldCli.transport.interruptInstanceTurn({ channelId: "ch-1", instanceIds: ["agent:ch-1:1"] }))[0].status, "unsupported");
  assert.equal(oldCli.ws.closed.length, 0);

  const timed = createTurnHarness();
  timed.transport.accept(timed.ws);
  await timed.transport.handleFrame(timed.ws, connectAgentFrame("tok", timed.spec, [AGENT_RUNTIME_TURN_INTERRUPT]));
  const [timedOut] = await timed.transport.interruptInstanceTurn({ channelId: "ch-1", instanceIds: ["agent:ch-1:1"], timeoutMs: 25 });
  assert.equal(timedOut.status, "error");
  assert.match(timedOut.message ?? "", /仍在运行/u);
  assert.equal(timed.ws.closed.length, 0);
  assert.equal(timed.ws.sent.some((f) => f.type === "agent_instance_stop_requested"), false);

  // Multi-owner isolation: owner-a cannot interrupt owner-b's instance in the same channel.
  const { waiters, signalRouter } = createSignalPair();
  const byToken = {
    "tok-a": { ownerUserId: "owner-a", instanceId: "inst-a", runId: "run-a", executionKey: "ek-a", channelInstanceId: "1" },
    "tok-b": { ownerUserId: "owner-b", instanceId: "inst-b", runId: "run-b", executionKey: "ek-b", channelInstanceId: "2" },
  };
  const sharedTransport = new AgentInstanceRuntimeTransport({
    awaitControlResult: (binding, timeoutMs) => waiters.register(binding, timeoutMs),
    authenticate: async (msg) => makeAuthReply(byToken[msg.token], [AGENT_RUNTIME_TURN_INTERRUPT]),
    refresh: async () => { throw new Error("unused"); },
    execute: async (session, msg) => { await signalRouter.route(session, msg); return undefined; },
  });
  const [wsA, wsB] = [new FakeSocket(), new FakeSocket()];
  for (const [sock, tok] of [[wsA, "tok-a"], [wsB, "tok-b"]]) {
    sharedTransport.accept(sock);
    await sharedTransport.handleFrame(sock, connectAgentFrame(tok, byToken[tok], [AGENT_RUNTIME_TURN_INTERRUPT]));
  }
  const deps = {
    listAuthorizedTargets: async () => [{ instanceId: "inst-a", mentionTarget: "claude:1", ownerUserId: "owner-a" }],
    dispatchToCells: async (targets, channelId, reason) => sharedTransport.interruptInstanceTurn({
      channelId, instanceIds: targets.map((t) => t.instanceId), ...(reason ? { reason } : {}),
    }),
  };
  assert.equal((await interruptAgentInstanceDirect({}, { channelId: "ch-1", instanceId: "inst-b", actorUserId: "owner-a" }, deps)).status, "no_instance");
  assert.equal(wsB.sent.find((f) => f.type === "agent_turn_interrupt_requested"), undefined);

  const authorizedPromise = interruptAgentInstanceDirect({}, { channelId: "ch-1", instanceId: "inst-a", actorUserId: "owner-a" }, deps);
  await new Promise((resolve) => setTimeout(resolve, 10));
  const frameA = wsA.sent.find((f) => f.type === "agent_turn_interrupt_requested");
  assert.ok(frameA);
  assert.equal(wsB.sent.find((f) => f.type === "agent_turn_interrupt_requested"), undefined);
  await sharedTransport.handleFrame(wsA, socketFrame("agent_turn_interrupt_result", { requestId: frameA.requestId, outcome: "interrupted" }));
  const authorizedResult = await authorizedPromise;
  assert.deepEqual([authorizedResult.instanceId, authorizedResult.status], ["inst-a", "interrupted"]);
});

test("instance idle sleep: presenceRests, markResting dedupe, HUB-8V warning, HUB-G6 diagnostic retry, and reconcileIdleSleeps", async (t) => {
  for (const [status, runtimeState, expected] of [
    ["idle", undefined, true],
    ["online", { status: "idle" }, true],
    ["busy", { status: "idle" }, false],
    ["idle", { status: "running" }, false],
    ["idle", { status: "idle", waiting: { kind: "background", count: 1, sinceMillis: 1 } }, false],
    [undefined, undefined, false],
  ]) {
    assert.equal(presenceRests(status, runtimeState), expected);
  }

  const marks = [];
  const baseSession = (runId) => ({ ...channelInstanceSession(), run: { ...channelInstanceSession().run, runId, instanceStatus: "idle" } });
  const { port: dedupePort } = recordingAgentInstancePort({ markResting: async (input) => { marks.push(input); } });
  const s1 = baseSession("run-1");
  await dedupePort.execute(s1, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  await dedupePort.execute(s1, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.deepEqual(marks.map((m) => m.resting), [true]);
  await dedupePort.execute(s1, { type: "presence_update", status: "busy", runtimeState: { status: "running", updatedAtMillis: 2 } });
  await dedupePort.execute(s1, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 3 } });
  assert.deepEqual(marks.map((m) => m.resting), [true, false, true]);
  assert.deepEqual(marks[0], { runId: "run-1", channelId: "channel", ownerUserId: "owner", resting: true });

  // HUB-8V: retryable handover 503 warns without console.error or Error console arg.
  const envelopes = captureErrorReports(t);
  const warned = t.mock.method(console, "warn", () => {});
  const errored = t.mock.method(console, "error", () => {});
  const { port: handoverPort } = recordingAgentInstancePort({
    markResting: async () => { throw new AgentLaunchHandoverUnavailable(undefined, new Error("internal error; reference = nm9thtj8c51s5kdbenlojicn")); },
  });
  await handoverPort.execute(baseSession("run-8v"), { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(errored.mock.calls.length, 0);
  assert.equal(warned.mock.calls.length, 1);
  assert.equal(warned.mock.calls[0].arguments[0], "Run rest state could not be recorded");
  assert.deepEqual(warned.mock.calls[0].arguments[1], {
    runId: "run-8v", code: "agent_launch_handover_unavailable", errorClass: "AgentLaunchHandoverUnavailable",
  });
  assert.equal(warned.mock.calls[0].arguments.length, 2);

  // HUB-G6: non-retryable DB lock timeout emits structured diagnostic without PII and allows retry.
  const dbError = Object.assign(new Error("canceling statement due to lock timeout"), {
    code: "55P03",
    stack: "error: canceling statement due to lock timeout\n    at markRunResting (index.js:455:1)",
  });
  const diagDb = createDiagnosticDatabase({
    connectionString: "postgres://unused.invalid/test",
    shardId: "shard-0",
    clientFactory: () => ({
      async connect() {},
      async end() {},
      async query(input) {
        if (typeof input === "object" && input.text === "SELECT fail") throw dbError;
        return { rows: [], rowCount: 0 };
      },
    }),
  });
  let restCalls = 0;
  const { port: g6Port } = recordingAgentInstancePort({
    markResting: async () => {
      restCalls += 1;
      if (restCalls === 1) {
        return diagDb.transaction(
          { requestId: "rest-g6", operation: "runtime.idle-sleep.mark" },
          (tx) => tx.query({ name: "runtime_idle_sleep_run_lock_v1", text: "SELECT fail", maxRows: 1 }),
        );
      }
      return { idleSleepAt: "2026-12-15T12:00:00.000Z", started: true };
    },
  });
  const sG6 = baseSession("private-run-g6");
  await g6Port.execute(sG6, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(errored.mock.calls.length, 0);
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.equal(events[0].tags.operation, "runtime.idle_sleep.record_resting");
  const attempt = JSON.parse(events[0].extra.database_failure_1);
  assert.deepEqual([attempt.operation, attempt.queryName, attempt.code], ["runtime.idle-sleep.mark", "runtime_idle_sleep_run_lock_v1", "55P03"]);
  assert.doesNotMatch(JSON.stringify(events[0]), /private-run-g6/u);
  await g6Port.execute(sG6, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(restCalls, 2);

  // reconcileIdleSleeps uses single_read and replays 55P03 on defer and clear updates.
  const contexts = [];
  let deferAttempts = 0;
  let clearAttempts = 0;
  const reconcileDb = {
    async transaction(context, callback) {
      contexts.push(context);
      return callback({
        async query(input) {
          if (input.name === "runtime_idle_sleep_due_v4") {
            return [
              { run_id: "ch:1#1", owner_user_id: "owner", status: "running", metadata_json: { machineId: "m1", executionKey: "e1" },
                idle_sleep_at: "2026-12-15T11:00:00.000Z", instance_id: "ch:1", co_writing_until: "2026-12-16T11:00:00.000Z" },
              { run_id: "ch:2#1", owner_user_id: "owner", status: "running", metadata_json: { machineId: "m1", executionKey: "e2" },
                idle_sleep_at: "2026-12-15T11:00:00.000Z", instance_id: "ch:2", co_writing_until: null },
            ];
          }
          if (input.name === "runtime_idle_sleep_defer_v1" && ++deferAttempts === 1) throw dbError;
          if (input.name === "runtime_idle_sleep_clear_v2" && ++clearAttempts === 1) throw dbError;
          return [];
        },
      });
    },
  };
  const issued = [];
  await reconcileIdleSleeps({}, reconcileDb, "ch", async (cmd) => { issued.push(cmd); });
  assert.deepEqual([contexts[0].operation, contexts[0].statement, deferAttempts, clearAttempts, issued.length],
    ["runtime.idle-sleep.due", "single_read", 2, 2, 1]);
});

function makeInstanceRecord(sequence, status = "busy") {
  return {
    id: INST_1, channelId: CH_1, channelInstanceId: "1", label: "Agent:1", agentName: "Agent",
    registration: { ownerUserId: "user-1", machineId: "machine-1", harness: "codex" },
    connectedAt: "2026-11-06T19:00:00.000Z", lastSeenAt: "2026-11-06T19:00:00.000Z", status,
    revision: { version: 3, sequence },
  };
}

function makeRecordingPresentationRuntime() {
  const writes = [];
  return {
    writes,
    runtime: {
      async getRun() { throw Error("unexpected Run read"); },
      async transition(command) {
        if (command.kind !== "instance_presentation") throw Error("unexpected Instance transition");
        writes.push(command);
        return {
          instanceId: command.instanceId,
          recorded: true,
          ...(command.ordering ? { record: makeInstanceRecord(command.ordering.presenceSequence, command.status) } : {}),
        };
      },
      async holdUsageLimit() { throw Error("unexpected usage-limit hold"); },
    },
  };
}

test("instance record relay: ordered sequence + hibernation, fanout order, cross-cell validation, reachability checkpoints, and HUB-C9 concurrency bound", async (t) => {
  const authority = makeRecordingPresentationRuntime();
  const { transport } = productionAgentInstanceTransport(authority.runtime);
  const socket = new FakeSocket();
  assert.equal(transport.rehydrate(socket, agentInstanceAttachment({ run: { instanceId: INST_1, connectionVersion: 3, presenceSequence: 7 } })), true);
  await transport.handleFrame(socket, socketFrame("presence_update", { status: "busy", model: "gpt", activity: "Running tests" }));
  await transport.handleFrame(socket, socketFrame("presence_update", { status: "idle", model: "gpt" }));
  assert.deepEqual(authority.writes.map((w) => w.ordering), [
    { expectedVersion: 3, runId: "run-1", presenceSequence: 8 },
    { expectedVersion: 3, runId: "run-1", presenceSequence: 9 },
  ]);
  const saved = transport.hibernationAttachment(socket);
  assert.equal(saved.session.run.presenceSequence, 9);
  const { transport: restored } = productionAgentInstanceTransport(makeRecordingPresentationRuntime().runtime);
  const again = new FakeSocket();
  assert.equal(restored.rehydrate(again, saved), true);
  assert.equal(restored.hibernationAttachment(again).session.run.presenceSequence, 9);
  for (const bad of [0, -1, 1.5]) {
    const invalid = structuredClone(saved);
    invalid.session.run.presenceSequence = bad;
    assert.equal(restored.rehydrate(new FakeSocket(), invalid), false);
  }

  // Fanout order: instance_records -> instance_activity -> enhanced_presence.
  const freshAuth = makeRecordingPresentationRuntime();
  const { factory: fanoutFactory, transport: fanoutTransport } = productionAgentInstanceTransport(freshAuth.runtime);
  const fanoutSocket = new FakeSocket();
  assert.equal(fanoutTransport.rehydrate(fanoutSocket, agentInstanceAttachment({ run: { instanceId: INST_1, connectionVersion: 3 } })), true);
  await fanoutTransport.handleFrame(fanoutSocket, socketFrame("presence_update", { status: "busy", model: "gpt", activity: "Running tests" }));
  const sent = [];
  await fanoutFactory.onAgentPresenceChange({
    reason: "update", session: fanoutTransport.liveSessions()[0], status: "busy",
    deliver: (userId, frame) => { sent.push([userId, frame]); return true; },
    deliverAgentPresence: (userId, _ch, card) => { if (card) sent.push([userId, card]); return true; },
    deliverPresenceChannel: () => true,
  });
  assert.deepEqual(sent.map(([u, f]) => [u, f.type]), [
    ["user-1", "instance_records"], ["user-1", "instance_activity"], ["user-1", "enhanced_presence"],
  ]);
  assert.deepEqual(sent[0][1].records, [makeInstanceRecord(1)]);
  assert.deepEqual(sent[1][1].activities, [{ instanceId: INST_1, channelId: CH_1, revision: { version: 3, sequence: 1 }, activity: "Running tests" }]);

  // Cross-cell body carries records & work for its own Channel only.
  const activity = { instanceId: INST_1, channelId: CH_1, revision: { version: 3, sequence: 2 }, intent: "fix" };
  const body = JSON.parse(channelAgentPresenceDeliveryBody({
    channelId: CH_1, reason: "update", records: [makeInstanceRecord(2)], activities: [activity],
    recipients: [{ userId: "user-2", digest: false, card: false, channel: false, immediate: [] }],
  }));
  const parsed = parseChannelAgentPresenceDelivery(body);
  assert.deepEqual([parsed.records, parsed.activities], [[makeInstanceRecord(2)], [activity]]);
  const { status: _omittedStatus, ...withoutStatus } = makeInstanceRecord(2);
  for (const invalidRecords of [[{ ...makeInstanceRecord(2), channelId: "channel-2" }], [{ id: INST_1 }], [withoutStatus]]) {
    assert.equal(parseChannelAgentPresenceDelivery({ ...body, records: invalidRecords }), undefined);
  }

  // Machine reachability transitions checkpoint in socket order.
  const reachAuth = makeRecordingPresentationRuntime();
  const reachBackend = productionAgentInstanceTransport(reachAuth.runtime).factory.agentInstance();
  let reachable = true;
  reachBackend.observeMachineReachability(() => reachable);
  const shown = [];
  const reachTransport = new AgentInstanceRuntimeTransport(reachBackend, undefined, async ({ reason, session }) => {
    shown.push([reason, session.run.presenceSequence]);
  });
  const reachAtt = agentInstanceAttachment({ run: { instanceId: INST_1, connectionVersion: 3 } });
  const reachSocket = new AttachedSocket(reachAtt);
  assert.equal(reachTransport.rehydrate(reachSocket, reachAtt), true);
  await reachTransport.handleFrame(reachSocket, socketFrame("presence_update", { status: "busy", model: "gpt" }));
  const settleReach = () => reachTransport.handleFrame(reachSocket, socketFrame("ping", { requestId: "settle" }));
  reachable = false; reachTransport.reprojectMachine(() => true); await settleReach();
  reachable = true; reachTransport.reprojectMachine(() => true); await settleReach();
  reachTransport.reprojectMachine(() => false); await settleReach();
  assert.deepEqual(reachAuth.writes.map((w) => [w.ordering.presenceSequence, w.presentation.offlineReason, w.status]), [
    [1, undefined, "busy"], [2, "machine_offline", "busy"], [3, undefined, "busy"],
  ]);
  assert.deepEqual(shown, [["update", 1], ["update", 2], ["update", 3]]);
  assert.equal(reachSocket.attachment.session.run.presenceSequence, 3);

  // HUB-C9: bounded concurrency, flap coalescing, structured RuntimeDatabaseFailure.
  const envelopes = captureErrorReports(t);
  const consoleErrors = [];
  t.mock.method(console, "error", (...args) => consoleErrors.push(args));
  t.mock.method(console, "warn", () => {});
  const slotError = Object.assign(new Error("remaining connection slots are reserved for roles with the SUPERUSER attribute"), { code: "53300" });
  const failingDb = createDiagnosticDatabase({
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
  } catch (error) { capturedDbError = error; }

  let inFlight = 0;
  let peakInFlight = 0;
  const started = [];
  const gates = [];
  let failSecond = true;
  const boundedTransport = new AgentInstanceRuntimeTransport({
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
        if (failSecond && session.run.instanceId === "channel-1:2") { failSecond = false; throw capturedDbError; }
      } finally { inFlight -= 1; }
    },
  });
  const sockets = Array.from({ length: 6 }, (_, i) => {
    const att = agentInstanceAttachment({ run: { instanceId: `channel-1:${i + 1}`, connectionVersion: 3 } });
    const sock = new AttachedSocket(att);
    assert.equal(boundedTransport.rehydrate(sock, att), true);
    return sock;
  });
  boundedTransport.reprojectMachine(() => true);
  boundedTransport.reprojectMachine(() => true);
  const settledAll = Promise.all(sockets.map((s, i) => boundedTransport.handleFrame(s, socketFrame("ping", { requestId: `settle-${i}` }))));
  while (started.length < sockets.length || gates.length > 0) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    while (gates.length > 0) gates.shift()();
  }
  await settledAll;
  await sendErrorReports();
  assert.equal(peakInFlight, REPROJECT_MACHINE_CONCURRENCY);
  assert.equal(started.length, sockets.length);
  assert.equal(consoleErrors.length, 0);
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.equal(events[0].exception.values[0].type, "RuntimeDatabaseFailure");
  assert.match(String(events[0].extra?.database_failure_1 ?? ""), /runtime\.instance\.presentation.*53300/);
});

test("resting instance wake gating, addressed wake rejections, and continuation stop retention semantics", async () => {
  for (const body of ["hello", "@claude:3 can you check?", "/goal ship it", "continue the review", "@codex:117 continue", "`@auto repo:owner/repo`", "> @auto review"]) {
    assert.equal(productMessageWakesRestingInstances(body), true, body);
  }
  for (const body of [
    "/kill all", "@helper:1 /model test", "@claude:3:stop", "@claude:3:reborn continue",
    "@claude:3:handoff:@codex go", "@auto repo:owner/repo audit the batch", "@auto harness:claude check the release", "@claude repo:owner/repo fix it",
  ]) {
    assert.equal(productMessageWakesRestingInstances(body), false, body);
  }

  const calls = [];
  const env = {};
  await dispatchRestingInstanceWake({
    env, channelId: CH_1, messageId: "message-1", body: "hello", actorUserId: "user-1", senderKind: "user", senderId: "user-1",
  }, async (wakeEnv, request) => { calls.push({ wakeEnv, request }); return { woken: [], refused: [] }; });
  assert.equal(calls[0].wakeEnv, env);
  assert.deepEqual(calls[0].request, {
    commandId: "resting-wake:message-1", channelId: CH_1, sourceMessageId: "message-1", prompt: "hello", actorUserId: "user-1",
  });
  await assert.rejects(dispatchRestingInstanceWake({
    env, channelId: CH_1, messageId: "message-2", body: "hello", actorUserId: "user-1", senderKind: "user", senderId: "user-1",
  }, async () => { throw new Error("Resting Instance wake failed"); }), /Resting Instance wake failed/u);

  const quotaDetail = { model: "claude-opus-4-6", resetsAt: "2026-12-03T18:00:00.000Z" };
  const offlineDetail = [{ machineId: "machine-1", machineName: "build-box" }];
  assert.deepEqual(addressedRestingWakeRejections("@claude:8\n\n**Request** `request:rtest123456`", [
    { instanceId: "ch:8", channelInstanceId: 8, names: ["claude", "ch:8"], code: "registration_disabled" },
  ]), [{ sourceMention: "@claude:8", targetRef: "claude", code: "registration_disabled" }]);
  assert.deepEqual(addressedRestingWakeRejections("＠Claude:8 please check and @codex:2 check too", [
    { instanceId: "ch:8", channelInstanceId: 8, names: ["claude"], code: "registration_quota_exhausted", quotaExhausted: quotaDetail },
    { instanceId: "ch:2", channelInstanceId: 2, names: ["codex"], code: "registration_daemon_offline", offline: offlineDetail },
  ]), [
    { sourceMention: "＠Claude:8", targetRef: "Claude", code: "registration_quota_exhausted", quotaExhausted: quotaDetail },
    { sourceMention: "@codex:2", targetRef: "codex", code: "registration_daemon_offline", offline: offlineDetail },
  ]);
  for (const body of ["hello everyone", "quoted `@claude:8` and\n```\n@claude:8\n```"]) {
    assert.deepEqual(addressedRestingWakeRejections(body, [
      { instanceId: "ch:8", channelInstanceId: 8, names: ["claude"], code: "registration_disabled" },
    ]), []);
  }

  // Continuation stop status retention matching (handoff vs reborn + legacy callers).
  const pgEnv = { RELAY_POSTGRES: { connectionString: "postgres://unused" }, RELAY_POSTGRES_SHARD_ID: "shard" };
  const stopPayload = (kind, preserve = true) => ({
    type: "machine_stop_agent", requestId: `${kind}:0-stop:s`, runId: "run-old", channelId: "channel",
    executionKey: "exec", agentId: "instance", instanceId: "instance",
    ...(preserve ? { preserveInstanceForReborn: true } : {}),
    worktreeDisposition: "retain", reason: kind === "reborn" ? "Durable reborn requested" : "Handoff requested",
  });
  const intentRow = (kind, payload = stopPayload(kind)) => ({
    stop_control_id: `${kind}:0-stop:s`, source_run_id: "run-old", source_instance_id: "instance",
    owner_user_id: "owner", machine_id: "machine", hostname: "host", stop_payload_json: payload,
  });
  const storedStop = (stored, resultJson = { ok: true }) => machineRepository(pgEnv, {
    cacheMode: "disabled",
    transaction: async (_context, callback) => callback({
      query: async (query) => query.name === "machine_control_status_v3" ? [{
        command_type: "stop", payload_json: stored, status: "completed", result_json: resultJson,
        completed_at: null, machine_id: "machine", hostname: "host",
      }] : [],
    }),
  });
  const readStatus = (row, stored) => machineCommandStatus(storedStop(stored), "rebornStop", continuationStopStatusQuery(row));
  for (const kind of ["handoff", "reborn"]) {
    assert.equal((await readStatus(intentRow(kind), stopPayload(kind))).status, "completed");
  }
  const legacyHandoff = stopPayload("handoff", false);
  assert.equal((await readStatus(intentRow("handoff", legacyHandoff), legacyHandoff)).status, "completed");
  await assert.rejects(readStatus(intentRow("reborn"), legacyHandoff), { status: 403 });
  await assert.rejects(readStatus(intentRow("handoff", legacyHandoff), stopPayload("reborn")), { status: 403 });
  const { preserveInstanceForReborn: _omitted, ...legacyQuery } = continuationStopStatusQuery(intentRow("reborn"));
  await assert.rejects(machineCommandStatus(storedStop(legacyHandoff, null), "rebornStop", legacyQuery), { status: 403 });
});

test("standby collaborator ranking, preferFastReply preferredCollaborator locking, hibernation round-trip, and auth", async () => {
  const makeCandidate = ({ key, ...overrides } = {}) => ({
    displayName: overrides.displayName ?? "codex",
    description: overrides.description ?? "",
    models: overrides.models ?? [],
    workspaceReferences: [],
    workspaces: [],
    machineName: overrides.machineName ?? "Workstation",
    supportsRepoCheckout: true,
    ...overrides,
    key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-a", harness: "codex", ...key },
  });
  const fast = makeCandidate({ key: { machineId: "m-fast", harness: "antigravity" }, displayName: "antigravity", firstReplyLatencies: [{ model: "", effort: "", ms: 1200 }] });
  const slow = makeCandidate({ key: { machineId: "m-slow", harness: "claude" }, displayName: "claude", firstReplyLatencies: [{ model: "", effort: "", ms: 6000 }] });
  const signedOut = makeCandidate({ key: { machineId: "m-out", harness: "codex" }, displayName: "codex", signedOut: true });
  const noAuto = makeCandidate({ key: { machineId: "m-manual", harness: "gemini" }, displayName: "gemini", autoAssign: false });
  const offered = [slow, signedOut, noAuto, fast];
  assert.deepEqual(rankStandbyCollaborators(offered, Date.now(), "first").map((i) => i.candidate.key), [fast.key]);
  assert.deepEqual(rankStandbyCollaborators(offered).map((i) => i.candidate.key.harness), ["antigravity", "claude"]);

  const noJevChooser = registrationLaunchChooser(async () => { throw new Error("Jev should not be called on preferFastReply"); });
  const baseChoice = { message: "Help me review this architecture.", tags: {}, managedWorkspace: true, automaticHarness: true, askToStart: true, preferFastReply: true };
  const locked = await noJevChooser({
    ...baseChoice, candidates: [fast, slow],
    preferredCollaborator: { ownerUserId: "user-1", machineId: "m-slow", harness: "claude", agentName: "claude" },
  });
  assert.deepEqual([locked.key.harness, locked.key.machineId], ["claude", "m-slow"]);
  const fallback = await noJevChooser({
    ...baseChoice, candidates: [fast],
    preferredCollaborator: { ownerUserId: "user-1", machineId: "m-offline", harness: "claude" },
  });
  assert.equal(fallback.key.harness, "antigravity");

  const olderClaude = makeCandidate({
    key: { machineId: "m-old", harness: "claude" }, displayName: "claude", supportsRepoCheckout: false,
    workspaceReferences: ["dir:/srv/legacy"],
    workspaces: [{ reference: "dir:/srv/legacy", machineId: "m-old", canonicalCwd: "/srv/legacy", description: "Legacy dir" }],
    firstReplyLatencies: [{ model: "", effort: "", ms: 500 }],
  });
  const modernCodex = makeCandidate({ key: { machineId: "m-modern", harness: "codex" }, displayName: "codex", firstReplyLatencies: [{ model: "", effort: "", ms: 2000 }] });
  const mixedLocked = await noJevChooser({
    ...baseChoice, candidates: [olderClaude, modernCodex],
    preferredCollaborator: { ownerUserId: "user-1", machineId: "m-modern", harness: "codex", agentName: "codex" },
  });
  assert.deepEqual([mixedLocked.key.harness, mixedLocked.key.machineId], ["codex", "m-modern"]);

  const jevCalls = [];
  const jevChooser = registrationLaunchChooser(async ({ questions }) => {
    jevCalls.push(Object.keys(questions));
    return {
      answers: Object.fromEntries(Object.entries(questions).map(([k, q]) => {
        if (q.type === "score") return [k, { score: 1, probabilities: { "0": 0, "1": 1 } }];
        const selected = k === "intent" ? "summon" : Object.keys(q.criteria).at(-1);
        return [k, { choice: selected, probabilities: Object.fromEntries(Object.keys(q.criteria).map((v) => [v, v === selected ? 1 : 0])) }];
      })),
    };
  });
  const reverseLocked = await jevChooser({
    ...baseChoice, candidates: [olderClaude, modernCodex],
    preferredCollaborator: { ownerUserId: "user-1", machineId: "m-old", harness: "claude", agentName: "claude" },
  });
  assert.deepEqual([reverseLocked.key.harness, reverseLocked.key.machineId], ["claude", "m-old"]);
  assert.ok(jevCalls.every((keys) => !keys.some((k) => k.startsWith("fit_"))));

  const now = new Date().toISOString();
  const restored = parseMachineDaemonHibernationAttachment(serializeMachineDaemonHibernationAttachment({
    principal: { ownerUserId: "user-1", ownerEmail: "daniel@example.com", machineId: "machine-a", hostId: "host-a" },
    connectionEpoch: 3, displayName: "Workstation", capabilities: ["machine_warm_standby_v1"], machineMetadata: {},
    connectedAt: now, lastSeenAt: now,
    standbySlots: [{ spaceId: "space-1", harness: "antigravity", agentName: "antigravity", agentPresetId: "antigravity", phase: "ready", startedAt: now }],
  }));
  assert.deepEqual([restored?.session.standbySlots?.length, restored?.session.standbySlots?.[0]?.spaceId, restored?.session.standbySlots?.[0]?.phase],
    [1, "space-1", "ready"]);

  const app = new Hono();
  registerStandbyCollaboratorRoutes(app);
  for (const suffix of ["", "/prepare"]) {
    const res = await app.request(`/api/spaces/space-abc/standby-collaborator${suffix}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    });
    assert.equal(res.status, 401);
  }
});

test("PresenceAudiences transient DO degradation vs fatal rethrow, and trace batch auth + owner-cell routing", async (t) => {
  const inactiveMsg = "Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request.";
  const warned = t.mock.method(console, "warn", () => {});
  const inactiveStorage = {
    get() { throw new Error(inactiveMsg); },
    put() { throw new Error(inactiveMsg); },
    delete() { throw new Error(inactiveMsg); },
    list() { throw new Error(inactiveMsg); },
  };
  const audiences = new PresenceAudiences(inactiveStorage);
  const registration = { ownerUserId: "user-1", machineId: "machine-1", harness: "codex" };
  const audience = { channelId: CH_1, spaceId: "space-1", readAt: Date.now(), registration, quotaCheckedThrough: 0 };
  await audiences.remember("instance-1", audience);
  assert.deepEqual(await audiences.audience("instance-1"), audience);
  await audiences.forget("instance-1");
  assert.equal(await audiences.audience("instance-1"), undefined);
  await audiences.rememberQuota(registration, undefined);
  assert.equal((await audiences.quota(registration))?.quota, undefined);
  await audiences.forgetSpace("space-1");
  assert.equal(warned.mock.calls.length >= 4, true);
  assert.equal(warned.mock.calls.every((c) => c.arguments[0] === "Presence audience cache storage skipped during transient Durable Object failure"), true);

  const fatalAudiences = new PresenceAudiences({
    async get() { throw new Error("disk corruption"); },
    async put() { throw new Error("disk corruption"); },
    async delete() { throw new Error("disk corruption"); },
    async list() { throw new Error("disk corruption"); },
  });
  await assert.rejects(() => fatalAudiences.forget("instance-1"), /disk corruption/u);

  // Trace authorization batch deduplication and fail-closed parsing.
  assert.deepEqual(traceAuthorizationChecksForChannels("user:a", ["channel:1", "channel:2", "channel:1"]), [
    { userId: "user:a", channelId: "channel:1" },
    { userId: "user:a", channelId: "channel:2" },
  ]);
  assert.deepEqual([
    ...authorizedTraceChannelIds({
      instanceId: "instance:1",
      decisions: [
        { userId: "user:a", channelId: "channel:1", allowed: false },
        { userId: "user:a", channelId: "channel:2", allowed: true },
      ],
    }, "instance:1", "user:a", ["channel:1", "channel:2"]),
  ], ["channel:2"]);

  // Trace history owner-cell routing (available vs host_offline).
  const traceEnv = { RELAY_POSTGRES: { connectionString: "postgres://test" }, RELAY_POSTGRES_SHARD_ID: "shard-test" };
  const makeTraceFixture = (cellAnswers) => {
    const asked = [];
    class PostgresTraceAccessRepository {
      async authorize({ instanceId }) {
        return { allowed: true, traceRoute: { instanceId, channelId: CH_1, terminal: false, ownerUserId: "owner" } };
      }
    }
    const app = createObservabilityMemoryApp({
      "@xmatrix/db": { PostgresTraceAccessRepository },
      "./relay-runtime": { RELAY_RUNTIME_AGENT_TRACE_PATH: "/internal/product-trace/instance-events" },
      "./relay-authority-locator": {
        relayRuntimeCellsForOwners: (_env, owners) => owners.map((o) => `user-${o}`)
          .map((name) => ({ fetch: async () => { asked.push(name); return Response.json(cellAnswers[name]); } })),
      },
      "./trace-authorization-batch": { traceAuthorizationChecksForChannels: () => [] },
      "./index-shared": {
        requireAuth: async () => ({ id: "owner" }),
        getRelayRuntime: () => { throw new Error("trace reads name the owner's cells"); },
        requestErrorResponse: (context, error) => context.json({ error: error.message }, 500),
      },
    });
    return { app, asked };
  };
  const online = makeTraceFixture({ "user-owner": { availability: "available", complete: true, events: [], nextCursor: null } });
  const onlineRes = await online.app.request("/api/trace/instances/instance-1/events?limit=10", {}, traceEnv);
  assert.equal(onlineRes.status, 200);
  assert.equal((await onlineRes.json()).availability, "available");
  assert.deepEqual(online.asked, ["user-owner"]);

  const offlineRes = await makeTraceFixture({
    "user-owner": { availability: "unavailable", complete: false, events: [], reason: "host_offline" },
  }).app.request("/api/trace/instances/instance-1/events?limit=10", {}, traceEnv);
  const offlineBody = await offlineRes.json();
  assert.deepEqual([offlineBody.availability, offlineBody.reason], ["unavailable", "host_offline"]);
});
