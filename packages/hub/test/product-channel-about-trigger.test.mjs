import assert from "node:assert/strict";
import { test } from "node:test";

import {
  channelAboutEventForMessage,
  dispatchProductMessageLaunches,
  productMessageControlFinishesBeforeResponse,
  summonFirstMessageHarness,
  dispatchProductMessagePostCommit,
} from "../src/product-message-post-commit.ts";
import { RegistrationAccessError } from "@xmatrix/db";
import { dispatchRegistrationLaunchesAfterMessage } from "../src/registration-launch-dispatch.ts";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";

test("quota-exhausted dispatch publishes a source-bound failure receipt without a launch or wake", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@auto machine:build01 task" };
  const rejected = [{ code: "registration_quota_exhausted" }];
  const notices = [];
  const dispatch = { registration: value => dispatchRegistrationLaunchesAfterMessage(value, {
    refreshQuota: async () => ({}),
    launch: async () => ({ selectionCount: 1, prepared: [], rejected }),
  }) };
  assert.equal(await dispatchProductMessageLaunches(input, dispatch, async value => notices.push(value)), true);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].channelId, input.channelId);
  assert.equal(notices[0].sourceMessageId, input.messageId);
  assert.equal(notices[0].replyToMessageId, input.messageId);
  assert.match(notices[0].body, /Agent launch failed:.*used up their provider account quota.*Choose another Agent.*send your message again.*No launch was allocated.*registration_quota_exhausted/);
  assert.doesNotMatch(notices[0].body, /may already|started successfully/);
  await assert.rejects(dispatchProductMessageLaunches(input, dispatch, async () => { throw new Error("offline"); }),
    AgentLaunchHandoverUnavailable, "a missing receipt must fail the request so an idempotent retry can publish it");
});

test("mixed summon results report only rejected allocations and bound unknown errors", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@auto task" };
  const notices = [];
  await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 3,
    prepared: [{ launchId: "successful" }], rejected: [{ code: "registration_quota_exhausted" },
      { code: "private host error" }] }) }, async value => notices.push(value));
  assert.equal(notices.length, 2);
  assert.match(notices[1].body, /registration_launch_rejected/);
  assert.doesNotMatch(notices[1].body, /private host error/);
  const success = [];
  await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 1,
    prepared: [{ launchId: "successful" }], rejected: [] }) }, async value => success.push(value));
  assert.equal(success.length, 0);
});

test("a summon only a too-old program could take names it in the Channel", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@cursor fix the build" };
  const tooOld = { program: "Cursor CLI", version: "2025.09.12", minimumVersion: "2026.01.01", machineName: "Laptop" };
  const notices = [];
  await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 1, prepared: [], rejected: [
    { code: "registration_harness_outdated", sourceMention: "@cursor", tooOld }] }) }, async value => notices.push(value));
  // What is too old is named in the Channel too, not only on the mention's card.
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /^Agent launch failed: Cursor CLI on Laptop is 2025\.09\.12, too old/);
  assert.deepEqual(notices[0].metadata, {
    kind: "xmatrix.launch-rejection.v1",
    code: "registration_harness_outdated",
    sourceMention: "@cursor",
  });
});

test("a mention its send did not launch posts no Channel notice; its card says why", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "Correction: @claude was named in a heading" };
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 1,
    prepared: [], rejected: [{ code: "launch_not_requested" }, { code: "registration_quota_exhausted" }] }) },
  async value => notices.push(value)), true);
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /registration_quota_exhausted/);
});

test("a machine hint is posted to the Channel too, so a CLI or Agent sender learns why nothing started", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@auto task" };
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 4,
    prepared: [], rejected: [
      { code: "registration_machine_not_auto_assigned" },
      { code: "registration_machine_ambiguous" },
      { code: "registration_quota_exhausted" },
      { code: "registration_daemon_offline" },
    ] }) }, async value => notices.push(value)), true);
  assert.deepEqual(notices.map(notice => notice.body.match(/\((registration_[a-z_]+)\)/)?.[1]),
    ["registration_machine_not_auto_assigned", "registration_machine_ambiguous",
      "registration_quota_exhausted", "registration_daemon_offline"]);
  assert.match(notices[0].body, /^Agent launch failed: Only machines their owners keep out of automatic assignment can run this; name one with machine:<name>/);
  assert.equal(notices[0].replyToMessageId, "summon");
});

