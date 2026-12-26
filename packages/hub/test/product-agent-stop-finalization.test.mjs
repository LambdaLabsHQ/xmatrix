import assert from "node:assert/strict";
import test from "node:test";

import { MessageAuthorityError } from "@xmatrix/db";
import { isAbsoluteLocalPath, repoSummonReference } from "@xmatrix/protocol";
import { dispatchPreparedAgentLaunches } from "../src/postgres-agent-launch-publish.ts";
import { parseProductAgentStopCommand } from "../src/product-agent-intervention.ts";
import {
  dispatchProductAgentSystemNotice,
  productAgentSystemNoticeId,
  productAgentSystemNoticeSenderSnapshot,
} from "../src/product-agent-mention-authority-adapter.ts";
import {
  orchestrateProductNewConversationStart,
  parseProductHandoffInstanceMentions,
} from "../src/product-agent-mention.ts";
import {
  decideProductAgentSwitch,
  parseProductAgentControlCommands,
} from "../src/product-agent-model-effort.ts";
import {
  parseAgentRebornControlBody,
  requestOwnedInstanceReborn,
} from "../src/product-agent-reborn-control.ts";
import { finalizeConfirmedAgentStop } from "../src/product-agent-stop-finalization.ts";
import {
  agentChannelMessageDeliveryIntent,
  channelMessageDeliveryIntent,
} from "../src/runtime-transport/channel-message-frame.ts";

function stopFixture() {
  const calls = [];
  const run = { id: "old-run", status: "running", version: 7 };
  const instance = { id: "stable-instance", runId: "old-run", status: "online", version: 12 };
  const port = {
    readRun: async () => ({ ...run }),
    readInstance: async () => ({ ...instance }),
    transitionRun: async (version) => {
      calls.push({ kind: "run", version });
      if (version !== run.version) return "conflict";
      run.status = "stopped";
      run.version++;
      return "applied";
    },
    transitionInstance: async (version, expectedRunId) => {
      calls.push({ kind: "instance", version, expectedRunId });
      if (version !== instance.version || expectedRunId !== instance.runId) return "conflict";
      instance.status = "offline";
      instance.version++;
      return "applied";
    },
  };
  return {
    calls, run, instance, port,
    finish: () => finalizeConfirmedAgentStop({ runId: "old-run", instanceId: "stable-instance", versionedAuthority: true, port }),
  };
}

test("confirmed stop finalization: versioned writes, reborn fencing, retries, fail-closed conflicts, and missing instances", async () => {
  const normal = stopFixture();
  await normal.finish();
  assert.deepEqual(normal.calls, [{ kind: "run", version: 7 }, { kind: "instance", version: 12, expectedRunId: "old-run" }]);
  assert.deepEqual([normal.run.status, normal.instance.status], ["stopped", "offline"]);
  await normal.finish();
  assert.equal(normal.calls.length, 2);

  const rebornBefore = stopFixture();
  rebornBefore.instance.runId = "successor";
  rebornBefore.instance.version++;
  await rebornBefore.finish();
  assert.deepEqual(rebornBefore.calls, [{ kind: "run", version: 7 }]);
  assert.equal(rebornBefore.instance.status, "online");

  const rebornDuring = stopFixture();
  rebornDuring.port.transitionInstance = async (version, expectedRunId) => {
    rebornDuring.calls.push({ kind: "instance", version, expectedRunId });
    rebornDuring.instance.runId = "successor";
    rebornDuring.instance.version++;
    return "conflict";
  };
  await rebornDuring.finish();
  assert.equal(rebornDuring.calls.filter((c) => c.kind === "instance").length, 1);
  assert.equal(rebornDuring.instance.status, "online");

  const retried = stopFixture();
  const baseRunTransition = retried.port.transitionRun;
  let raced = false;
  retried.port.transitionRun = async (version) => {
    if (!raced) { raced = true; retried.run.version++; return "conflict"; }
    return baseRunTransition(version);
  };
  await retried.finish();
  assert.equal(retried.calls[0].version, 8);

  const invalid = stopFixture();
  invalid.run.version = undefined;
  await assert.rejects(invalid.finish, /current lifecycle version/);
  assert.equal(invalid.calls.length, 0);

  const conflict = stopFixture();
  let writes = 0;
  conflict.port.transitionRun = async () => { writes++; return "conflict"; };
  await assert.rejects(conflict.finish, /retry finalization/);
  assert.equal(writes, 3);

  const terminalNoInst = stopFixture();
  terminalNoInst.run.status = "failed";
  terminalNoInst.port.readInstance = async () => null;
  await terminalNoInst.finish();
  assert.deepEqual(terminalNoInst.calls, []);

  const activeNoInst = stopFixture();
  activeNoInst.port.readInstance = async () => null;
  await activeNoInst.finish();
  assert.deepEqual(activeNoInst.calls, [{ kind: "run", version: 7 }]);
  assert.equal(activeNoInst.run.status, "stopped");
});

