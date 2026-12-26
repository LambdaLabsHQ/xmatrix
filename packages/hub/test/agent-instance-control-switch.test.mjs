import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import {
  AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_RUNTIME_TURN_INTERRUPT,
} from "@xmatrix/protocol";
import { AGENT_HOST_TRACE_MAX_PENDING_REQUESTS_PER_INSTANCE } from "../src/agent-host-trace.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { AGENT_INSTANCE_HUB_CAPABILITIES } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { messageCall } from "../src/runtime-transport/runtime-messages.ts";
import { recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";
import {
  agentInstanceAttachment,
  FakeSocket,
  productionAgentInstanceTransport,
} from "./support/runtime-transport.mjs";

const MODELS = [
  { id: "fable", model: "fable", isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "high" }] },
  { id: "opus", model: "opus", supportedReasoningEfforts: [{ reasoningEffort: "medium" }] },
];

const HUMAN_SENDER = { kind: "user", identityId: "user:user-1", userId: "user-1", label: "User", email: "user@example.test" };

function switchAttachment({ channelInstanceId, presentation, instanceStatus = "idle", clientCapabilities } = {}) {
  return agentInstanceAttachment({
    principal: { agentName: "claude" },
    run: { instanceStatus, ...(channelInstanceId ? { channelInstanceId } : {}) },
    session: {
      presentation: presentation ?? { model: "opus", models: MODELS },
      ...(clientCapabilities ? { clientCapabilities } : {}),
    },
  });
}

function liveTransport({ awaitControlResult, ...options } = {}) {
  const socket = new FakeSocket();
  const transport = new AgentInstanceRuntimeTransport(awaitControlResult ? { awaitControlResult } : {});
  assert.equal(transport.rehydrate(socket, switchAttachment(options)), true);
  return { transport, socket };
}

function deliveryAttachment(instanceStatus, runtimeStatus, runOverrides = {}) {
  return agentInstanceAttachment({
    run: { instanceStatus, ...runOverrides },
    session: runtimeStatus ? { presentation: { runtimeState: { status: runtimeStatus } } } : {},
  });
}

function connectSocket(transport, att) {
  const socket = new FakeSocket();
  assert.equal(transport.rehydrate(socket, att), true);
  return socket;
}

function deliverToOne(att, message) {
  const transport = new AgentInstanceRuntimeTransport({});
  const socket = connectSocket(transport, att);
  const delivery = transport.deliverChannelMessage({ channelId: "channel-1", sentAt: new Date().toISOString(), ...message });
  return { delivery, frame: socket.sent.at(-1) };
}