test("an offline refusal posts which machine and the summon, so the Web can show how to bring it back", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@codex fix it" };
  const notices = [];
  const offline = [{ machineId: "machine:laptop", machineName: "Laptop" }];
  await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 1, prepared: [],
    rejected: [{ code: "registration_daemon_offline", sourceMention: "@codex", offline }] }) }, async value => notices.push(value));
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /^Agent launch failed: Laptop is offline/);
  assert.deepEqual(notices[0].metadata, { kind: "xmatrix.machine-offline.v1", offline, sourceMention: "@codex" });
  assert.equal(notices[0].replyToMessageId, "summon");
});

test("direct text never bypasses an explicit registration selection or a failed authority read", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@codex repo:owner/repo task" };
  const dispatch = { registration: async () => ({ selectionCount: 1, prepared: [] }) };
  assert.equal(await dispatchProductMessageLaunches(input, dispatch), true);
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(input, { ...dispatch, registration: async () => {
    throw new Error("registration authority unavailable");
  } }, async value => notices.push(value)), true);
  assert.equal(notices.length, 1);
});

test("an Agent's @auto launches as its owner and a failure never claims nothing started", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", senderRunId: "run", actorUserId: "run-owner", body: "@auto task" };
  const calls = [];
  assert.equal(await dispatchProductMessageLaunches(input, {
    registration: async value => { calls.push(value); return { selectionCount: 1, prepared: [{ launchId: "l" }] }; },
  }), true);
  assert.equal(calls[0], input, "retain the authenticated source identity and owner, not a fabricated Human message");
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(input, { registration: async () => {
    throw new Error("authority unavailable");
  } }, async value => { notices.push(value); }), true);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].sourceMessageId, input.messageId);
  assert.match(notices[0].body, /may already have been allocated/);
  assert.doesNotMatch(notices[0].body, /authority unavailable/);
});

test("a harness launch exception reports uncertainty without retrying", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", actorUserId: "owner", body: "@codex task" };
  let attempts = 0;
  const notices = [];
  const dispatch = { registration: async () => { attempts++; throw new Error("private transport failure"); } };
  assert.equal(await dispatchProductMessageLaunches(input, dispatch, async value => { notices.push(value); }), true);
  assert.equal(attempts, 1);
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /could not be confirmed/);
  assert.doesNotMatch(notices[0].body, /No Agent was started|private transport failure/);
  assert.equal(await dispatchProductMessageLaunches(input, dispatch, async () => {
    throw new Error("notice service unavailable");
  }), true, "notice failure must not replay a potentially committed launch");
});

test("a launch whose database connection drops before commit is retried with the same dispatch", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", actorUserId: "owner", body: "@opencode machine:Laptop do it" };
  const calls = [], waits = [];
  const registration = async value => {
    calls.push(value);
    if (calls.length < 3) throw new Error("Query read timeout");
    return { selectionCount: 1, prepared: [{ launchId: "l" }] };
  };
  const notices = [];
  let launched;
  const logged = await capturingConsole(async () => {
    launched = await dispatchProductMessageLaunches(input, { registration, sleep: async ms => { waits.push(ms); } },
      async value => { notices.push(value); });
  });
  assert.equal(launched, true);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(call => call === input), "every attempt is the same idempotent message dispatch");
  assert.deepEqual(waits, [1_000, 3_000]);
  assert.equal(notices.length, 0);
  // XMATRIX-HUB-ED: intermediate retries before recovery warn instead of reporting an error.
  assert.equal(logged.error.length, 0);
  assert.equal(logged.warn.length, 2);
});

test("a launch the database keeps dropping says so, and that nothing started", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", actorUserId: "owner", body: "@opencode machine:Laptop do it" };
  let attempts = 0;
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(input, {
    registration: async () => { attempts++; throw new Error("Query read timeout"); }, sleep: async () => {},
  }, async value => { notices.push(value); }), true);
  assert.equal(attempts, 3);
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /^Agent launch failed: the xMatrix database did not respond in time \(database_unavailable\); xMatrix tried 3 times\. No Agent was started\./);
  assert.doesNotMatch(notices[0].body, /may already have been allocated|Query read timeout/);
});

