import assert from "node:assert/strict";
import { test } from "node:test";
import { ControlError, MessageAuthorityError, PostgresMachineControlRepository, PostgresSpaceControlRepository, RegistrationAccessError, RuntimeControlError } from "@xmatrix/db";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import {
  MACHINE_TEXT_TASK_CAPABILITY, MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY,
  MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY, parseTextTaskRequest, parseTextTaskResult,
  textTaskRequiredCapability, textTaskSupportsPreset,
} from "@xmatrix/protocol";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { channelAboutAnswer, channelAboutBehind, channelAboutInput, channelAboutInstruction, channelAboutRequest, syncAutomaticNameByFirstMessageEdit } from "../src/channel-about.ts";
import { channelAboutTriggerDelayMs, isSubstantiveChannelEdit, selectLightweightTextTaskOptions, shouldGenerateChannelName } from "../src/channel-about-policy.ts";
import { mangledChannelAboutText } from "../src/channel-about-text.ts";
import { publishHumanChannelCatalogChangedToSessions } from "../src/connections/human/registry.ts";
import { executionReportFinishedTurn } from "../src/machine-run-lifecycle-report.ts";
import { productMessageAppendAboutEvent } from "../src/product-message-append.ts";
import {
  channelAboutEventForMessage, dispatchProductMessageLaunches, dispatchProductMessagePostCommit,
  productMessageControlFinishesBeforeResponse, summonFirstMessageHarness,
} from "../src/product-message-post-commit.ts";
import { dispatchRegistrationLaunchesAfterMessage } from "../src/registration-launch-dispatch.ts";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import { spaceLanguage } from "../src/space-language.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { FakeSocket } from "./support/runtime-transport.mjs";

const msg = (sequence, body, extra = {}) => ({
  sequence, body, sentAt: `2026-10-15T10:0${sequence % 10}:00.000Z`,
  from: { label: sequence % 2 ? "Daniel" : "claude", kind: sequence % 2 ? "user" : "agent" }, ...extra,
});