test("instance control switch: addressing, catalogs, aliases, waiters, receipts, and error paths", async () => {
  // Stable Profile address vs foreign Profile; channelInstanceId ordinal & channel isolation.
  const { transport: tAddr } = liveTransport({ channelInstanceId: "2" });
  assert.equal((await tAddr.switchInstanceControl({ channelId: "channel-1", target: "agent-1:2", kind: "model" })).status, "catalog");
  assert.deepEqual(await tAddr.switchInstanceControl({ channelId: "channel-1", target: "agent-2:2", kind: "model" }), { status: "no_instance" });

  const { transport: tOrd } = liveTransport({ channelInstanceId: "3", awaitControlResult: () => Promise.resolve({ value: "fable" }) });
  assert.deepEqual(await tOrd.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" }), { status: "no_instance" });
  assert.deepEqual(await tOrd.switchInstanceControl({ channelId: "channel-2", target: "claude:3", kind: "model", value: "fable" }), { status: "no_instance" });
  assert.equal((await tOrd.switchInstanceControl({ channelId: "channel-1", target: "claude:3", kind: "model", value: "fable" })).status, "switched");

  // Bare catalog query + invalid value refusal touch no socket; effort catalog tracks selected model.
  const { transport: tCat, socket: sCat } = liveTransport({ awaitControlResult: () => Promise.reject(new Error("must not ask")) });
  assert.deepEqual(await tCat.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model" }), { status: "catalog", options: ["fable", "opus"], current: "opus" });
  assert.deepEqual(await tCat.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "effort" }), { status: "catalog", options: ["medium"] });
  const badVal = await tCat.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "gpt-5" });
  assert.deepEqual([badVal.status, badVal.message, sCat.sent.length], ["error", "`gpt-5` is not one @claude:1 offers. It offers `fable`, `opus`.", 0]);

  // Confirmed switch passes 30s timeout, matches requestId, supports aliases & includeSwitchReceipt.
  let seen; let timeoutMs;
  const { transport: tOk, socket: sOk } = liveTransport({
    presentation: { model: "claude-sonnet-5-5", effort: "low", models: [
      { id: "default", model: "claude-opus-5-5", displayName: "Default", aliases: ["opus", "Opus 5.5"], isDefault: true, supportedReasoningEfforts: [{ reasoningEffort: "high" }] },
      { id: "sonnet", model: "claude-sonnet-5-5", displayName: "Sonnet", supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "high" }] },
    ] },
    awaitControlResult: (b, t) => { seen = b; timeoutMs = t; return Promise.resolve({ value: b.kind === "model" ? "claude-opus-5-5" : "high" }); },
  });
  const aliasOutcome = await tOk.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "Opus" });
  assert.deepEqual(aliasOutcome, { status: "switched", selected: "claude-opus-5-5" });
  assert.deepEqual([sOk.sent[0].type, sOk.sent[0].model, seen.requestId, timeoutMs], ["agent_model_switch_requested", "claude-opus-5-5", sOk.sent[0].requestId, 30_000]);
  const withReceipt = await tOk.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "effort", value: "high", includeSwitchReceipt: true });
  assert.deepEqual(withReceipt, { status: "switched", selected: "high", instanceId: "instance-1", switchRequestId: sOk.sent[1].requestId, previousValue: "low" });

  // Mismatched confirmation, waiter timeout, instance refusal, and missing waiter fail cleanly.
  assert.match((await liveTransport({ awaitControlResult: () => Promise.resolve({ value: "opus" }) }).transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" })).message, /confirmed `opus` instead of `fable`/u);
  assert.deepEqual(await liveTransport({ awaitControlResult: () => Promise.reject(new Error("waiter timeout")) }).transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" }), { status: "error", message: "waiter timeout" });
  assert.deepEqual(await liveTransport({ awaitControlResult: () => Promise.resolve({ error: "model unavailable" }) }).transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" }), { status: "error", message: "model unavailable" });
  const noWaiter = liveTransport();
  assert.deepEqual([(await noWaiter.transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "fable" })).status, noWaiter.socket.sent.length], ["error", 0]);

  // Empty cell catalog falls back to raw ask or reportedModels (>100 models + defaultReasoningEffort).
  const reportedModels = [
    ...Array.from({ length: 100 }, (_, i) => ({ id: `model-${i}`, model: `model-${i}` })),
    { id: "tail", model: "model-101", aliases: ["tail-10"], defaultReasoningEffort: "medium" },
  ];
  let nextValue = "fable";
  const { transport: tRep, socket: sRep } = liveTransport({ presentation: { model: "model-101" }, awaitControlResult: () => Promise.resolve({ value: nextValue }) });
  assert.equal((await tRep.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "Fable" })).selected, "fable");
  nextValue = "model-101";
  assert.equal((await tRep.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", reportedModels })).options.length, 101);
  assert.deepEqual(await tRep.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "effort", reportedModels }), { status: "catalog", options: ["medium"] });
  assert.equal((await tRep.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "tail-10", reportedModels })).selected, "model-101");
  assert.equal(sRep.sent.at(-1).model, "model-101");
});

test("production signal port: interruptedTurn continuation, queued switch, turn interrupt, and HUB-7P late/foreign results", async () => {
  const { transport } = productionAgentInstanceTransport();
  const socket = connectSocket(transport, switchAttachment({
    instanceStatus: "busy",
    presentation: { model: "fable", effort: "medium", models: MODELS },
    clientCapabilities: [AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH],
  }));

  // Interrupted effort switch returns continuation receipt.
  const effSwitch = transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "effort", value: "high" });
  const effReq = socket.sent.at(-1);
  await transport.handleFrame(socket, JSON.stringify({ type: "agent_effort_switch_result", requestId: effReq.requestId, effort: "high", interruptedTurn: true }));
  assert.deepEqual(await effSwitch, { status: "switched", selected: "high", continuation: { instanceId: "instance-1", requestId: effReq.requestId } });

  // Queued model switch and turn interrupt results propagate through production signal port.
  const qSwitch = transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "opus" });
  const qReq = socket.sent.at(-1);
  await transport.handleFrame(socket, JSON.stringify({ type: "agent_model_switch_result", requestId: qReq.requestId, model: "opus", queued: true }));
  const qOut = await qSwitch;
  assert.deepEqual([qOut.status, qOut.nextTurn, qOut.summary, qOut.switchRequestId], ["switched", true, "下一轮起用 opus", qReq.requestId]);

  const interrupting = transport.interruptInstanceTurn({ channelId: "channel-1", instanceIds: ["instance-1"], reason: "cancel" });
  const intReq = socket.sent.at(-1);
  await transport.handleFrame(socket, JSON.stringify({ type: "agent_turn_interrupt_result", requestId: intReq.requestId, outcome: "interrupted", executionId: "exec-99" }));
  assert.deepEqual((await interrupting).map((o) => [o.status, o.executionId]), [["interrupted", "exec-99"]]);

  // HUB-7P: late/expired switch results warn cleanly; foreign instance answering live requestId fails closed.
  const foreign = connectSocket(transport, agentInstanceAttachment({
    principal: { agentName: "claude", runId: "run-2", executionKey: "exec-2" },
    run: { instanceId: "instance-2", channelInstanceId: "2", instanceStatus: "idle" },
    session: { presentation: { model: "fable", models: MODELS } },
  }));
  const late = await capturingConsole(async () => {
    await transport.handleFrame(socket, JSON.stringify({ type: "agent_model_switch_result", requestId: "expired-1", model: "opus" }));
    await transport.handleFrame(socket, JSON.stringify({ type: "agent_effort_switch_result", requestId: "expired-2", effort: "high" }));
  });
  assert.deepEqual([late.error.length, late.warn.map(([, d]) => d)], [0, [{ kind: "model" }, { kind: "effort" }]]);

  const liveSw = transport.switchInstanceControl({ channelId: "channel-1", target: "claude:1", kind: "model", value: "opus" });
  const liveReq = socket.sent.at(-1);
  const mismatch = await capturingConsole(() =>
    transport.handleFrame(foreign, JSON.stringify({ type: "agent_model_switch_result", requestId: liveReq.requestId, model: "opus" })),
  );
  assert.deepEqual([foreign.sent[0].type, mismatch.error.length], ["error", 1]);
  await transport.handleFrame(socket, JSON.stringify({ type: "agent_model_switch_result", requestId: liveReq.requestId, model: "opus" }));
  assert.equal((await liveSw).status, "switched");
});