test("a database failure with several summons never claims none of them started", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@codex one @claude two" };
  const notices = [];
  await dispatchProductMessageLaunches(input, {
    registration: async () => { throw new Error("Query read timeout"); }, sleep: async () => {},
  }, async value => { notices.push(value); });
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /database did not respond in time/);
  assert.doesNotMatch(notices[0].body, /No Agent was started/);
});

test("an Agent's @auto launches through its derived registration selection", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", senderRunId: "run", actorUserId: "owner", body: "@auto repo:owner/repo fix it" };
  assert.equal(await dispatchProductMessageLaunches(input, {
    registration: async () => ({ mode: "composite", selectionCount: 1, prepared: [{ launchId: "l" }] }),
  }), true);
});

test("an Agent's harness shout launches through its derived registration selection", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "agent", senderId: "instance", senderRunId: "run", actorUserId: "owner", body: "@codex review this" };
  const calls = [];
  assert.equal(await dispatchProductMessageLaunches(input, {
    registration: async value => { calls.push(value.actorUserId); return { mode: "composite", selectionCount: 1, prepared: [{ launchId: "l" }] }; },
  }), true);
  assert.deepEqual(calls, ["owner"], "the Agent's owner is the launch actor");
});

test("Channel About schedules semantic events for message #1, final Agent replies, and subsequent messages", () => {
  assert.deepEqual(channelAboutEventForMessage(1), { kind: "first_message" });
  assert.deepEqual(channelAboutEventForMessage(2, true), { kind: "final_turn" });
  assert.deepEqual(channelAboutEventForMessage(2, false), { kind: "new_message" });
  assert.deepEqual(channelAboutEventForMessage(5), { kind: "new_message" });
  assert.equal(channelAboutEventForMessage(0), undefined);
  assert.equal(channelAboutEventForMessage(undefined), undefined);
});

test("an unconfirmed launch names its diagnostic reference and stable code, never the exception text", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "user", senderId: "user", actorUserId: "owner", body: "@claude repo:owner/repo fix it" };
  const notices = [];
  const failure = Object.assign(new Error("relation data.secret_table is private"), { code: "space_placement_unavailable" });
  const dispatch = { registration: async () => { throw failure; } };
  assert.equal(await dispatchProductMessageLaunches(input, dispatch, async value => { notices.push(value); }), true);
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /could not be confirmed \(space_placement_unavailable\)/);
  assert.match(notices[0].body, /Diagnostic reference: diag_[0-9a-f-]{36}$/);
  assert.doesNotMatch(notices[0].body, /secret_table/);

  const uncoded = [];
  await dispatchProductMessageLaunches(input, { registration: async () => {
    throw Object.assign(new Error("boom"), { code: "Not A Stable Code" });
  } }, async value => { uncoded.push(value); });
  assert.doesNotMatch(uncoded[0].body, /\(Not A Stable Code\)|boom/);
  assert.match(uncoded[0].body, /Diagnostic reference: diag_/);
});

test("a registration refusal names its cause only when the authority's status makes it certain", async () => {
  const input = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "user", senderId: "user", actorUserId: "owner", body: "@claude repo:owner/repo fix it" };
  const noticeFor = async failure => {
    const notices = [];
    const dispatch = { registration: async () => { throw failure; } };
    assert.equal(await dispatchProductMessageLaunches(input, dispatch, async value => { notices.push(value); }), true);
    return notices[0].body;
  };
  const refused = await noticeFor(new RegistrationAccessError("registration_directory_unavailable", 403));
  assert.match(refused, /^The requested directory is not authorized.*No launch was allocated\. \(registration_directory_unavailable\) Diagnostic reference: diag_[0-9a-f-]{36}$/);
  assert.doesNotMatch(refused, /could not be confirmed|diag_authority/);
  // The same code from an unavailable catalog is not a configuration answer.
  const unavailable = await noticeFor(new RegistrationAccessError("registration_directory_unavailable", 503));
  assert.match(unavailable, /could not be confirmed \(registration_directory_unavailable\)/);
  assert.doesNotMatch(unavailable, /The requested directory is not authorized/);
  // A code outside the preparation vocabulary is never given a certain cause.
  assert.match(await noticeFor(new RegistrationAccessError("runtime_conflict", 409)), /could not be confirmed \(runtime_conflict\)/);
});