test("stop syntax, repo/path guards, handoff mentions, system notices, and prepared launch wakes", async () => {
  assert.deepEqual(parseProductAgentStopCommand("@codex:12:stop"), { target: "codex:12", all: false });
  assert.deepEqual(parseProductAgentStopCommand("@xMatrix:stop"), { target: "xMatrix", all: false });
  assert.deepEqual(parseProductAgentStopCommand("/kill @codex:2 investigate"), { target: "codex:2", all: false, reason: "investigate" });
  assert.deepEqual(parseProductAgentStopCommand("/kill all"), { target: "all", all: true });
  assert.equal(parseProductAgentStopCommand("please stop codex"), undefined);
  for (const cmd of ["@codex:stop", "/stop all", "xmatrix stop all"]) {
    assert.equal(parseProductAgentStopCommand(`    ${cmd}`), undefined);
    assert.ok(parseProductAgentStopCommand(`  ${cmd}`));
  }

  assert.equal(repoSummonReference("/tmp/project"), undefined);
  assert.equal(repoSummonReference("C:\\Users\\dev\\project"), undefined);
  assert.equal(repoSummonReference("./local"), undefined);
  assert.equal(repoSummonReference("LambdaLabsHQ/xmatrix"), "LambdaLabsHQ/xmatrix");

  for (const [p, expected] of [
    ["/Users/dev/xmatrix", true], ["C:\\Users\\dev\\xmatrix", true], ["\\\\server\\share\\xmatrix", true],
    ["./xmatrix", false], ["../xmatrix", false], ["~/xmatrix", false], ["workspace:8ee40ca9", false],
  ]) {
    assert.equal(isAbsoluteLocalPath(p), expected, p);
  }

  const handoff = parseProductHandoffInstanceMentions("@claude-mba:1:handoff:@grok-daniel-windows continue the lease fix");
  assert.equal(handoff.length, 1);
  assert.deepEqual([handoff[0].sourceAgentName, handoff[0].channelInstanceId, handoff[0].successorName],
    ["claude-mba", 1, "grok-daniel-windows"]);
  assert.equal(parseProductHandoffInstanceMentions("@claude-mba:1:handoff:@grok-daniel-windows:2").length, 0);
  assert.equal(parseProductHandoffInstanceMentions("@grok-daniel-windows:handoff:@claude-mba:1").length, 0);

  const id1 = await productAgentSystemNoticeId("msg-1", "ch-1", "could not start");
  assert.equal(id1, await productAgentSystemNoticeId("msg-1", "ch-1", "could not start"));
  assert.notEqual(id1, await productAgentSystemNoticeId("msg-1", "ch-1", "different notice"));
  assert.match(id1, /^system:msg-1:[a-f0-9]{64}$/u);
  assert.deepEqual(productAgentSystemNoticeSenderSnapshot("user:one@example.com"), {
    identityId: "user:user:one@example.com", kind: "user", userId: "user:one@example.com",
    email: "user_one_example.com@unknown.invalid", label: "xMatrix", name: "xMatrix", avatarUrl: "/brand/xmatrix-management-icon.png",
  });

  // Prepared launch coordinator wake: empty skips without touching namespace; non-empty wakes channel coordinator.
  let touched = false;
  const untouchable = new Proxy({}, { get() { touched = true; throw new Error("must not touch"); } });
  assert.equal(await dispatchPreparedAgentLaunches({ env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: untouchable }, channelId: "ch-rejected", launchIds: [] }), "skipped");
  assert.equal(touched, false);

  const requests = [];
  const coordinator = {
    idFromName(name) { assert.equal(name, "ch-1"); return "coordinator-id"; },
    get(id) {
      assert.equal(id, "coordinator-id");
      return { async fetch(url, init) { requests.push({ url, init }); return new Response(null, { status: 204 }); } };
    },
  };
  assert.equal(await dispatchPreparedAgentLaunches({
    env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: coordinator }, channelId: "ch-1", launchIds: ["launch-1", "launch-2"], shardId: "shard-1",
  }), "woken");
  assert.deepEqual(JSON.parse(requests[0].init.body), { channelId: "ch-1", launchIds: ["launch-1", "launch-2"], shardId: "shard-1", work: ["launch"] });

  const appends = [];
  await dispatchProductAgentSystemNotice({
    env: {}, actorUserId: "user-1", sourceMessageId: "msg-rejected", channelId: "ch-rejected", body: "xMatrix could not start @agent.",
    async append(env, channelId, command) { appends.push({ env, channelId, command }); return { sequence: 1, committedAt: "2026-09-05T00:00:00.000Z" }; },
  });
  assert.deepEqual([appends[0].channelId, appends[0].command.body, appends[0].command.messageKind, appends[0].command.residual.appMetadata.xmatrixSystemNotice],
    ["ch-rejected", "xMatrix could not start @agent.", "xmatrix.system.runtime-failure", true]);
  await assert.rejects(dispatchProductAgentSystemNotice({
    env: {}, actorUserId: "user-1", sourceMessageId: "msg-archived", channelId: "ch-archived", body: "Reborn failed.",
    async append() { throw new MessageAuthorityError("channel_archived", 409, "Channel is archived"); },
  }), (err) => err.code === "channel_archived" && /\(409\): Channel is archived/.test(err.message));
});