test("channel-about input, budget truncation, surrogate sanitization, request IDs, answer parsing, mangled text, and language", () => {
  const reading = channelAboutInput({ name: "Login", summary: "Fixing login" }, [msg(1, "The login test is flaky"), msg(2, "   "), msg(3, "I will look at it", { threadSummary: { replyCount: 2 } }), msg(4, "Removed draft", { recalledAt: "2026-10-15T10:09:00.000Z" })]);
  assert.equal(reading.throughSequence, 4);
  assert.match(reading.text, /^Name: Login\nSummary: Fixing login\n\n#1 Daniel \(person\)[\s\S]*#3 Daniel .* \(2 replies\)/u);
  assert.equal(reading.text.includes("Removed draft"), false);
  assert.equal(channelAboutInput({ name: "Empty" }, [msg(1, "")]), null);
  assert.equal(channelAboutInput({ name: "Login" }, [msg(1, "x"), msg(2, "   ")]).throughSequence, 2);

  const long = channelAboutInput({ name: "Long" }, Array.from({ length: 100 }, (_, i) => msg(i + 1, "页".repeat(3_000))));
  assert.ok(long.throughSequence === 100 && Buffer.byteLength(long.text) <= 64 * 1024 && /#100 /u.test(long.text) && !/#1 /u.test(long.text) && long.text.includes(`${"页".repeat(2_000)} …`));

  const clean = channelAboutInput({ name: "Log\u0000", summary: "Sum\ud83d" }, [msg(1, "output\u0000with\udc00and 🚀", { from: { label: "Bot\u0000", kind: "agent" } })]);
  assert.doesNotMatch(JSON.stringify(clean.text), /\\u0000|\\u[dD][89a-fA-F][0-9a-fA-F]{2}/u);
  assert.match(clean.text, /outputwith\uFFFDand 🚀/u);

  const delta = channelAboutInput({ name: "Login", summary: "Partial" }, [msg(1, "Edited", { editedAt: "2026-10-15T10:05:00.000Z" }), msg(2, "New")], { throughSequence: 1, generatedAt: "2026-10-15T10:02:00.000Z" });
  assert.ok(delta.hasDelta && /#1.*\[edited\][\s\S]*#2.*\[new\]/u.test(delta.text));

  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:name:123e4567-e89b-12d3-a456-426614174000"), { channelId: "c-1", readRevision: 3, throughSequence: 15, named: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:r4:name-settle:123e4567-e89b-12d3-a456-426614174000"), { channelId: "c-1", readRevision: 3, throughSequence: 15, throughContentRevision: 4, named: true, settleName: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:r0:summary:123e4567-e89b-12d3-a456-426614174000:retry"), { channelId: "c-1", readRevision: 3, throughSequence: 15, throughContentRevision: 0, named: false, retried: true });
  assert.deepEqual(channelAboutRequest("channel-about:c-1:3:15:name:123e4567-e89b-12d3-a456-426614174000:retry"), { channelId: "c-1", readRevision: 3, throughSequence: 15, named: true, retried: true });
  for (const bad of ["page-summary:s:p:1:123e4567-e89b-12d3-a456-426614174000", "channel-about:c-1:3:15:other:123e4567-e89b-12d3-a456-426614174000"]) assert.equal(channelAboutRequest(bad), null);

  assert.deepEqual(channelAboutAnswer('Here:\n```json\n{"summary": "  Fixing\\nlogin ", "name": "Login"}\n```', true), { summary: "Fixing login", name: "Login" });
  assert.deepEqual(channelAboutAnswer('{"summary": "Fixing login", "name": "Login"}', false), { summary: "Fixing login" });
  assert.equal([...channelAboutAnswer(JSON.stringify({ summary: "长".repeat(300) }), false).summary].length, 240);
  assert.equal([...channelAboutAnswer(JSON.stringify({ summary: "S", name: "名".repeat(60) }), true).name].length, 40);
  for (const bad of ["Fixing login", '{"name": "Login"}', '{"summary": ""}', "[1]", '{"summary": "???? ????"}']) assert.equal(channelAboutAnswer(bad, true), null, bad);

  for (const bad of ["????", "??", "?? xmatrix CLI ? Windows ?????", "Release \uFFFD\uFFFD notes", "项目\uFFFD"]) assert.equal(mangledChannelAboutText(bad), true, bad);
  for (const ok of ["", "?", "Why does it fail?", "Open questions: rollout? owner? date???", "讨论发布计划：下一步做什么？", "Is the API stable??"]) assert.equal(mangledChannelAboutText(ok), false, ok);

  assert.deepEqual(
    [{ locale: { defaultLocale: "zh-CN" }, preferredLanguage: "en" }, { preferredLanguage: "zh" }, { locale: { defaultLocale: "fr" } }, { name: "中文" }, undefined].map(spaceLanguage),
    ["zh", "zh", "en", "en", "en"],
  );
});

test("channel-about staleness, policy delays, name settling, instructions, lightweight model selection, and event scheduling", () => {
  const src = (throughSequence, throughContentRevision) => ({ author: { kind: "task", agentName: "codex" }, generatedAt: "2026-10-15T10:00:00.000Z", throughSequence, ...(throughContentRevision !== undefined ? { throughContentRevision } : {}) });
  assert.deepEqual([
    channelAboutBehind({ autoName: true }, 1), channelAboutBehind({}, 0),
    channelAboutBehind({ autoName: true, summary: "Ok", summarySource: src(1, 0) }, 1, 0),
    channelAboutBehind({ autoName: true, summary: "Ok", summarySource: src(1, 0) }, 2, 0),
    channelAboutBehind({ autoName: true, summary: "Ok", summarySource: src(1, 0) }, 1, 1),
    channelAboutBehind({ summary: "Ok", summarySource: src(2, 3) }, 2, 3),
    channelAboutBehind({ summary: "Ok", summarySource: src(2, 3) }, 2, 4),
  ], [true, false, false, true, true, false, true]);

  assert.deepEqual(["first_message", "first_message_edit", "final_turn", "edit", "new_message"].map((kind) => channelAboutTriggerDelayMs({ kind })), [6_000, 8_000, 6_000, 18_000, 25_000]);
  assert.deepEqual([
    isSubstantiveChannelEdit({ previousBody: "当前", nextBody: "当前 标题更新不及时", sequence: 1 }),
    isSubstantiveChannelEdit({ previousBody: "hello world", nextBody: "hello  world", sequence: 2 }),
    isSubstantiveChannelEdit({ previousBody: "hello world", nextBody: "hello world!", sequence: 2 }),
    isSubstantiveChannelEdit({ previousBody: "Working.", nextBody: "Working. Root cause located in packages/hub/src/channel-about.ts.", sequence: 2 }),
  ], [true, false, false, true]);

  for (const [ch, opts, want] of [
    [{}, { throughSequence: 1 }, { generateName: false, preserveExistingName: false, settleAfterWrite: false }],
    [{ autoName: true }, { throughSequence: 1 }, { generateName: true, preserveExistingName: false, settleAfterWrite: false }],
    [{ autoName: true }, { throughSequence: 2 }, { generateName: true, preserveExistingName: false, settleAfterWrite: true }],
    [{ autoName: true, autoNameSettled: true }, { throughSequence: 6 }, { generateName: true, preserveExistingName: true, settleAfterWrite: true }],
    [{ autoName: true, autoNameSettled: true }, { forceName: true, throughSequence: 6 }, { generateName: true, preserveExistingName: false, settleAfterWrite: true }],
    [{}, { forceName: true, throughSequence: 6 }, { generateName: false, preserveExistingName: false, settleAfterWrite: false }],
  ]) assert.deepEqual(shouldGenerateChannelName(ch, opts), want);

  assert.match(channelAboutInstruction("zh", true, false, false), /Nobody has named this conversation yet/u);
  assert.match(channelAboutInstruction("zh", true, true, true), /Keep the current name verbatim[\s\S]*"name":/u);
  assert.doesNotMatch(channelAboutInstruction("zh", false, true, false), /"name":/u);

  const catalog = [
    { model: "opus-4", description: "Most capable", efforts: [{ value: "low", description: "" }, { value: "high", description: "" }], isDefault: true },
    { model: "haiku-4", description: "Fast lightweight", efforts: [{ value: "low", description: "" }] },
  ];
  assert.deepEqual(selectLightweightTextTaskOptions({ models: [] }), {});
  assert.deepEqual(selectLightweightTextTaskOptions({ models: [], modelCatalog: catalog }), { model: "haiku-4", effort: "low" });
  assert.deepEqual(selectLightweightTextTaskOptions({ models: ["opus-4"], modelCatalog: catalog }), { effort: "low" });

  assert.deepEqual(productMessageAppendAboutEvent({ messageId: "norn:r1:0", body: "Run" }, { sequence: 1 }), { kind: "first_message" });
  assert.deepEqual(productMessageAppendAboutEvent({ messageId: "uuid-1", body: "@gmail:read:1" }, { sequence: 14252 }), { kind: "new_message" });
  assert.deepEqual(productMessageAppendAboutEvent({ messageId: "app:gmail:1", appAuthorId: "gmail", body: "Mail" }, { sequence: 14253 }), { kind: "new_message" });
  assert.equal(productMessageAppendAboutEvent({ messageId: "norn:r1:0" }, { sequence: 998, reused: true }), undefined);
  for (const messageKind of ["xmatrix.system.runtime-failure", "xmatrix.system.stop-result", "xmatrix.system.norn-request", "xmatrix.system.norn-end-wake", "xmatrix.activity", "xmatrix.capacity-retry"]) {
    assert.equal(productMessageAppendAboutEvent({ messageId: "s:1", messageKind, body: "n" }, { sequence: 42 }), undefined);
  }
  assert.equal(productMessageAppendAboutEvent({ messageId: "n:1", residual: { appMetadata: { xmatrixSystemNotice: true } } }, { sequence: 42 }), undefined);
  assert.equal(productMessageAppendAboutEvent({ messageId: "n:2", residual: { appMetadata: { kind: "xmatrix.questionnaire_answer.v1", questionnaireMessageId: "c", requestKey: "r", answers: {} } } }, { sequence: 42 }), undefined);
  assert.deepEqual([channelAboutEventForMessage(1), channelAboutEventForMessage(2, true), channelAboutEventForMessage(2, false), channelAboutEventForMessage(0), channelAboutEventForMessage(undefined)], [{ kind: "first_message" }, { kind: "final_turn" }, { kind: "new_message" }, undefined, undefined]);
  assert.deepEqual([
    executionReportFinishedTurn({ schemaVersion: 1, report: { executionId: "e1", state: "completed", finishedAtMillis: 1_765_000_000_000 } }),
    executionReportFinishedTurn({ schemaVersion: 1, report: { executionId: "e1", state: "running" } }),
    executionReportFinishedTurn({ finishedAtMillis: 1_765_000_000_000 }),
    executionReportFinishedTurn({ report: { finishedAtMillis: Number.NaN } }),
    executionReportFinishedTurn({ report: { finishedAtMillis: null } }),
  ], [true, false, true, false, false]);
});

test("About completion delivers catalog locally and acknowledges without fetching its own Runtime (HUB-8B)", async (t) => {
  const requestId = "channel-about:channel-1:0:5:summary:123e4567-e89b-12d3-a456-426614174000";
  const committed = [];
  t.mock.method(PostgresMachineControlRepository.prototype, "command", async (i) => { committed.push(i.action); return {}; });
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async (i) => { assert.equal(i.summary, "Ready to ship"); committed.push("about"); return { entityVersion: 1 }; });
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async () => [{ spaceId: "space-1", revision: 7, recipientUserIds: ["owner", "reader"] }]);
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => ({ channel: { id: "channel-1" } }));

  const local = [[new FakeSocket(), { userId: "owner" }]];
  const runtime = Object.create(RelayRuntimeLive.prototype);
  runtime.productAdapter = {
    publishHumanChannelCatalogChanged: (message, recipientUserIds) =>
      publishHumanChannelCatalogChangedToSessions({ message, recipientUserIds }, local, (socket, frame) => { socket.send(JSON.stringify(frame)); return true; }),
  };
  const remote = [], selfRpc = [], localReqs = [];
  const env = {
    RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_RUNTIME: recordingRuntimeNamespace(remote, async (target, req) => {
      if (target === "user-owner") { selfRpc.push(target); throw new Error("self RPC"); }
      assert.equal(new URL(req.url).pathname, "/internal/committed-event");
      return Response.json({ delivered: 1 });
    }),
  };
  const factory = createProductionRelayRuntimeProductPortFactory(env, {
    runtimeSelf: { cellName: () => "user-owner", fetch: (req) => { localReqs.push(req.url); return runtime.fetch(req); } },
  });
  const reply = await factory.machineDaemon().execute(
    { principal: { ownerUserId: "owner", ownerEmail: "o@example.test", machineId: "m", hostId: "h" }, connectionEpoch: 1, capabilities: ["machine_text_task_v1"] },
    { type: "machine_text_task_result", requestId, result: { presetId: "codex", status: "completed", text: '{"summary":"Ready to ship"}' } },
  );
  assert.deepEqual(reply, { type: "machine_command_completion_acked", requestId, controlId: requestId });
  assert.deepEqual([selfRpc, localReqs.length, local[0][0].sent, remote.map((r) => r.cell), committed], [[], 1, [{ type: "space_channel_catalog_changed", spaceId: "space-1", revision: 7 }], ["user-reader"], ["complete", "about"]]);
});