test("a mention-less settled block in a zero-Agent Channel asks whether to auto-summon, while live-Agent Channels, half-finished drafts, and explicit summons skip", async () => {
  const base = { env: {}, channelId: "channel", messageId: "message",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "fix the flaky login test", sequence: 1 };
  const asked = [];
  const dispatch = { registration: async () => ({ selectionCount: 0, prepared: [] }),
    newConversation: async input => { asked.push(input.messageId); },
    welcome: async () => false };
  assert.equal(await dispatchProductMessageLaunches(base, dispatch), false);
  assert.deepEqual(asked, ["message"]);
  // Follow-up blocks in a zero-Agent Channel re-evaluate auto-summon; active-Agent Channels and deferred/image-only drafts skip.
  await dispatchProductMessageLaunches({ ...base, messageId: "follow-up", sequence: 2 }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "has-agent", sequence: 2, workTarget: { mode: "live", targetInstanceId: "i1" } }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "deferred", skipFirstMessageAutoStart: true }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "image-only", body: "![shot.png](attachment:1)" }, dispatch);
  await dispatchProductMessageLaunches({ ...base, body: "@auto fix the flaky login test" }, dispatch);
  await dispatchProductMessageLaunches(base, { ...dispatch, registration: async () => ({ selectionCount: 1, prepared: [] }) });
  await dispatchProductMessageLaunches({ ...base, messageId: "later-note", sequence: 6 }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "later-quote", sequence: 6, body: "> Why?" }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "later-question", sequence: 6, body: "> 原文\n\n为什么？" }, dispatch);
  assert.deepEqual(asked, ["message", "follow-up"]);
  // People and Agents are read alike on sequence 1; an Agent's later messages stay unread.
  await dispatchProductMessageLaunches({ ...base, messageId: "agent-first", senderKind: "agent" }, dispatch);
  await dispatchProductMessageLaunches({ ...base, messageId: "agent-later", senderKind: "agent", sequence: 2 }, dispatch);
  assert.deepEqual(asked, ["message", "follow-up", "agent-first"]);
  // A failed start is logged, never a Channel notice about a summon nobody wrote.
  const notices = [];
  assert.equal(await dispatchProductMessageLaunches(base, { ...dispatch, newConversation: async () => {
    throw new Error("unavailable");
  } }, async value => notices.push(value)), false);
  assert.equal(notices.length, 0);
  // Nothing was summoned, so the send answers before Jev reads the message.
  assert.equal(productMessageControlFinishesBeforeResponse("fix the flaky login test"), false);
});

// Durable admission must complete before acknowledging a command; the transfer
// is owned by the upload executor rather than the HTTP request.
test("X video admission is acknowledged before response while reads remain asynchronous", () => {
  assert.equal(productMessageControlFinishesBeforeResponse("@x:upload_video:101 message/attachment"), true);
  assert.equal(productMessageControlFinishesBeforeResponse('@x:publish_video:101 {"text":"Hello","video":"message/attachment"}'), true);
  assert.equal(productMessageControlFinishesBeforeResponse("@x:timeline:101"), false);
  assert.equal(productMessageControlFinishesBeforeResponse("`@x:upload_video:101 message/attachment`"), false);
});


test("explicit controls and a nested handoff successor cannot allocate a second first-message Run", async () => {
  for (const body of ["@codex /model test-model", "@helper:1 /effort high", "/stop all", "@codex:3:handoff:@auto", "@codex:3:reborn"]) {
    let launches = 0;
    await dispatchProductMessageLaunches({ env: {}, channelId: "channel", messageId: "first",
      senderKind: "user", senderId: "owner", actorUserId: "owner", sequence: 1, body }, {
      registration: async () => { launches++; return { selectionCount: 0, prepared: [] }; },
      newConversation: async () => { launches++; },
    });
    assert.equal(launches, 0, body);
  }
});

