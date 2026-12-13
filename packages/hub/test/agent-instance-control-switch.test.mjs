import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_RUNTIME_TURN_INTERRUPT,
} from "@xmatrix/protocol";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import {
  agentInstanceAttachment,
  FakeSocket,
  productionAgentInstanceTransport,
} from "./support/runtime-transport.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

const MODELS = [
  { id: "fable", model: "fable", isDefault: true, supportedReasoningEfforts: [
    { reasoningEffort: "low" },
    { reasoningEffort: "high" },
  ] },
  { id: "opus", model: "opus", supportedReasoningEfforts: [{ reasoningEffort: "medium" }] },
];

function attachment({ channelInstanceId, presentation } = {}) {
  return agentInstanceAttachment({
    principal: { agentName: "claude" },
    run: { instanceStatus: "idle", ...(channelInstanceId ? { channelInstanceId } : {}) },
    session: { presentation: presentation ?? { model: "opus", models: MODELS } },
  });
}

/** A live transport plus the socket its one Instance is on. */
function liveTransport({ awaitControlResult, ...options } = {}) {
  const socket = new FakeSocket();
  const transport = new AgentInstanceRuntimeTransport(
    awaitControlResult ? { awaitControlResult } : {},
  );
  assert.equal(transport.rehydrate(socket, attachment(options)), true);
  return { transport, socket };
}

test("a stable Profile address switches the selected Instance without relying on its label", async () => {
  const { transport } = liveTransport({ channelInstanceId: "2" });
  const outcome = await transport.switchInstanceControl({ channelId: "channel-1", target: "agent-1:2", kind: "model" });
  assert.equal(outcome.status, "catalog");
  assert.deepEqual(await transport.switchInstanceControl({ channelId: "channel-1", target: "agent-2:2", kind: "model" }),
    { status: "no_instance" });
});

test("a switch reaches the addressed instance and reports what it confirmed", async () => {
  let seen;
  let timeoutMs;
  const { transport, socket } = liveTransport({
    awaitControlResult: (binding, timeout) => {
      seen = binding;
      timeoutMs = timeout;
      return Promise.resolve({ value: "fable" });
    },
  });

  const outcome = await transport.switchInstanceControl({
    channelId: "channel-1",
    target: "claude:1",
    kind: "model",
    value: "fable",
  });

  assert.deepEqual(outcome, { status: "switched", selected: "fable" });
  assert.equal(socket.sent.length, 1);
  assert.equal(socket.sent[0].type, "agent_model_switch_requested");
  assert.equal(socket.sent[0].model, "fable");
  assert.equal(seen.kind, "model");
  assert.equal(seen.instanceId, "instance-1");
  // The waiter must be keyed by the same request the socket was told to answer.
  assert.equal(seen.requestId, socket.sent[0].requestId);
  // Cancellation and provider confirmation are separate phases for Claude.
  assert.equal(timeoutMs, 30_000);
});

test("the production waiter preserves a cancelled turn for continuation", async () => {
  const { transport } = productionAgentInstanceTransport();
  const socket = new FakeSocket();
  assert.equal(transport.rehydrate(socket, attachment({
    presentation: { model: "fable", effort: "medium", models: MODELS },
  })), true);

  const switching = transport.switchInstanceControl({
    channelId: "channel-1",
    target: "claude:1",
    kind: "effort",
    value: "high",
  });
  const request = socket.sent[0];
  assert.equal(request.type, "agent_effort_switch_requested");
  await transport.handleFrame(socket, JSON.stringify({
    type: "agent_effort_switch_result",
    requestId: request.requestId,
    effort: "high",
    interruptedTurn: true,
  }));

  assert.deepEqual(await switching, {
    status: "switched",
    selected: "high",
    continuation: { instanceId: "instance-1", requestId: request.requestId },
  });
});