test("dispatchProductMessageLaunches: refusal notices, retries, auto-summon gating, agentless guidance, and summonFirstMessageHarness", async (t) => {
  const base = { env: {}, channelId: "channel", messageId: "summon", senderKind: "user", senderId: "human", actorUserId: "human", body: "@auto task" };
  const notices = [];
  const rec = async (v) => { notices.push(v); };

  // 1) Quota exhausted + receipt unavailability fails request.
  const qDispatch = { registration: (v) => dispatchRegistrationLaunchesAfterMessage(v, { refreshQuota: async () => ({}), launch: async () => ({ selectionCount: 1, prepared: [], rejected: [{ code: "registration_quota_exhausted" }] }) }) };
  assert.equal(await dispatchProductMessageLaunches({ ...base, body: "@auto machine:b01 task" }, qDispatch, rec), true);
  assert.match(notices[0].body, /used up their provider account quota.*registration_quota_exhausted/u);
  await assert.rejects(dispatchProductMessageLaunches(base, qDispatch, async () => { throw new Error("offline"); }), AgentLaunchHandoverUnavailable);

  // 2) Rejection codes table: mixed, outdated, launch_not_requested, machine hints, offline, duplicate sourceMention.
  notices.length = 0;
  await dispatchProductMessageLaunches(base, {
    registration: async () => ({
      selectionCount: 6, prepared: [{ launchId: "ok" }],
      rejected: [
        { code: "launch_not_requested" },
        { code: "private host error" },
        { code: "registration_harness_outdated", sourceMention: "@cursor", tooOld: { program: "Cursor CLI", version: "2025.09.12", minimumVersion: "2026.01.01", machineName: "Laptop" } },
        { code: "registration_machine_not_auto_assigned" },
        { code: "registration_machine_ambiguous" },
        { code: "registration_daemon_offline", sourceMention: "@codex", offline: [{ machineId: "m:l", machineName: "Laptop" }] },
      ],
    }),
  }, rec);
  assert.equal(notices.length, 5);
  assert.doesNotMatch(notices[0].body, /private host error/u);
  assert.match(notices[1].body, /^Agent launch failed: Cursor CLI on Laptop is 2025\.09\.12/u);
  assert.match(notices[2].body, /registration_machine_not_auto_assigned/u);
  assert.deepEqual(notices[4].metadata, { kind: "xmatrix.machine-offline.v1", offline: [{ machineId: "m:l", machineName: "Laptop" }], sourceMention: "@codex" });

  notices.length = 0;
  await dispatchProductMessageLaunches({ ...base, body: "@one @two go" }, { registration: async () => ({ selectionCount: 3, prepared: [], rejected: ["@one", "@two", "@one"].map((sourceMention) => ({ sourceMention, code: "registration_launch_changed" })) }) }, rec);
  assert.deepEqual(notices.map((n) => [n.metadata.sourceMention, n.receiptTarget]), [["@one", undefined], ["@two", "@two"]]);

  // 3) Agent @auto/@codex launches as owner; transient DB timeout retries 3x (warns, no console.error); certain 403 vs uncertain 503/uncoded.
  const waits = [];
  let calls = 0;
  const logged = await capturingConsole(async () => {
    await dispatchProductMessageLaunches({ ...base, senderKind: "agent", senderId: "inst", actorUserId: "owner", body: "@opencode machine:L go" }, {
      registration: async () => { if (++calls < 3) throw new Error("Query read timeout"); return { selectionCount: 1, prepared: [{ launchId: "l" }] }; },
      sleep: async (ms) => waits.push(ms),
    }, rec);
  });
  assert.deepEqual([calls, waits, logged.error.length, logged.warn.length], [3, [1_000, 3_000], 0, 2]);

  notices.length = 0;
  await dispatchProductMessageLaunches({ ...base, body: "@opencode machine:L go" }, { registration: async () => { throw new Error("Query read timeout"); }, sleep: async () => {} }, rec);
  assert.match(notices[0].body, /database_unavailable.*No Agent was started/u);
  notices.length = 0;
  await dispatchProductMessageLaunches({ ...base, body: "@codex a @claude b" }, { registration: async () => { throw new Error("Query read timeout"); }, sleep: async () => {} }, rec);
  assert.doesNotMatch(notices[0].body, /No Agent was started/u);

  for (const [err, match, forbid] of [
    [Object.assign(new Error("relation data.secret is private"), { code: "space_placement_unavailable" }), /could not be confirmed \(space_placement_unavailable\).*Diagnostic reference: diag_/u, /secret/u],
    [Object.assign(new Error("boom"), { code: "Not A Stable Code" }), /Diagnostic reference: diag_/u, /Not A Stable Code|boom/u],
    [new RegistrationAccessError("registration_directory_unavailable", 403), /^The requested directory is not authorized.*No launch was allocated/u, /could not be confirmed/u],
    [new RegistrationAccessError("registration_directory_unavailable", 503), /could not be confirmed \(registration_directory_unavailable\)/u, /The requested directory/u],
    [new RegistrationAccessError("runtime_conflict", 409), /could not be confirmed \(runtime_conflict\)/u, null],
  ]) {
    notices.length = 0;
    await dispatchProductMessageLaunches({ ...base, body: "@claude repo:o/r fix" }, { registration: async () => { throw err; } }, rec);
    assert.match(notices[0].body, match);
    if (forbid) assert.doesNotMatch(notices[0].body, forbid);
  }

  // 4) Zero-Agent auto-summon gating, controls, X video admission, agentless guidance, welcome channel, and post-commit skipping.
  const asked = [];
  const autoDispatch = { registration: async () => ({ selectionCount: 0, prepared: [] }), newConversation: async (i) => asked.push(i.messageId), welcome: async () => false };
  const autoBase = { ...base, sequence: 1, body: "fix login" };
  await dispatchProductMessageLaunches(autoBase, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "f2", sequence: 2 }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "live", sequence: 2, workTarget: { mode: "live", targetInstanceId: "i1" } }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "def", skipFirstMessageAutoStart: true }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "img", body: "![s.png](attachment:1)" }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "late", sequence: 6 }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "ag1", senderKind: "agent" }, autoDispatch);
  await dispatchProductMessageLaunches({ ...autoBase, messageId: "ag2", senderKind: "agent", sequence: 2 }, autoDispatch);
  for (const ctrl of ["@codex /model x", "/stop all", "@codex:3:handoff:@auto", "@codex:3:reborn"]) {
    await dispatchProductMessageLaunches({ ...autoBase, messageId: ctrl, body: ctrl }, autoDispatch);
  }
  assert.deepEqual(asked, ["summon", "f2", "ag1"]);

  assert.deepEqual(
    ["@x:upload_video:101 m/a", '@x:publish_video:101 {"text":"Hi","video":"m/a"}', "@x:timeline:101", "`@x:upload_video:101 m/a`", "fix login"].map(productMessageControlFinishesBeforeResponse),
    [true, true, false, false, false],
  );

  // hasInvocationSelections === false skips empty registration dispatch when !directMention.
  let regCalls = 0;
  await dispatchProductMessageLaunches({ ...autoBase, hasInvocationSelections: false }, { registration: async () => { regCalls += 1; return { selectionCount: 0, prepared: [] }; }, newConversation: async () => {} });
  assert.equal(regCalls, 0);
  await dispatchProductMessageLaunches({ ...autoBase, hasInvocationSelections: true }, { registration: async () => { regCalls += 1; return { selectionCount: 1, prepared: [{ launchId: "l" }] }; } });
  assert.equal(regCalls, 1);

  // Agentless & welcome guidance.
  const guided = [];
  await dispatchProductMessageLaunches({ ...base, body: "@codex help" }, { registration: async () => ({ selectionCount: 1, prepared: [], rejected: [{ code: "registration_not_found", sourceMention: "@codex" }] }), agentless: async (_e, v) => { guided.push(v); return true; } }, rec);
  await dispatchProductMessageLaunches({ ...base, channelId: "welcome", body: "你好", sequence: 2 }, { registration: async () => ({ selectionCount: 0, prepared: [] }), welcome: async (c, u) => c === "welcome" && u === "human", agentless: async (_e, v) => { guided.push(v); return true; } });
  assert.equal(guided.length, 2);

  // System-fact messageKinds skip post-commit; stale invocation warns without Sentry; real failure reports to Sentry.
  for (const messageKind of ["xmatrix.system.runtime-failure", "xmatrix.system.parameter-control", "xmatrix.questionnaire-withdrawn", "xmatrix.activity"]) {
    const sched = [];
    assert.deepEqual(await dispatchProductMessagePostCommit({ ...base, messageKind, sequence: 1, scheduleBackground: (task) => sched.push(task) }), { refusals: [] });
    assert.equal(sched.length, 0);
  }
  for (const staleErr of [new MessageAuthorityError("invocation_selection_stale", 409, "s"), new RuntimeControlError("invocation_source_unavailable", 409, "s")]) {
    const envS = captureErrorReports(t);
    notices.length = 0;
    const logS = await capturingConsole(async () => {
      assert.equal(await dispatchProductMessageLaunches({ ...base, body: "@claude check" }, { registration: async () => { throw staleErr; } }, rec), false);
      await sendErrorReports();
    });
    assert.deepEqual([notices.length, logS.error.length, exceptionEvents(envS).length], [0, 0, 0]);
  }
  const envErr = captureErrorReports(t);
  await capturingConsole(async () => {
    await dispatchProductMessageLaunches({ ...base, body: "plain" }, { registration: async () => { throw Object.assign(new Error("requestId is invalid"), { code: "invalid_database_context" }); } });
    await sendErrorReports();
  });
  assert.equal(exceptionEvents(envErr)[0].tags.operation, "post_commit.launch_dispatch");

  // summonFirstMessageHarness ordering, fallback, and failure handling.
  const order = [], appended = [];
  const bg = () => {};
  const deps = {
    append: async (_e, _c, cmd, opts) => { order.push("append"); appended.push({ cmd, opts }); return new Response("{}"); },
    postCommit: async (v) => { order.push("postCommit"); assert.equal(v.scheduleBackground, bg); return { refusals: [] }; },
    summoned: async () => { order.push("summoned"); },
  };
  await summonFirstMessageHarness({ env: {}, channelId: "ch", messageId: "first", actorUserId: "author", harness: "codex", declaration: "@codex model:gpt-5.4", scheduleBackground: bg }, deps);
  assert.deepEqual(order, ["append", "postCommit", "summoned"]);
  assert.deepEqual([appended[0].cmd.messageId, appended[0].cmd.body, appended[0].cmd.launch, appended[0].cmd.afterMessageId, appended[0].opts.scheduleBackground], ["xmatrix-summon:first", "@codex model:gpt-5.4", true, "first", bg]);
  await summonFirstMessageHarness({ env: {}, channelId: "ch", messageId: "first", actorUserId: "author", harness: "codex", scheduleBackground: bg }, deps);
  assert.equal(appended[1].cmd.body, "@codex");
  await assert.rejects(summonFirstMessageHarness({ env: {}, channelId: "ch", messageId: "first", actorUserId: "author", harness: "codex" }, { ...deps, append: async () => new Response("{}", { status: 503 }) }), /append failed \(503\)/u);
});