test("a harness decided for a zero-Agent block is summoned directly below it with editable declarative syntax", async () => {
  const appended = [];
  const committed = [];
  const summoned = [];
  const dependencies = {
    append: async (_env, channelId, command) => { appended.push({ channelId, command }); return new Response("{}"); },
    postCommit: async input => { committed.push(input); },
    summoned: async (_env, where) => { summoned.push({ ...where, afterDispatch: committed.length }); },
  };
  const input = {
    env: {},
    channelId: "channel",
    messageId: "first",
    actorUserId: "author",
    harness: "codex",
    declaration: "@codex machine:Workstation model:gpt-5.4 effort:high repo:LambdaLabsHQ/xmatrix",
  };
  await summonFirstMessageHarness(input, dependencies);
  const [{ command }] = appended;
  assert.equal(command.messageId, "xmatrix-summon:first");
  assert.equal(command.body, "@codex machine:Workstation model:gpt-5.4 effort:high repo:LambdaLabsHQ/xmatrix");
  assert.equal(command.launch, true, "the append asks to launch, as a person's send does");
  assert.equal(command.afterMessageId, "first", "lands directly below the user's input block");
  assert.equal(command.xmatrixAuthor, undefined, "authored as the user so any collaborator can edit or delete it in place");
  assert.deepEqual(command.principal, { kind: "user", id: "author" }, "authorized as the first message's author");
  assert.deepEqual(committed.map(value => [value.messageId, value.body, value.senderKind, value.senderId, value.actorUserId]),
    [["xmatrix-summon:first", input.declaration, "user", "author", "author"]]);
  // Marked only once its dispatch returned; until then its coordinator retries it.
  assert.deepEqual(summoned, [{ channelId: "channel", messageId: "first", afterDispatch: 1 }]);
  // A retry without pre-computed declaration falls back to `@<harness>` with the same deterministic id.
  await summonFirstMessageHarness({ env: {}, channelId: "channel", messageId: "first", actorUserId: "author", harness: "codex" }, dependencies);
  assert.equal(appended[1].command.messageId, command.messageId);
  assert.equal(appended[1].command.body, "@codex");
  await assert.rejects(summonFirstMessageHarness(input, { ...dependencies,
    append: async () => new Response("{}", { status: 503 }) }), /append failed \(503\)/u);
  assert.equal(committed.length, 2, "nothing is interpreted when the append failed");
  await assert.rejects(summonFirstMessageHarness(input, { ...dependencies,
    postCommit: async () => { throw new AgentLaunchHandoverUnavailable(503); } }), AgentLaunchHandoverUnavailable);
  assert.equal(summoned.length, 2, "a summon whose dispatch failed is not marked, so it stays due");
});

test("a message's side interpretation runs in the background, never holding its response", async () => {
  const scheduled = [];
  const input = { env: {}, channelId: "channel", messageId: "first", senderKind: "system", senderId: "xmatrix",
    actorUserId: "human", body: "@ok", sequence: 1, scheduleBackground: task => scheduled.push(task) };
  await dispatchProductMessagePostCommit(input);
  assert.equal(scheduled.length, 1, "the About for a first message is handed to the background scheduler");
  await scheduled[0];
});

test("a summon from a person with no agent at all is answered with how to bring one in, not a launch error", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@codex 帮我看看这个项目" };
  const rejected = [{ code: "registration_not_found", sourceMention: "@codex" }];
  const notices = [], guided = [];
  const dispatch = (hasAgents) => ({ registration: async () => ({ selectionCount: 1, prepared: [], rejected }),
    agentless: async (_env, value) => { guided.push(value); return !hasAgents; } });
  assert.equal(await dispatchProductMessageLaunches(input, dispatch(false), async value => notices.push(value)), true);
  assert.deepEqual(guided, [{ channelId: "channel", messageId: "summon", body: input.body, actorUserId: "human", summon: true }]);
  assert.equal(notices.length, 0, "the bring-agents step answers the summon; no registration_not_found notice");
  // Someone who has agents, none of which this summon names, still learns why nothing started.
  assert.equal(await dispatchProductMessageLaunches(input, dispatch(true), async value => notices.push(value)), true);
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /registration_not_found/);
  // An Agent's summon is not a person to guide.
  guided.length = 0; notices.length = 0;
  await dispatchProductMessageLaunches({ ...input, senderKind: "agent" }, dispatch(false), async value => notices.push(value));
  assert.equal(guided.length, 0);
  assert.equal(notices.length, 1);
});