test("new conversation first-message orchestration, page/message discussions, and speed-ranked fast-reply gating", async () => {
  const decisions = [];
  const diagnostics = [];
  const makePort = (autoName, outcome) => ({
    async getChannel(id) { return { id, spaceId: "space-1", mode: "open", metadata: autoName ? { autoName: true } : {} }; },
    async decideFirstMessageLaunch(decision) {
      decisions.push(decision);
      if (typeof outcome === "string") throw Object.assign(new Error(outcome), { code: outcome });
      return outcome ?? { claimed: true, harness: "codex" };
    },
    reportDiagnostic(value) { diagnostics.push(value); },
  });
  const base = { channelId: "ch-1", messageId: "m-1", body: "fix the flaky login test" };
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...base, port: makePort(false) }), {});
  assert.equal(decisions.length, 0);
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...base, port: makePort(true) }), { harness: "codex" });
  assert.deepEqual(decisions[0], { channelId: "ch-1", messageId: "m-1", body: base.body, window: false });
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...base, port: makePort(true, { claimed: true }) }), {});
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...base, authorKind: "user", port: makePort(true, { claimed: false }) }), {});
  assert.equal(decisions.at(-1).window, true);
  assert.equal(diagnostics.length, 0);
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...base, port: makePort(true, "registration_not_found") }),
    { refused: "registration_not_found" });
  assert.deepEqual(diagnostics.map((v) => v.error), ["registration_not_found"]);

  const quotedBody = "> Fill Pantry\n\n— [Fill Pantry › Fill Pantry](https://xmatrix.sh/app/space/pages?page=page-1)\n\n这个项目是怎么决策要做的";
  const discDecisions = [];
  for (const metadata of [{ fromPageId: "page-1" }, { fromChannelId: "source-channel", fromMessageId: "source-message" }]) {
    const res = await orchestrateProductNewConversationStart({
      channelId: "discussion", messageId: "first", body: quotedBody, authorKind: "user",
      port: {
        async getChannel(id) { return { id, name: "“Fill Pantry”", metadata }; },
        async decideFirstMessageLaunch(input) { discDecisions.push(input); return { claimed: true, harness: "codex" }; },
      },
    });
    assert.deepEqual(res, { harness: "codex" });
    assert.deepEqual(discDecisions.at(-1), { channelId: "discussion", messageId: "first", body: quotedBody, window: true, preferFastReply: true });
  }
  const failLaunch = async () => { assert.fail("ineligible Channel must not ask Jev"); };
  for (const channel of [
    null, { metadata: {} }, { metadata: { fromPageId: true } }, { metadata: { fromPageId: " " } },
    { metadata: { fromMessageId: "source-message" } }, { metadata: { fromChannelId: "source-channel" } },
    { archivedAt: "2026-10-19T00:00:00Z", metadata: { fromPageId: "page-1" } },
  ]) {
    assert.deepEqual(await orchestrateProductNewConversationStart({
      channelId: "discussion", messageId: "first", body: quotedBody, authorKind: "user",
      port: { async getChannel() { return channel; }, decideFirstMessageLaunch: failLaunch },
    }), {});
  }
  assert.deepEqual(await orchestrateProductNewConversationStart({
    channelId: "discussion", messageId: "first", body: " \n ", authorKind: "user",
    port: { async getChannel() { return { metadata: { fromPageId: "page-1" } }; }, decideFirstMessageLaunch: failLaunch },
  }), {});

  const head = "> Is this a question?\n\n— [Article](https://example.test/article)\n\n";
  const image = `![shot.png](xmatrix:channel-media/${"b".repeat(64)}.png)`;
  const fastReplyFor = async (body, authorKind = "user", metadata = { autoName: true }) => {
    let decision;
    await orchestrateProductNewConversationStart({
      channelId: "ch", messageId: "msg", body, authorKind,
      port: { async getChannel(id) { return { id, metadata }; }, async decideFirstMessageLaunch(inVal) { decision = inVal; return { claimed: false }; } },
    });
    return decision?.preferFastReply;
  };
  for (const metadata of [{ autoName: true }, { autoName: true, createdBy: "web" }, { autoName: true, createdBy: "chrome-extension" }]) {
    for (const body of ["我们那个秒开 AI 的频道在哪里", "帮我比较一下", "What does this mean?", head + "帮我比较一下", head + "这里指什么？", `${head}为`, "a", image + "\n\n查"]) {
      assert.equal(await fastReplyFor(body, "user", metadata), true);
    }
    for (const draft of [head, "", image]) assert.equal(await fastReplyFor(draft, "user", metadata), undefined);
  }
  assert.equal(await fastReplyFor("这里指什么？", "agent", { autoName: true }), undefined);
  assert.equal(await fastReplyFor(head + "这里指什么？", "agent", { autoName: true, createdBy: "chrome-extension" }), undefined);
});