test("the production signal port routes agent_turn_interrupt_result and preserves queued switch & interrupt fields", async () => {
  const { transport } = productionAgentInstanceTransport();
  const socket = new FakeSocket();
  assert.equal(transport.rehydrate(socket, agentInstanceAttachment({
    principal: { agentName: "claude" },
    run: { instanceStatus: "busy" },
    session: {
      presentation: { model: "opus", effort: "medium", models: MODELS },
      clientCapabilities: [AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH],
    },
  })), true);

  const switching = transport.switchInstanceControl({
    channelId: "channel-1",
    target: "claude:1",
    kind: "model",
    value: "fable",
  });
  const switchReq = socket.sent[0];
  assert.equal(switchReq.type, "agent_model_switch_requested");
  await transport.handleFrame(socket, JSON.stringify({
    type: "agent_model_switch_result",
    requestId: switchReq.requestId,
    model: "fable",
    queued: true,
  }));
  const switchOutcome = await switching;
  assert.equal(switchOutcome.status, "switched");
  assert.equal(switchOutcome.nextTurn, true);
  assert.equal(switchOutcome.summary, "下一轮起用 fable");
  assert.equal(switchOutcome.switchRequestId, switchReq.requestId);

  const interrupting = transport.interruptInstanceTurn({
    channelId: "channel-1",
    instanceIds: ["instance-1"],
    reason: "cancel busy turn",
  });
  const intReq = socket.sent[1];
  assert.equal(intReq.type, "agent_turn_interrupt_requested");
  await transport.handleFrame(socket, JSON.stringify({
    type: "agent_turn_interrupt_result",
    requestId: intReq.requestId,
    outcome: "interrupted",
    executionId: "exec-99",
  }));
  const [intOutcome] = await interrupting;
  assert.equal(intOutcome.status, "interrupted");
  assert.equal(intOutcome.executionId, "exec-99");
});

test("XMATRIX-HUB-7P: a late or expired switch result is ignored without failing the session, while a binding mismatch still fails closed", async () => {
  const { transport } = productionAgentInstanceTransport();
  const socket = new FakeSocket();
  const foreign = new FakeSocket();
  assert.equal(transport.rehydrate(socket, attachment({
    presentation: { model: "fable", effort: "medium", models: MODELS },
  })), true);
  assert.equal(transport.rehydrate(foreign, agentInstanceAttachment({
    principal: { agentName: "claude", runId: "run-2", executionKey: "execution-2" },
    run: { instanceId: "instance-2", channelInstanceId: "2", instanceStatus: "idle" },
    session: { presentation: { model: "fable", models: MODELS } },
  })), true);

  const lateLogged = await capturingConsole(async () => {
    await transport.handleFrame(socket, JSON.stringify({
      type: "agent_model_switch_result",
      requestId: "expired-req-1",
      model: "opus",
    }));
    await transport.handleFrame(socket, JSON.stringify({
      type: "agent_effort_switch_result",
      requestId: "expired-req-2",
      effort: "high",
    }));
  });
  assert.deepEqual(socket.sent, []);
  assert.equal(lateLogged.error.length, 0);
  assert.deepEqual(
    lateLogged.warn.map(([, detail]) => detail),
    [{ kind: "model" }, { kind: "effort" }],
  );

  // A foreign Instance answering a live pending requestId still fails closed
  // and leaves the rightful Instance's switch intact.
  const switching = transport.switchInstanceControl({
    channelId: "channel-1",
    target: "claude:1",
    kind: "model",
    value: "opus",
  });
  const request = socket.sent[0];
  assert.equal(request.type, "agent_model_switch_requested");

  const mismatchLogged = await capturingConsole(async () => {
    await transport.handleFrame(foreign, JSON.stringify({
      type: "agent_model_switch_result",
      requestId: request.requestId,
      model: "opus",
    }));
  });
  assert.equal(foreign.sent.length, 1);
  assert.equal(foreign.sent[0].type, "error");
  assert.equal(mismatchLogged.error.length, 1);

  await transport.handleFrame(socket, JSON.stringify({
    type: "agent_model_switch_result",
    requestId: request.requestId,
    model: "opus",
  }));
  assert.deepEqual(await switching, { status: "switched", selected: "opus" });
});