test("channel delivery & interrupt status: steering, stop, peers, automation, self-skip, cross-channel, updates, receipts, and edit windows", async () => {
  // Steering interrupts regardless of idle/running presence; stop command is context only.
  for (const [is, rs] of [["idle", "running"], ["online", undefined], ["idle", "idle"]]) {
    const r = deliverToOne(deliveryAttachment(is, rs), { messageId: "m1", sequence: 1, body: "continue", from: HUMAN_SENDER });
    assert.deepEqual([r.delivery, r.frame.interruptRequested], [{ matched: 1, delivered: 1, interrupted: 1 }, true]);
  }
  const stop = deliverToOne(deliveryAttachment("online", "running"), { messageId: "s1", sequence: 2, body: "@Agent:1:stop", from: HUMAN_SENDER });
  assert.deepEqual([stop.delivery.interrupted, stop.frame.deliveryIntent, stop.frame.interruptRequested], [0, "context", undefined]);

  // Peer messages: all_live steers, none is context; scheduled automation interrupts only exact ordinal.
  const peer = { kind: "agent", identityId: "agent-peer", userId: "user-1", label: "Peer", email: "p@e.test" };
  const allLive = deliverToOne(deliveryAttachment("online", "running"), { messageId: "p1", sequence: 2, body: "ans", from: peer, metadata: { xmatrixWorkTargetInstanceId: "all_live" } });
  assert.deepEqual([allLive.frame.interruptRequested, allLive.frame.steerAllowed], [true, true]);
  const noneTarget = deliverToOne(deliveryAttachment("online", "running"), { messageId: "p2", sequence: 3, body: "@daniel", from: peer, metadata: { xmatrixWorkTargetInstanceId: "none" } });
  assert.equal(noneTarget.frame.deliveryIntent, "context");

  const autoT = new AgentInstanceRuntimeTransport({});
  const autoS = connectSocket(autoT, deliveryAttachment("idle", "idle", { channelInstanceId: "2" }));
  const deliverAuto = (body, seq) => autoT.deliverChannelMessage({ channelId: "channel-1", messageId: `a-${seq}`, sequence: seq, body, from: { kind: "agent", identityId: "agent-1", userId: "user-1", label: "Agent" }, sentAt: new Date().toISOString(), metadata: { xmatrixProvenance: "scheduled_automation" } });
  assert.equal(deliverAuto("@Agent:1 inspect", 1).interrupted, 0);
  assert.equal(deliverAuto("@Agent:2 inspect", 2).interrupted, 1);
  assert.equal(autoS.sent.at(-1).interruptRequested, true);

  // Author self-skip (both agent-1 and agent:agent-1) + sibling delivery; cross-channel reply self-skip & requester targeting.
  const sibAtt = (id, runId) => agentInstanceAttachment({ principal: { runId }, run: { instanceId: id, runId, instanceStatus: "online" }, session: { presentation: { runtimeState: { status: "running" } } } });
  const pairT = new AgentInstanceRuntimeTransport({});
  const author = connectSocket(pairT, deliveryAttachment("online", "running"));
  const sibling = connectSocket(pairT, sibAtt("instance-2", "run-2"));
  for (const identityId of ["agent-1", "agent:agent-1"]) {
    author.sent.length = 0; sibling.sent.length = 0;
    assert.deepEqual(pairT.deliverChannelMessage({ channelId: "channel-1", messageId: `own-${identityId}`, sequence: 3, body: "upd", from: { kind: "agent", identityId, instanceId: "instance-1", userId: "user-1", label: "Agent:1" }, sentAt: new Date().toISOString() }), { matched: 1, delivered: 1, interrupted: 1 });
    assert.deepEqual([author.sent.length, sibling.sent.at(-1).message.messageId], [0, `own-${identityId}`]);
  }
  const relayMsg = (id, crossChannelReply) => ({ channelId: "channel-1", messageId: `link:${id}`, sequence: 4, body: "ans", from: HUMAN_SENDER, sentAt: new Date().toISOString(), metadata: { xmatrixProvenance: "cross_channel_reply", crossChannelReply } });
  author.sent.length = 0;
  pairT.deliverChannelMessage(relayMsg("r1", { sourceChannelId: "away", sourceMessageId: "r1", linkMessageId: "l1", replierKind: "agent", replierAgentId: "channel-1:6", replierInstanceId: "instance-1" }));
  assert.equal(author.sent.length, 0);
  pairT.deliverChannelMessage(relayMsg("r2", { sourceChannelId: "away", sourceMessageId: "r2", linkMessageId: "l1", replierKind: "agent", replierAgentId: "away:3", replierInstanceId: "away:3", requesterInstanceId: "instance-1" }));
  assert.deepEqual([author.sent.at(-1).deliveryIntent, sibling.sent.at(-1).deliveryIntent], [undefined, "context"]);
  pairT.deliverChannelMessage(relayMsg("r3", { sourceChannelId: "away", sourceMessageId: "r3", linkMessageId: "l1", replierKind: "agent", replierAgentId: "away:3", replierInstanceId: "away:3", requesterInstanceId: "gone-inst" }));
  assert.equal(sibling.sent.at(-1).deliveryIntent, undefined);

  // Tombstone, edited diff, malformed update, connector receipt exact caller, and @-address interruptedInstances.
  const at = new Date().toISOString();
  const tomb = deliverToOne(deliveryAttachment("idle", "running"), { deliveryKind: "update", messageId: "m1", sequence: 1, body: "", deletedAt: at, sentAt: at, from: { kind: "agent", agentId: "agent-1", identityId: "agent-1", label: "Agent" } });
  assert.deepEqual([tomb.frame.type, "ackRequired" in tomb.frame], ["channel_message_updated", false]);
  const edit = deliverToOne(deliveryAttachment("busy", "running"), { deliveryKind: "update", messageId: "me", sequence: 2, entityVersion: 2, body: "rev", editedAt: at, sentAt: at, from: HUMAN_SENDER });
  assert.deepEqual([edit.frame.type, edit.frame.message.entityVersion, edit.delivery.interrupted], ["channel_message_updated", 2, 0]);
  assert.equal(deliverToOne(deliveryAttachment("idle", "idle"), { deliveryKind: "update", messageId: "mb", sequence: 3, body: "no ts", sentAt: at, from: HUMAN_SENDER }).delivery.matched, 0);

  const recT = new AgentInstanceRuntimeTransport({});
  const caller = connectSocket(recT, sibAtt("caller", "caller#1"));
  const other = connectSocket(recT, sibAtt("peer", "peer#1"));
  const receipt = { channelId: "channel-1", messageId: "rcpt", sequence: 1, body: "Result @Agent:1:stop", from: { kind: "app", label: "GitHub", appId: "github" }, sentAt: at, metadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "caller" } };
  assert.deepEqual(recT.deliverChannelMessage(receipt), { matched: 2, delivered: 2, interrupted: 0 });
  assert.deepEqual([caller.sent.at(-1).deliveryIntent, other.sent.at(-1).deliveryIntent], [undefined, "context"]);

  const busyAtt = deliveryAttachment("busy", "running", { channelInstanceId: "2" });
  const addrBusy = deliverToOne(busyAtt, { messageId: "mi", sequence: 10, body: "@Agent:2 switch", from: HUMAN_SENDER });
  assert.deepEqual(addrBusy.delivery.interruptedInstances, [{ instanceId: "instance-1", agentName: "Agent", channelInstanceId: "2" }]);
  assert.equal(deliverToOne(busyAtt, { messageId: "ms", sequence: 11, body: "also check", from: HUMAN_SENDER }).delivery.interruptedInstances, undefined);
  assert.equal(deliverToOne(deliveryAttachment("idle", "idle", { channelInstanceId: "3" }), { messageId: "mid", sequence: 12, body: "@Agent:3 hi", from: HUMAN_SENDER }).delivery.interruptedInstances, undefined);

  // Live edit document windows follow document order and skip window reads for editing instance.
  const winCalls = [];
  const src = { channelId: "channel-1", messageId: "source", sequence: 400, position: "B", from: HUMAN_SENDER, body: "changed", sentAt: "2026-01-01T00:00:00Z", entityVersion: 2, editedAt: "2026-01-02T00:00:00Z", editedBy: HUMAN_SENDER };
  const winT = new AgentInstanceRuntimeTransport({
    readDocumentWindows: async (q) => {
      winCalls.push(q);
      const blk = (messageId, sequence, position, extra) => ({ ...src, messageId, sequence, position, body: messageId, ...extra });
      return new Map([["source", [
        blk("earlier", 412, "A"), src,
        blk("child", 3, "C", { parentMessageId: "source", from: { kind: "agent", identityId: "agent:agent-1", label: "Old", instanceId: "old" } }),
        blk("tail", 2, "D", { from: { kind: "agent", identityId: "agent:peer", label: "Peer" } }),
        blk("foreign", 7, "E", { channelId: "another" }),
        blk("gone", 5, "F", { recalledAt: src.sentAt }),
      ]]]);
    },
  });
  const winS = connectSocket(winT, deliveryAttachment("online", "running"));
  await winT.deliverChannelMessage({ ...src, deliveryKind: "update", wakeAllLiveAgents: true });
  assert.deepEqual(winCalls, [{ channelId: "channel-1", agentId: "agent-1", messageIds: ["source"] }]);
  assert.match(winS.sent.at(-1).prompt, /#412 .*earlier.*\n.*source.*\n.*#3 .*child.*same Agent.*\n.*#2 .*tail.*Peer/u);
  assert.doesNotMatch(winS.sent.at(-1).prompt, /foreign|gone|patch:source|patch:child/);

  winCalls.length = 0;
  await winT.deliverChannelMessage({ ...src, messageId: "self-ed", entityVersion: 3, deliveryKind: "update", wakeAllLiveAgents: true, editedBy: { kind: "agent", identityId: "agent:agent-1", instanceId: "instance-1", label: "Agent:1" } });
  assert.deepEqual(winCalls, []);
});