test("model/effort control command parsing, delivery intent, quota/state switching, and asleep wake recording", async () => {
  const parseOne = (body) => parseProductAgentControlCommands(body)[0];
  assert.deepEqual(parseOne("@claude:1 /model fable"), { kind: "model", target: "claude:1", value: "fable" });
  assert.deepEqual(parseOne("@codex:12 /effort high"), { kind: "effort", target: "codex:12", value: "high" });
  assert.deepEqual(parseOne("@codex:2 /reasoning low"), { kind: "effort", target: "codex:2", value: "low" });
  assert.deepEqual(parseOne("@claude:1 /model"), { kind: "model", target: "claude:1" });
  for (const prose of ["can you switch to fable", "@claude:1 what model are you", "@claude:1 /model fable please", "/model fable"]) {
    assert.equal(parseOne(prose), undefined);
  }
  assert.deepEqual(parseProductAgentControlCommands("@claude:1 /model fable\nand then ship it"), []);
  assert.equal(parseProductAgentControlCommands("@claude:1 /model fable\n@claude:1 /effort high").length, 2);

  const intent = (body) => agentChannelMessageDeliveryIntent({
    channelId: "channel-1", messageId: "control", sequence: 1, body,
    from: { kind: "user", label: "Owner" }, sentAt: "2026-10-18T00:00:00Z",
  }, { agentName: "claude", channelInstanceId: "1" });
  for (const body of ["@claude:1 /model fable", "@claude:1 /effort high", "@claude:1 /model fable\n@claude:1 /effort high"]) {
    assert.equal(intent(body), "context");
  }
  for (const body of ["@claude:1 please switch to fable", "ship it", "@claude:1 /model fable\nand then ship it"]) {
    assert.equal(intent(body), "work");
  }
  for (const body of ["@claude:1 /model fable", "@claude:1 /effort high"]) {
    assert.equal(channelMessageDeliveryIntent({ body }), "work");
  }

  const now = Date.parse("2026-11-16T20:29:30Z");
  const baseCatalog = [
    { model: "claude-opus-5-5", description: "", efforts: [], isDefault: true },
    { model: "claude-fable-5-2", description: "", efforts: [], names: ["fable"], quotaScopes: ["Fable"] },
  ];
  const fableUsedUp = {
    quotaSource: "provider_api", quotaObservedAt: "2026-11-16T20:29:00Z",
    quotaUsages: [{ label: "1w", percent: 63, resetAt: "2026-11-19T18:00:00Z" }],
    scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 100, resetAt: "2026-11-19T18:00:00Z" }],
  };
  const running = (extra = {}) => ({
    state: "running", agentName: "claude", machineName: "build-box", currentModel: "claude-opus-5-5",
    modelCatalog: baseCatalog, reportedModels: [{ model: "claude-opus-5-5" }], ...extra,
  });
  const decide = async (command, target, outcome = { status: "switched", selected: command.value }) => {
    const dispatched = [];
    const result = await decideProductAgentSwitch({
      command: { target: "claude:3", ...command }, target, now,
      dispatch: async (reportedModels) => { dispatched.push(reportedModels); return outcome; },
    });
    return { result, dispatched };
  };

  // Exhausted scoped quota refusal, elsewhere machine suggestion, sub-second minute rounding, available model switch.
  const used = await decide({ kind: "model", value: "fable" }, running({ usage: fableUsedUp }));
  assert.deepEqual(used.result, {
    status: "error",
    message: "the provider quota for claude-fable-5-2 on build-box is used up until 2026-11-19 18:00 UTC. @claude:3 stays on claude-opus-5-5.",
    quotaExhausted: { model: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z", machineName: "build-box" },
  });
  assert.deepEqual(used.dispatched, []);

  const reading = (percent) => ({ ...fableUsedUp, scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent, resetAt: "2026-11-19T18:00:00Z" }] });
  const elsewhere = await decide({ kind: "model", value: "fable" }, running({
    usage: fableUsedUp, harness: "claude", currentModel: "claude-sonnet-5-5",
    elsewhere: [{ machineName: "spent-box", usage: reading(100) }, { machineName: "fresh-box", usage: reading(6) }, { machineName: "unread-box", usage: undefined }],
  }));
  assert.deepEqual(elsewhere.result.quotaExhausted, {
    model: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z", machineName: "build-box",
    available: ["claude-opus-5-5"], elsewhere: [{ machineName: "fresh-box", harness: "claude" }],
  });

  const rounded = await decide({ kind: "model", value: "fable" }, running({
    usage: { ...fableUsedUp, scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 100, resetAt: "2026-11-19T17:59:59.747Z" }] },
  }));
  assert.match(rounded.result.message, /used up until 2026-11-19 18:00 UTC\./u);
  assert.equal(rounded.result.quotaExhausted.resetsAt, "2026-11-19T17:59:59.747Z");

  const switched = await decide({ kind: "model", value: "claude-opus-5-5" }, running({ usage: fableUsedUp }));
  assert.deepEqual(switched, { result: { status: "switched", selected: "claude-opus-5-5" }, dispatched: [[{ model: "claude-opus-5-5" }]] });

  // Provider 429 refusal retains continuation and excludes sibling models sharing the refused scope.
  const continuation = { instanceId: "channel-1:3", requestId: "request-1" };
  const provider429 = await decide({ kind: "model", value: "fable" }, running(), {
    status: "error", continuation,
    message: "API error: 429 This request would exceed your account's rate limit. Please try again later · model not changed",
  });
  assert.deepEqual(provider429.result, {
    status: "error", continuation,
    message: "the provider account on build-box has no quota left for claude-fable-5-2, and gave no reset time. @claude:3 stays on claude-opus-5-5.",
    quotaExhausted: { model: "claude-fable-5-2", machineName: "build-box" },
  });
  const extendedCatalog = [
    ...baseCatalog,
    { model: "claude-fable-5-1", description: "", efforts: [], quotaScopes: ["Fable"] },
    { model: "claude-sonnet-5-5", description: "", efforts: [] },
  ];
  const scoped429 = await decide({ kind: "model", value: "fable" }, running({ modelCatalog: extendedCatalog, usage: { ...fableUsedUp, scopedQuotaUsages: [] } }),
    { status: "error", message: "API error: 429 rate limit" });
  assert.deepEqual(scoped429.result.quotaExhausted.available, ["claude-sonnet-5-5"]);

  // Disconnected state messaging, catalog usedUp annotations, and starting/reconnecting wait-retry.
  const missing = { status: "no_instance" };
  const stateMsg = async (state) => (await decide({ kind: "model", value: "fable" }, running({ state }), missing)).result;
  assert.deepEqual([(await stateMsg("starting")).starting, (await stateMsg("asleep")).starting], [true, undefined]);
  assert.equal((await stateMsg("starting")).message, "@claude:3 is still starting on build-box and did not come up while xMatrix waited. Send this again once it is running.");
  assert.equal((await stateMsg("running")).message, "@claude:3 is not connected to xMatrix right now on build-box and did not come back while xMatrix waited. Send this again once it is back.");
  assert.equal((await stateMsg("asleep")).message, "@claude:3 is asleep, so it has no session to switch. It wakes on its next request. Retry the switch then.");
  assert.equal((await stateMsg("stopped")).message, "@claude:3 has stopped. Restart it from the Collaborators panel (or restore its declaration), then try again.");
  assert.deepEqual((await decide({ kind: "model", value: "fable" }, undefined, missing)).result, missing);
  assert.deepEqual((await decide({ kind: "model", value: "fable" }, running({ agentName: "codex", usage: fableUsedUp }), missing)).result, missing);

  const catalogRes = { status: "catalog", current: "claude-opus-5-5", options: ["claude-opus-5-5", "claude-fable-5-2"] };
  assert.deepEqual((await decide({ kind: "model" }, running({ usage: fableUsedUp }), catalogRes)).result,
    { ...catalogRes, usedUp: [{ option: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z" }] });
  assert.deepEqual((await decide({ kind: "model" }, running(), catalogRes)).result, catalogRes);

  const waitCheck = async (state, recover = false) => {
    const waited = [];
    const res = await decideProductAgentSwitch({
      command: { kind: "model", target: "claude:3", value: "claude-opus-5-5" }, target: running({ state }), now,
      dispatch: async (_m, awaitStarting) => {
        waited.push(awaitStarting === true);
        return recover && awaitStarting ? { status: "switched", selected: "claude-opus-5-5" } : missing;
      },
    });
    return { res, waited };
  };
  assert.deepEqual(await waitCheck("starting", true), { res: { status: "switched", selected: "claude-opus-5-5" }, waited: [false, true] });
  assert.deepEqual([(await waitCheck("running")).waited, (await waitCheck("asleep")).waited], [[false, true], [false]]);

  // Asleep wake model & wake effort recording and catalog listing.
  const asleep = (extra = {}) => running({ state: "asleep", ...extra });
  const decideAsleep = (command, target, chooseOnWake, dispatch = async () => missing) => decideProductAgentSwitch({
    command: { target: "claude:3", ...command }, target, now, dispatch, chooseOnWake,
  });
  const wakeAsked = [];
  assert.deepEqual(await decideAsleep({ kind: "model", value: "opus" }, asleep(), async (k, w) => { wakeAsked.push([k, w]); return { selected: "claude-opus-5-5" }; }),
    { status: "switched", selected: "claude-opus-5-5", onWake: true });
  assert.deepEqual(wakeAsked, [["model", "opus"]]);
  assert.deepEqual(await decideAsleep({ kind: "model", value: "gpt" }, asleep(), async () => ({ offers: ["claude-opus-5-5"] })),
    { status: "error", message: "`gpt` is not one @claude:3 can start on. It can start on `claude-opus-5-5`." });
  assert.match((await decideAsleep({ kind: "model", value: "fable" }, asleep({ usage: fableUsedUp }),
    async () => assert.fail("no record"), async () => assert.fail("no ask"))).message, /^the provider quota for claude-fable-5-2/u);
  const wokeWaited = [];
  assert.deepEqual(await decideAsleep({ kind: "model", value: "opus" }, asleep(), async () => undefined,
    async (_m, awaitStarting) => { wokeWaited.push(awaitStarting === true); return awaitStarting ? { status: "switched", selected: "claude-opus-5-5" } : missing; }),
  { status: "switched", selected: "claude-opus-5-5" });
  assert.deepEqual(wokeWaited, [false, true]);
  assert.deepEqual(await decideAsleep({ kind: "model" }, asleep({ usage: fableUsedUp })), {
    status: "catalog", options: ["claude-opus-5-5", "claude-fable-5-2"], current: "claude-opus-5-5",
    usedUp: [{ option: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z" }],
  });
  assert.deepEqual(await decideAsleep({ kind: "model" }, asleep({ declaredModels: ["claude-opus-5-5"] })),
    { status: "catalog", options: ["claude-opus-5-5"], current: "claude-opus-5-5" });
  assert.match((await decideAsleep({ kind: "effort", value: "high" }, asleep())).message, /is asleep/u);

  const effortCatalog = [
    { model: "claude-opus-5-5", description: "", isDefault: true, efforts: [{ value: "low", description: "" }, { value: "high", description: "" }] },
    { model: "claude-fable-5-2", description: "", efforts: [{ value: "max", description: "" }] },
  ];
  const asleepEffort = (extra = {}) => running({ state: "asleep", modelCatalog: effortCatalog, takesWakeEffort: true, ...extra });
  const recordedEfforts = [];
  const decideEffort = (value, target) => decideAsleep({ kind: "effort", value }, target, async (k, w) => {
    recordedEfforts.push([k, w]); return { selected: w };
  });
  assert.deepEqual(await decideEffort(undefined, asleepEffort({ currentEffort: "low" })), { status: "catalog", options: ["low", "high"], current: "low" });
  assert.deepEqual(await decideEffort(undefined, asleepEffort({ modelCatalog: [] })), { status: "error", message: "@claude:3 has not reported which efforts it offers." });
  assert.deepEqual(await decideEffort("high", asleepEffort({ modelCatalog: [] })), { status: "error", message: "@claude:3 has not reported which efforts it offers." });
  assert.deepEqual(await decideEffort("HIGH", asleepEffort()), { status: "switched", selected: "high", onWake: true });
  assert.deepEqual(await decideEffort("max", asleepEffort({ wakeModel: "claude-fable-5-2" })), { status: "switched", selected: "max", onWake: true });
  assert.deepEqual(await decideEffort("max", asleepEffort()), { status: "error", message: "`max` is not one @claude:3 can start at. It can start at `low`, `high`." });
  assert.match((await decideEffort("high", asleepEffort({ takesWakeEffort: undefined }))).message, /is asleep/u);
  assert.deepEqual(recordedEfforts, [["effort", "high"], ["effort", "max"]]);

  // Unread quota triggers readQuota once only when the model's scope isn't already covered.
  const quotaReads = [];
  const decideRead = (target, value = "fable") => decideProductAgentSwitch({
    command: { kind: "model", target: "claude:3", value }, target, now,
    dispatch: async () => ({ status: "switched", selected: "claude-fable-5-2" }),
    readQuota: async () => { quotaReads.push(value); },
  });
  const { scopedQuotaUsages: _unread, ...accountOnly } = fableUsedUp;
  assert.equal((await decideRead(running({ usage: accountOnly }))).status, "switched");
  await decideRead(running({ usage: accountOnly }), "claude-opus-5-5");
  await decideRead(running(), "claude-opus-5-5");
  await decideRead(running({ usage: { ...fableUsedUp, scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 10, resetAt: "2026-11-19T18:00:00Z" }] } }));
  await decideRead(running({ usage: { ...fableUsedUp, scopedQuotaUsages: [] } }));
  assert.deepEqual(quotaReads, ["fable", "claude-opus-5-5"]);
});

test("owned instance reborn control: idempotency, staleness/cross-channel fencing, error preservation, and body parsing", async () => {
  const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const makeReborn = () => {
    const instance = { channelId: "channel", instanceId: "instance", runId: "run:old", channelInstanceId: 2 };
    const reborns = [];
    const input = {
      actorUserId: "owner", channelId: "channel", instanceId: "instance", expectedRunId: "run:old",
      requestId, sourceMessageId: "instance-reborn:stable", instance,
      port: { prepareRegisteredReborn: async (r) => { reborns.push(r); return { intentId: "intent", state: "waiting" }; } },
    };
    return { input, instance, reborns };
  };
  const ok = makeReborn();
  for (let i = 0; i < 2; i++) assert.deepEqual(await requestOwnedInstanceReborn(ok.input), { requestId, instanceId: "instance", state: "queued" });
  assert.equal(ok.reborns.length, 2);
  assert.equal(ok.reborns[0].sourceMessageId, ok.reborns[1].sourceMessageId);
  assert.equal(ok.reborns[0].sourceInstanceId, "instance");

  for (const [field, value] of [["channelId", "other"], ["instanceId", "other"], ["runId", "run:new"]]) {
    const stale = makeReborn();
    stale.instance[field] = value;
    await assert.rejects(requestOwnedInstanceReborn(stale.input), (err) => err.code === "reborn_source_changed");
    assert.equal(stale.reborns.length, 0);
  }

  const refused = makeReborn();
  refused.input.port.prepareRegisteredReborn = async () => {
    throw Object.assign(new Error("refused"), { code: "registration_reborn_unregistered" });
  };
  await assert.rejects(requestOwnedInstanceReborn(refused.input), (err) => err.code === "registration_reborn_unregistered");

  assert.deepEqual(parseAgentRebornControlBody({ requestId, expectedRunId: "run:old" }), { requestId, expectedRunId: "run:old" });
  assert.deepEqual(parseAgentRebornControlBody({ requestId, expectedRunId: "ch-1:3#2" }), { requestId, expectedRunId: "ch-1:3#2" });
  for (const bad of [
    null, [], {}, { requestId, expectedRunId: "run:old", body: "injected task" },
    { requestId, expectedRunId: "ch-1:3" }, { requestId, expectedRunId: "ch-1:3#0" },
    { requestId: "reuse", expectedRunId: "run:old" }, { requestId, expectedRunId: "run:old\n" },
  ]) {
    assert.throws(() => parseAgentRebornControlBody(bad), (err) => err.status === 400);
  }
});