test("text-task protocol supports all non-PTY/ACP harnesses with three-tier daemon capability gating", () => {
  assert.equal(textTaskRequiredCapability("claude"), MACHINE_TEXT_TASK_CAPABILITY);
  assert.equal(textTaskRequiredCapability("codex"), MACHINE_TEXT_TASK_CAPABILITY);
  assert.equal(textTaskRequiredCapability("antigravity"), MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY);
  assert.equal(textTaskRequiredCapability("grok"), MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY);
  for (const presetId of ["opencode", "cursor", "deepseek", "kimi", "gemini", "future-acp-harness"]) {
    assert.equal(textTaskRequiredCapability(presetId), MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY);
  }
  for (const presetId of ["claude", "codex", "antigravity", "grok", "opencode", "cursor", "deepseek", "kimi", "gemini"]) {
    assert.equal(textTaskSupportsPreset(presetId), true);
    assert.equal(parseTextTaskRequest({ requestId: "req-1", presetId, instruction: "Summarize", input: "hello" }).presetId, presetId);
    assert.equal(parseTextTaskResult({ presetId, status: "completed", text: "{\"summary\":\"ok\"}" }, { presetId }).status, "completed");
  }
  assert.equal(textTaskSupportsPreset("custom"), false);
  assert.equal(textTaskSupportsPreset("zcode"), false);
  assert.throws(() => parseTextTaskRequest({ requestId: "req-1", presetId: "custom", instruction: "Summarize", input: "hello" }), /no supported harness/u);
});