test("channel activity, evaluation traces, anchor fallback, legacy trace discard, and host trace request budget", async () => {
  for (const cap of ["channel_activity", "channel_activity_work", "channel_activity_work_progress", "block_evaluation_trace_v1"]) {
    assert.ok(AGENT_INSTANCE_HUB_CAPABILITIES.includes(cap));
  }

  const makeAct = (opts = {}) => {
    const { port, commands } = recordingAgentInstancePort({ respond: () => ({ sequence: 7 }), ...opts });
    const session = {
      principal: { ownerUserId: "owner", spaceId: "space", channelId: "channel", agentId: "agent-1", runId: "run-1", executionKey: "exec-1" },
      run: { instanceId: "instance-1", channelId: "channel" },
      presentation: { model: "claude-opus-5-5" },
    };
    return { port, commands, session };
  };

  // PR activity subscribes owner, logs sanitized warning on subscribe error; retired plan refused; malformed logs static reason.
  const opened = [];
  const pr = makeAct({ pullRequestOpened: async (i) => opened.push(i) });
  const prReply = await pr.port.execute(pr.session, { type: "channel_activity", requestId: "r-1", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/189" } });
  assert.deepEqual([prReply.messageId, pr.commands[0].input.messageKind, opened[0].number], ["activity:r-1", "xmatrix.activity", 189]);

  const failSub = makeAct({ pullRequestOpened: async () => { throw Object.assign(new Error("owner private"), { name: "AppControlError", code: "channel_not_found", status: 404 }); } });
  const subLog = await capturingConsole(() => failSub.port.execute(failSub.session, { type: "channel_activity", requestId: "r-5", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/a/b/pull/1" } }));
  assert.equal(subLog.error.length, 0);
  assert.equal(subLog.warn[0][0], "Pull request subscription failed event=subscribe errorClass=AppControlError code=channel_not_found status=404");

  await assert.rejects(pr.port.execute(pr.session, { type: "channel_activity", requestId: "r-2", channelId: "channel", activity: { kind: "plan", completed: ["x"], steps: [] } }), (e) => e.failure?.code === "channel_activity_retired" && e.ordinary === true);
  pr.session.clientVersion = "4.16.1-beta.60";
  const badLog = await capturingConsole(async () => {
    await assert.rejects(pr.port.execute(pr.session, { type: "channel_activity", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/a/b/pull/0" } }), (e) => e.failure?.code === "invalid_channel_activity");
    await assert.rejects(pr.port.execute(pr.session, { type: "channel_activity", channelId: "channel", messageId: "system:forged", activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] } }), (e) => e.failure?.code === "invalid_channel_activity");
    await assert.rejects(pr.port.execute(pr.session, { type: "channel_activity", channelId: "channel", body: "extra", activity: { kind: "pull_request", url: "https://github.com/a/b/pull/1" } }), (e) => e.failure?.code === "invalid_agent_message_fields");
  });
  assert.deepEqual(badLog.error.slice(0, 2).map(([, d]) => [d.reason, d.clientVersion]), [["pull_request_url", "4.16.1-beta.60"], ["activity_message_id", "4.16.1-beta.60"]]);

  // Ordinary channel_message strips Hub-only metadata keys.
  const msg = makeAct();
  await msg.port.execute(msg.session, { type: "channel_message", requestId: "rm", channelId: "channel", body: "hi", metadata: { kind: "xmatrix.questionnaire.v1", xmatrixProvenance: "system_fact", xmatrixActivity: { kind: "plan" }, crossChannelReply: {} } });
  assert.deepEqual(msg.commands[0].input.residual.appMetadata, { kind: "xmatrix.questionnaire.v1", xmatrixQuestionnaireInstanceId: "instance-1" });

  // Work activity: in-progress update-or-append, evaluation trace ledger routing, explicit/inferred anchor & HUB-FF fallback.
  const stored = new Map();
  const work = makeAct({
    updateWorkActivity: async (i) => (stored.has(i.messageId) ? (stored.set(i.messageId, i.activity), { sequence: 7, entityVersion: 2 }) : null),
    respond: (fam, i) => { if (fam === "append-message") stored.set(i.messageId, i.residual.appMetadata.xmatrixActivity); return { sequence: 7 }; },
  });
  const wid = "660e8400-e29b-41d4-a716-446655440000";
  await work.port.execute(work.session, { type: "channel_activity", requestId: "w1", channelId: "channel", messageId: wid, activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:02Z", inProgress: true, steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" }] } });
  await work.port.execute(work.session, { type: "channel_activity", requestId: "w2", channelId: "channel", messageId: wid, activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:09Z", steps: [{ tool: "Edit", detail: "a.ts", diff: "-a\n+b", at: "2026-12-01T18:00:06Z" }] } });
  assert.deepEqual(work.commands.map((c) => c.family), ["update-work-activity", "append-message", "update-work-activity"]);
  assert.equal(stored.get(wid).inProgress, undefined);

  const upserts = [];
  const ledger = makeAct({ upsertEvaluationTrace: async (i) => { upserts.push(i); return { spaceId: "space", channelId: i.channelId, evaluationId: i.evaluationId, subjectBlockId: i.subjectBlockId, actorInstanceId: i.actorInstanceId, actorName: i.actorName, status: "settled", turns: [{ ...i.turn, durationMs: 5000 }], totalDurationMs: 5000, actionCount: 1, addedLines: 0, removedLines: 0, createdAt: "2026-12-06T10:00:00Z", updatedAt: "2026-12-06T10:00:05Z" }; } });
  await ledger.port.execute(ledger.session, { type: "channel_activity", requestId: "l1", channelId: "channel", messageId: "770e8400-e29b-41d4-a716-446655440000", activity: { kind: "work", startedAt: "2026-12-06T10:00:00Z", endedAt: "2026-12-06T10:00:05Z", evaluationId: "eval-13", turnId: "t-1", subjectBlockId: "block-13", steps: [{ tool: "Read", detail: "f.ts", at: "2026-12-06T10:00:02Z" }] } });
  assert.deepEqual([ledger.commands.map((c) => c.family), upserts[0].evaluationId], [["upsert-evaluation-trace"], "eval-13"]);

  let attempts = 0;
  const fb = makeAct({
    respond: (_f, i) => messageCall("append-message", async () => {
      attempts += 1;
      if (i.afterMessageId === "deleted-anchor") throw new MessageAuthorityError("invalid_position_target", 400, "gone");
      return { sequence: 8 };
    }),
  });
  fb.session.presentation = { runtimeState: { activeChannelId: "channel", activeMessageId: "deleted-anchor" } };
  const fbLog = await capturingConsole(() => fb.port.execute(fb.session, { type: "channel_activity", requestId: "rf", channelId: "channel", activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] } }));
  assert.deepEqual([attempts, fb.commands.at(-1).input.afterMessageId, fbLog.error.length], [2, undefined, 0]);

  // PR activity whose inferred activeMessageId anchor is rejected must also drop that stale underMessageId before subscribing/creating the PR fact block.
  let prFallbackAttempts = 0;
  const prFallbackOpened = [];
  const prFb = makeAct({
    pullRequestOpened: async (i) => prFallbackOpened.push(i),
    respond: (_f, i) => messageCall("append-message", async () => {
      prFallbackAttempts += 1;
      if (i.afterMessageId === "deleted-anchor") throw new MessageAuthorityError("invalid_position_target", 400, "gone");
      return { sequence: 9 };
    }),
  });
  prFb.session.presentation = { runtimeState: { activeChannelId: "channel", activeMessageId: "deleted-anchor" } };
  await prFb.port.execute(prFb.session, { type: "channel_activity", requestId: "rf-pr", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/4220" } });
  assert.deepEqual([prFallbackAttempts, prFb.commands.at(-1).input.afterMessageId, prFallbackOpened[0].underMessageId], [2, undefined, undefined]);
  prFb.session.presentation = { runtimeState: { activeChannelId: "channel", activeMessageId: "live-anchor" } };
  await prFb.port.execute(prFb.session, { type: "channel_activity", requestId: "rf-pr-live", channelId: "channel", activity: { kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/4221" } });
  assert.equal(prFallbackOpened[1].underMessageId, "live-anchor");

  await assert.rejects(fb.port.execute(fb.session, { type: "channel_activity", requestId: "rc", channelId: "channel", afterMessageId: "a", underMessageId: "b", activity: { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", steps: [] } }), (e) => e.failure?.code === "invalid_channel_activity");

  // Legacy llm_trace discarded before authority queue; trace request budget evicts held live reads, rejects immediate overload, and separates receivedOrder.
  const qCalls = [];
  const qT = new AgentInstanceRuntimeTransport({
    async execute(_s, m) { qCalls.push(m.type); return m.type === "channel_message" ? { type: "channel_message_dispatched", requestId: m.requestId, messageId: "m1", channelId: m.channelId, recipients: [] } : undefined; },
  });
  const qS = connectSocket(qT, agentInstanceAttachment());
  await qT.handleFrame(qS, JSON.stringify({ type: "event_publish", channelId: "channel-1", eventType: "llm_trace", payload: {} }));
  assert.deepEqual(qCalls, []);
  await qT.handleFrame(qS, JSON.stringify({ type: "channel_message", requestId: "r1", channelId: "channel-1", body: "go" }));
  assert.deepEqual(qCalls, ["channel_message"]);

  const bT = new AgentInstanceRuntimeTransport({});
  const bS = connectSocket(bT, agentInstanceAttachment());
  try {
    const held = Array.from({ length: AGENT_HOST_TRACE_MAX_PENDING_REQUESTS_PER_INSTANCE }, (_, i) =>
      bT.requestTraceHistory("instance-1", { maxEvents: 100, since: new Date(Date.UTC(2026, 9, 7, 9, 0, i)).toISOString(), waitMs: 25_000 }),
    );
    void bT.requestTraceHistory("instance-1", { maxEvents: 100, since: new Date(Date.UTC(2026, 9, 7, 9, 0, 99)).toISOString(), waitMs: 25_000 });
    assert.equal((await held[0]).reason, "host_timeout");
  } finally {
    await bT.handleClose(bS, 1000, "done", true);
  }

  const b2T = new AgentInstanceRuntimeTransport({});
  const b2S = connectSocket(b2T, agentInstanceAttachment());
  try {
    for (let i = 0; i < AGENT_HOST_TRACE_MAX_PENDING_REQUESTS_PER_INSTANCE; i += 1) void b2T.requestTraceHistory("instance-1", { maxEvents: i + 1 });
    assert.equal((await b2T.requestTraceHistory("instance-1", { maxEvents: 100 })).reason, "host_overloaded");
  } finally {
    await b2T.handleClose(b2S, 1000, "done", true);
  }

  const b3T = new AgentInstanceRuntimeTransport({});
  const b3S = connectSocket(b3T, agentInstanceAttachment());
  const leg = b3T.requestTraceHistory("instance-1", { maxEvents: 100 });
  const rec = b3T.requestTraceHistory("instance-1", { maxEvents: 100, receivedOrder: true });
  const reqs = b3S.sent.filter((m) => m.type === "trace_history_requested");
  assert.deepEqual(reqs.map((r) => r.receivedOrder), [undefined, true]);
  for (const r of reqs) {
    await b3T.handleFrame(b3S, JSON.stringify({ type: "trace_history_result", requestId: r.requestId, instanceId: "instance-1", availability: "available", complete: true, events: [], nextCursor: null }));
  }
  assert.deepEqual([(await leg).complete, (await rec).complete], [true, true]);
});

test("signed-out live instance stops waking on unaddressed human/peer traffic until explicitly addressed and replying", async () => {
  const transport = new AgentInstanceRuntimeTransport({
    async execute(_session, msg) {
      if (msg.type === "channel_message") {
        return { type: "channel_message_dispatched", requestId: msg.requestId, messageId: "m-reply", channelId: msg.channelId, recipients: [] };
      }
      return undefined;
    },
  });
  const signedOutSocket = connectSocket(transport, agentInstanceAttachment({
    principal: { agentName: "codebuddy", runId: "run-cb", executionKey: "exec-cb" },
    run: { instanceId: "inst-cb", runId: "run-cb", channelInstanceId: "1", instanceStatus: "online" },
    session: { presentation: { runtimeState: { status: "idle" } } },
  }));
  const peerSocket = connectSocket(transport, agentInstanceAttachment({
    principal: { agentName: "codex", runId: "run-cx", executionKey: "exec-cx", agentId: "agent-cx" },
    run: { instanceId: "inst-cx", runId: "run-cx", channelInstanceId: "1", instanceStatus: "online" },
    session: { presentation: { runtimeState: { status: "idle" } } },
  }));
  const credRefusedSocket = connectSocket(transport, agentInstanceAttachment({
    principal: { agentName: "deepseek", runId: "run-ds", executionKey: "exec-ds", agentId: "agent-ds" },
    run: { instanceId: "inst-ds", runId: "run-ds", channelInstanceId: "1", instanceStatus: "online" },
    session: { presentation: { runtimeState: { status: "idle" } } },
  }));

  // Report signed-out lifecycle on codebuddy and credential-refusal turn_failed on deepseek.
  await transport.handleFrame(signedOutSocket, JSON.stringify({
    type: "agent_lifecycle", channelId: "channel-1", layer: "application", status: "failed",
    reason: "harness_signed_out", detail: "Not logged in",
  }));
  await transport.handleFrame(credRefusedSocket, JSON.stringify({
    type: "agent_lifecycle", channelId: "channel-1", layer: "application", status: "failed",
    reason: "turn_failed", detail: "Authentication Fails, Your api key: ****U6ZA is invalid",
  }));

  // Unaddressed human message downgrades both signed-out instances to context while codex still gets work.
  const humanResult = transport.deliverChannelMessage({
    channelId: "channel-1", messageId: "m-human", sequence: 10, body: "please continue",
    from: HUMAN_SENDER, sentAt: new Date().toISOString(), reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(humanResult.workDeliveredInstanceIds, ["inst-cx"]);
  assert.equal(humanResult.interrupted, 1);
  assert.deepEqual([signedOutSocket.sent.at(-1).deliveryIntent, signedOutSocket.sent.at(-1).interruptRequested], ["context", undefined]);
  assert.deepEqual([credRefusedSocket.sent.at(-1).deliveryIntent, credRefusedSocket.sent.at(-1).interruptRequested], ["context", undefined]);
  assert.deepEqual([peerSocket.sent.at(-1).deliveryIntent, peerSocket.sent.at(-1).interruptRequested], [undefined, true]);

  // Peer agent reply must not wake signed-out instances either.
  signedOutSocket.sent.length = 0;
  const peerResult = transport.deliverChannelMessage({
    channelId: "channel-1", messageId: "m-peer", sequence: 11, body: "I finished step 1",
    from: { kind: "agent", identityId: "agent:agent-cx", agentId: "agent-cx", instanceId: "inst-cx", userId: "user-1", label: "codex:1" },
    sentAt: new Date().toISOString(), reportLiveDeliveryInventory: true,
  });
  assert.equal(peerResult.workDeliveredInstanceIds, undefined);
  assert.equal(peerResult.interrupted, 0);
  assert.deepEqual([signedOutSocket.sent.at(-1).deliveryIntent, signedOutSocket.sent.at(-1).interruptRequested], ["context", undefined]);

  // Live edit wake sends channel_message_updated without waking signed-out codebuddy.
  signedOutSocket.sent.length = 0;
  const at = new Date().toISOString();
  const editResult = transport.deliverChannelMessage({
    deliveryKind: "update", channelId: "channel-1", messageId: "m-human", sequence: 10, entityVersion: 2,
    body: "please continue v2", editedAt: at, editedBy: HUMAN_SENDER, from: HUMAN_SENDER, sentAt: at,
    wakeAllLiveAgents: true, reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(editResult.workDeliveredInstanceIds, ["inst-cx"]);
  assert.deepEqual(signedOutSocket.sent.map((frame) => frame.type), ["channel_message_updated"]);

  // Explicit @codebuddy:1 still delivers work so the user can retry after signing in.
  signedOutSocket.sent.length = 0;
  const explicitResult = transport.deliverChannelMessage({
    channelId: "channel-1", messageId: "m-explicit", sequence: 12, body: "@codebuddy:1 retry now",
    from: HUMAN_SENDER, sentAt: new Date().toISOString(), reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(explicitResult.workDeliveredInstanceIds, ["inst-cb"]);
  assert.deepEqual([signedOutSocket.sent.at(-1).deliveryIntent, signedOutSocket.sent.at(-1).interruptRequested], [undefined, true]);

  // Once codebuddy posts a real reply, unaddressed messages resume normal work delivery.
  await transport.handleFrame(signedOutSocket, JSON.stringify({
    type: "channel_message", requestId: "r-ok", channelId: "channel-1", body: "signed back in!",
  }));
  const recoveredResult = transport.deliverChannelMessage({
    channelId: "channel-1", messageId: "m-after", sequence: 13, body: "next task",
    from: HUMAN_SENDER, sentAt: new Date().toISOString(), reportLiveDeliveryInventory: true,
  });
  assert.deepEqual(recoveredResult.workDeliveredInstanceIds, ["inst-cb", "inst-cx"]);
});