test("the channel-instance ordinal selects which instance is addressed", async () => {
  const { transport } = liveTransport({
    channelInstanceId: "3",
    awaitControlResult: () => Promise.resolve({ value: "fable" }),
  });

  assert.deepEqual(
    await switchToFable(transport),
    { status: "no_instance" },
  );
  assert.equal(
    (await transport.switchInstanceControl({
      channelId: "channel-1", target: "claude:3", kind: "model", value: "fable",
    })).status,
    "switched",
  );
});

test("another channel's instance is never addressable", async () => {
  const { transport } = liveTransport({
    awaitControlResult: () => Promise.resolve({ value: "fable" }),
  });
  assert.deepEqual(
    await transport.switchInstanceControl({
      channelId: "channel-2", target: "claude:1", kind: "model", value: "fable",
    }),
    { status: "no_instance" },
  );
});

test("a bare command reports the catalog without touching the socket", async () => {
  const { transport, socket } = liveTransport({
    awaitControlResult: () => Promise.reject(new Error("must not be asked")),
  });

  assert.deepEqual(
    await transport.switchInstanceControl({
      channelId: "channel-1", target: "claude:1", kind: "model",
    }),
    { status: "catalog", options: ["fable", "opus"], current: "opus" },
  );
  // Efforts belong to the selected model, so only opus's are offered.
  assert.deepEqual(
    await transport.switchInstanceControl({
      channelId: "channel-1", target: "claude:1", kind: "effort",
    }),
    { status: "catalog", options: ["medium"] },
  );
  assert.deepEqual(socket.sent, []);
});

test("a value outside the catalog is refused before the socket is asked", async () => {
  const { transport, socket } = liveTransport({
    awaitControlResult: () => Promise.reject(new Error("must not be asked")),
  });
  const outcome = await transport.switchInstanceControl({
    channelId: "channel-1", target: "claude:1", kind: "model", value: "gpt-5",
  });
  assert.equal(outcome.status, "error");
  assert.equal(outcome.message, "`gpt-5` is not one @claude:1 offers. It offers `fable`, `opus`.");
  assert.deepEqual(socket.sent, []);
});

test("a model is switched to by any selector its runtime lists for it", async () => {
  let asked;
  const { transport, socket } = liveTransport({
    presentation: { model: "claude-sonnet-5-5", models: [
      { id: "default", model: "claude-opus-5-5", displayName: "Default (recommended)", aliases: ["opus", "Opus 5.5"], isDefault: true },
      { id: "sonnet", model: "claude-sonnet-5-5", displayName: "Sonnet 5.5" }] },
    awaitControlResult: () => Promise.resolve({ value: "claude-opus-5-5" }),
  });
  const outcome = await transport.switchInstanceControl({
    channelId: "channel-1", target: "claude:1", kind: "model", value: "Opus",
  });
  asked = socket.sent[0]?.model;
  assert.deepEqual(outcome, { status: "switched", selected: "claude-opus-5-5" });
  assert.equal(asked, "claude-opus-5-5");
});

test("an instance that confirms a different value is a failure, not a switch", async () => {
  const { transport } = liveTransport({
    awaitControlResult: () => Promise.resolve({ value: "opus" }),
  });
  const outcome = await switchToFable(transport);
  assert.equal(outcome.status, "error");
  assert.match(outcome.message, /confirmed `opus` instead of `fable`/u);
});