test("a person's message in their welcome conversation, after xMatrix's own step, is answered when they have no agent", async () => {
  const input = { env: {}, channelId: "welcome", messageId: "hello", senderKind: "user", senderId: "human",
    actorUserId: "human", body: "你好，怎么开始", sequence: 2 };
  const guided = [], started = [];
  const dispatch = { registration: async () => ({ selectionCount: 0, prepared: [] }),
    newConversation: async value => { started.push(value.messageId); },
    welcome: async (channelId, userId) => channelId === "welcome" && userId === "human",
    agentless: async (_env, value) => { guided.push(value); return true; } };
  assert.equal(await dispatchProductMessageLaunches(input, dispatch), false);
  assert.deepEqual(guided, [{ channelId: "welcome", messageId: "hello", body: input.body, actorUserId: "human" }],
    "answered once per conversation, not under the message's own id");
  assert.deepEqual(started, [], "it is not the conversation's first message");
  // Any other conversation's later message, an Agent's, or a connector command is not.
  await dispatchProductMessageLaunches({ ...input, channelId: "other" }, dispatch);
  await dispatchProductMessageLaunches({ ...input, senderKind: "agent" }, dispatch);
  await dispatchProductMessageLaunches({ ...input, body: "@gmail:search invoices" }, dispatch);
  assert.equal(guided.length, 1);
});

// XMATRIX-HUB-F6: Hub system notices (stalled-turn, parameter-control,
// questionnaire-withdrawn, etc.) are facts, not speech, and non-direct-mention
// post-commit failures must report the real exception rather than a synthetic
// console.error frame.
test("post-commit skips Hub system-fact message kinds and reports real causes on launch dispatch failure", async (t) => {
  for (const messageKind of [
    "xmatrix.system.runtime-failure",
    "xmatrix.system.parameter-control",
    "xmatrix.questionnaire-withdrawn",
    "xmatrix.activity",
  ]) {
    const scheduled = [];
    const result = await dispatchProductMessagePostCommit({
      env: {}, channelId: "channel", messageId: "turn-stalled:1",
      body: "@codex:65 has shown no progress. Stop it with @codex:65:stop, or ask another Agent.",
      messageKind, actorUserId: "owner", senderKind: "user", senderId: "owner",
      sequence: 1, scheduleBackground: task => scheduled.push(task),
    });
    assert.deepEqual(result, { refusals: [] });
    assert.equal(scheduled.length, 0, `${messageKind} must not schedule About or side work`);
  }

  const root = Object.assign(new Error("requestId is invalid"), { code: "invalid_database_context" });
  const envelopes = captureErrorReports(t);
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args);
  try {
    const ok = await dispatchProductMessageLaunches({
      env: {}, channelId: "channel", messageId: "m1",
      body: "plain message", actorUserId: "owner", senderKind: "user", senderId: "owner",
    }, { registration: async () => { throw root; } });
    assert.equal(ok, false);
    assert.equal(errors.length, 0, "post-commit failures must not emit blind console.error");
    await sendErrorReports();
  } finally {
    console.error = original;
  }
  const reported = exceptionEvents(envelopes);
  assert.equal(reported.length, 1);
  assert.equal(reported[0].exception.values[0].value, "requestId is invalid");
  assert.equal(reported[0].tags.operation, "post_commit.launch_dispatch");
});