test("syncAutomaticNameByFirstMessageEdit keeps provisional live-Flow title in sync without clobbering human or About titles", async (t) => {
  const env = {
    RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
  };
  let currentChannel = { id: "ch-1", spaceId: "space-1", name: "我们", mode: "open", metadata: { autoName: true } };
  let readCount = 0;
  const mutations = [];
  const catalogPublishes = [];
  let mutateError = null;
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => {
    readCount += 1;
    return { channel: currentChannel };
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async (input) => {
    if (mutateError) throw mutateError;
    mutations.push(input);
    currentChannel = { ...currentChannel, name: input.name };
    return { entityVersion: 2 };
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async () => [
    { spaceId: "space-1", revision: 1, recipientUserIds: ["u-1"] },
  ]);
  const deps = {
    publishCatalogChanges: async (changes) => { catalogPublishes.push(changes); },
    fanoutSpaceFlowEvent: async () => {},
  };

  // 1) Partial first-pause prefix ("我们") updated when user completes message #1.
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 2,
    previousBody: "我们", body: "我们的额度耗尽自动 handoff 的机制好像失效了？", actorUserId: "u-1",
  }, deps);
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].name, "我们的额度耗尽自动 handoff 的机制好像失效了？");
  assert.equal(mutations[0].automaticName, true);
  assert.equal(mutations[0].expectedRevision, 0);
  assert.equal(mutations[0].commandId, "first-message-name:m-1:v2");
  assert.equal(catalogPublishes.length, 1);

  // 2) Short typo correction ("summary 没有，合作者都是" -> "summary 没有，合作者丢失").
  currentChannel = { id: "ch-1", spaceId: "space-1", name: "summary 没有，合作者都是", mode: "open", metadata: { autoName: true, metadataRevision: 1 } };
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 3,
    previousBody: "summary 没有，合作者都是", body: "summary 没有，合作者丢失", actorUserId: "u-1",
  }, deps);
  assert.equal(mutations.length, 2);
  assert.equal(mutations[1].name, "summary 没有，合作者丢失");
  assert.equal(mutations[1].expectedRevision, 1);

  // 3) Image-first message followed by text adds a meaningful provisional title.
  currentChannel = { id: "ch-1", spaceId: "space-1", name: "image.png", mode: "open", metadata: { autoName: true } };
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 4,
    previousBody: "![image.png](xmatrix:channel-media/abc.png)",
    body: "![image.png](xmatrix:channel-media/abc.png)\n\n这些标题能不能修复下",
    actorUserId: "u-1",
  }, deps);
  assert.equal(mutations.length, 3);
  assert.equal(mutations[2].name, "这些标题能不能修复下");

  // 4) Unchanged first-line edit (editing body after the first line / 60-char prefix) short-circuits with zero DB reads.
  const readsBeforeShortCircuit = readCount;
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 5,
    previousBody: "这些标题能不能修复下\n第一段", body: "这些标题能不能修复下\n第一段补充更多细节", actorUserId: "u-1",
  }, deps);
  assert.equal(readCount, readsBeforeShortCircuit);
  assert.equal(mutations.length, 3);

  // 5) Mention-only or blank edit never degrades title to "New conversation".
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 6,
    previousBody: "我们", body: "@antigravity machine:build01", actorUserId: "u-1",
  }, deps);
  assert.equal(mutations.length, 3);

  // 6) Human-named channel (no autoName) is never renamed.
  currentChannel = { id: "ch-1", spaceId: "space-1", name: "人工命名", mode: "open", metadata: {} };
  await syncAutomaticNameByFirstMessageEdit(env, {
    channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 7,
    previousBody: "我们", body: "新的正文内容", actorUserId: "u-1",
  }, deps);
  assert.equal(mutations.length, 3);

  // 7) Channel already named/summarized by About (summarySource or autoNameSettled) is never overwritten.
  for (const metadata of [
    { autoName: true, summarySource: { author: { kind: "task", agentName: "antigravity" }, generatedAt: "2026-12-24T13:00:00Z", throughSequence: 1 } },
    { autoName: true, autoNameSettled: true },
  ]) {
    currentChannel = { id: "ch-1", spaceId: "space-1", name: "AI 归纳标题", mode: "open", metadata };
    await syncAutomaticNameByFirstMessageEdit(env, {
      channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 8,
      previousBody: "我们", body: "新的正文内容", actorUserId: "u-1",
    }, deps);
  }
  assert.equal(mutations.length, 3);

  // 8) Concurrent 409 conflict or non-admin 403 is ignored cleanly without throwing.
  currentChannel = { id: "ch-1", spaceId: "space-1", name: "我们", mode: "open", metadata: { autoName: true } };
  for (const status of [409, 403]) {
    mutateError = new ControlError("conflict_or_forbidden", status, "ignored");
    await syncAutomaticNameByFirstMessageEdit(env, {
      channelId: "ch-1", spaceId: "space-1", messageId: "m-1", entityVersion: 9,
      previousBody: "我们", body: "完整问题内容", actorUserId: "u-1",
    }, deps);
  }
  mutateError = null;
  assert.equal(mutations.length, 3);
});