test("a timeout or instance error is reported rather than assumed applied", async () => {
  const timedOut = liveTransport({
    awaitControlResult: () => Promise.reject(new Error("waiter timeout")),
  });
  assert.deepEqual(
    await timedOut.transport.switchInstanceControl({
      channelId: "channel-1", target: "claude:1", kind: "model", value: "fable",
    }),
    { status: "error", message: "waiter timeout" },
  );

  const refused = liveTransport({
    awaitControlResult: () => Promise.resolve({ error: "model unavailable" }),
  });
  assert.deepEqual(
    await refused.transport.switchInstanceControl({
      channelId: "channel-1", target: "claude:1", kind: "model", value: "fable",
    }),
    { status: "error", message: "model unavailable" },
  );
});

test("a composition with no waiter registry refuses instead of half-switching", async () => {
  const { transport, socket } = liveTransport();
  const outcome = await switchToFable(transport);
  assert.equal(outcome.status, "error");
  assert.deepEqual(socket.sent, []);
});

function switchToFable(transport) {
  return transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" });
}

test("a cell that kept no catalog decides by the one the Instance row holds", async () => {
  let asked;
  const { transport, socket } = liveTransport({
    presentation: { model: "opus" },
    awaitControlResult: (binding) => {
      asked = binding;
      return Promise.resolve({ value: "fable" });
    },
  });
  // With no catalog anywhere the runtime is asked as written and answers for itself.
  const unknown = await transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "Fable" });
  assert.deepEqual(unknown, { status: "switched", selected: "fable" });
  assert.equal(asked.kind, "model");
  assert.equal(socket.sent.at(-1).model, "Fable");

  const listed = await transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model",
    reportedModels: MODELS });
  assert.deepEqual(listed, { status: "catalog", options: ["fable", "opus"], current: "opus" });
  const switched = await transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model",
    value: "fable", reportedModels: MODELS });
  assert.deepEqual(switched, { status: "switched", selected: "fable" });
  assert.equal(socket.sent.some((frame) => frame.type === "agent_model_switch_requested"), true);
});

test("a catalog with more than 100 models and defaultReasoningEffort stays addressable", async () => {
  const reportedModels = [
    ...Array.from({ length: 100 }, (_, index) => ({ id: `model-${index}`, model: `model-${index}` })),
    { id: "tail", model: "model-101", aliases: Array.from({ length: 10 }, (_, index) => `tail-${index + 1}`),
      defaultReasoningEffort: "medium" },
  ];
  const { transport, socket } = liveTransport({
    presentation: { model: "model-101" },
    awaitControlResult: () => Promise.resolve({ value: "model-101" }),
  });
  const catalog = await transport.switchInstanceControl({
    channelId: "channel-1", target: "claude:1", kind: "model", reportedModels,
  });
  assert.equal(catalog.status, "catalog");
  assert.equal(catalog.options.length, 101);
  assert.deepEqual(await transport.switchInstanceControl({
    channelId: "channel-1", target: "claude:1", kind: "effort", reportedModels,
  }), { status: "catalog", options: ["medium"] });
  const switched = await transport.switchInstanceControl({
    channelId: "channel-1", target: "claude:1", kind: "model", value: "tail-10", reportedModels,
  });
  assert.deepEqual(switched, { status: "switched", selected: "model-101" });
  assert.equal(socket.sent.at(-1).model, "model-101");
});

test("includeSwitchReceipt exposes instanceId, switchRequestId, and previousValue on immediate switches without changing default callers", async () => {
  const { transport, socket } = liveTransport({
    presentation: { model: "fable", effort: "low", models: MODELS },
    awaitControlResult: () => Promise.resolve({ value: "high" }),
  });
  const outcome = await transport.switchInstanceControl({
    channelId: "channel-1",
    target: "claude:1",
    kind: "effort",
    value: "high",
    includeSwitchReceipt: true,
  });
  assert.deepEqual(outcome, {
    status: "switched",
    selected: "high",
    instanceId: "instance-1",
    switchRequestId: socket.sent[0].requestId,
    previousValue: "low",
  });
});