test("XMATRIX-HUB-FY / XMATRIX-HUB-J3: stale or recalled invocation source during post-commit warns without Sentry or Channel failure notice", async (t) => {
  const { MessageAuthorityError, RuntimeControlError } = await import("@xmatrix/db");
  const failures = [
    new MessageAuthorityError("invocation_selection_stale", 409, "Invocation source has changed"),
    new MessageAuthorityError("invocation_source_unavailable", 409, "Invocation source is unavailable"),
    new RuntimeControlError("invocation_source_unavailable", 409, "Source message changed or unavailable"),
  ];
  for (const failure of failures) {
    const envelopes = captureErrorReports(t);
    const notices = [];
    const logged = await capturingConsole(async () => {
      const ok = await dispatchProductMessageLaunches({
        env: {}, channelId: "channel", messageId: "m-stale",
        body: "@claude check this", actorUserId: "owner", senderKind: "user", senderId: "owner",
      }, {
        registration: async () => { throw failure; },
      }, async value => { notices.push(value); });
      assert.equal(ok, false);
      await sendErrorReports();
    });
    assert.equal(notices.length, 0, `${failure.code} must not post a false failure notice to the Channel`);
    assert.equal(logged.error.length, 0, `${failure.code} must not log at error`);
    assert.equal(logged.warn.length, 1, `${failure.code} should log a bounded warning`);
    assert.equal(exceptionEvents(envelopes).length, 0, `${failure.code} must not report to Sentry`);
  }
});

test("the same refusal for two Agents keeps two separate resend bindings", async () => {
  const input = { env: {}, channelId: "channel", messageId: "summon",
    senderKind: "user", senderId: "human", actorUserId: "human", body: "@one @two investigate" };
  const notices = [];
  const rejected = ["@one", "@two", "@one"].map(sourceMention => ({ sourceMention, code: "registration_launch_changed" }));
  await dispatchProductMessageLaunches(input, { registration: async () => ({ selectionCount: 3, prepared: [], rejected }) },
    async value => notices.push(value));
  assert.deepEqual(notices.map(n => n.metadata.sourceMention), ["@one", "@two"]);
  assert.equal(notices[0].receiptTarget, undefined);
  assert.equal(notices[1].receiptTarget, "@two");
});

test("dispatchProductMessageLaunches skips empty registration dispatch when !directMention and hasInvocationSelections === false", async () => {
  let regCalls = 0;
  let newConvCalls = 0;
  const skipped = await dispatchProductMessageLaunches({
    env: {}, channelId: "channel", messageId: "m-plain", sequence: 1,
    body: "How fast is this?", actorUserId: "human", senderKind: "user", senderId: "human",
    hasInvocationSelections: false,
  }, {
    registration: async () => { regCalls += 1; return { selectionCount: 0, prepared: [] }; },
    newConversation: async () => { newConvCalls += 1; },
  });
  assert.equal(skipped, false);
  assert.equal(regCalls, 0);
  assert.equal(newConvCalls, 1);

  await dispatchProductMessageLaunches({
    env: {}, channelId: "channel", messageId: "m-mention", sequence: 1,
    body: "@claude check this", actorUserId: "human", senderKind: "user", senderId: "human",
    hasInvocationSelections: false,
  }, {
    registration: async () => { regCalls += 1; return { selectionCount: 1, prepared: [{ launchId: "l-1" }] }; },
  });
  assert.equal(regCalls, 1);

  await dispatchProductMessageLaunches({
    env: {}, channelId: "channel", messageId: "m-picker", sequence: 2,
    body: "Ask selected agent", actorUserId: "human", senderKind: "user", senderId: "human",
    hasInvocationSelections: true,
  }, {
    registration: async () => { regCalls += 1; return { selectionCount: 1, prepared: [{ launchId: "l-2" }] }; },
  });
  assert.equal(regCalls, 2);
});

test("summonFirstMessageHarness forwards scheduleBackground to append and postCommit while keeping summoned after postCommit", async () => {
  const order = [];
  const bg = () => {};
  let appendOpts;
  let postCommitArg;
  await summonFirstMessageHarness({
    env: {}, channelId: "channel", messageId: "first-msg",
    actorUserId: "author", harness: "claude", scheduleBackground: bg,
  }, {
    append: async (_env, _channelId, _cmd, opts) => {
      order.push("append");
      appendOpts = opts;
      return new Response("{}", { status: 200 });
    },
    postCommit: async (value) => {
      order.push("postCommit");
      postCommitArg = value;
      return { refusals: [] };
    },
    summoned: async () => {
      order.push("summoned");
    },
  });
  assert.deepEqual(order, ["append", "postCommit", "summoned"]);
  assert.equal(appendOpts?.scheduleBackground, bg);
  assert.equal(postCommitArg?.scheduleBackground, bg);
});
