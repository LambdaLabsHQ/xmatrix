import assert from "node:assert/strict";
import test from "node:test";
import {
  ControlError,
  createAuthorityDatabase,
  databaseRequestContext,
  PostgresFirstMessageLaunchChoiceRepository,
  PostgresRegistrationLaunchRepository,
  RegistrationAccessError,
} from "@xmatrix/db";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { registrationExecutionPhase } from "../src/machine-daemon-agent-run-authorization.ts";
import { orchestrateProductNewConversationStart } from "../src/product-agent-mention.ts";
import { wakeMachineChannels, wakeRegistrationChannels } from "../src/registration-authority-wake.ts";
import { authorizeRegistrationExecution } from "../src/registration-execution-admission.ts";
import {
  decideNewConversationLaunch,
  dispatchRegistrationLaunchAnyway,
  dispatchRegistrationLaunchesAfterMessage,
  executeChannelAutoSummon,
  executeRegistrationLaunchDispatch,
  executeSpaceLaunchPreview,
  formatAutoSummonDeclaration,
  machineWakePrompt,
  wakeInstancesAwaitingMachine,
} from "../src/registration-launch-dispatch.ts";
import { reconcileRegistrationStops } from "../src/registration-revocation-reconcile.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

const placedChannelDirectory = (extra = () => undefined) => ({
  cacheMode: "disabled",
  transaction: async (_context, callback) =>
    callback({
      query: async (query) => {
        const handled = extra(query);
        if (handled !== undefined) return handled;
        if (query.name === "channel_space_directory_resolve_v2") {
          return [{ channel_id: "channel", space_id: "space", shard_id: "shard", placement_epoch: 1, entity_version: 1 }];
        }
        if (query.name === "space_placement_resolve_v1") {
          return [{ space_id: "space", shard_id: "shard", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }];
        }
        throw new Error(`unexpected ${query.name}`);
      },
    }),
});

const tooOld = {
  program: "Cursor CLI",
  version: "2025.09.12-4852336",
  minimumVersion: "2026.01.01",
  machineName: "Laptop",
  update: "cursor-agent update",
};
const firstMessageInput = {
  commandId: "new-conversation:m1",
  actorUserId: "author",
  channelId: "channel",
  messageId: "m1",
};

test("composite dispatch persists sanitized rejection, records stage timings, bounds commandIds, and versions edits", async (t) => {
  const body = "@codex inspect";
  const bodyHash = await digestCanonicalCloneCborV1(body);
  let allowed = true;
  const writes = [];
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, "dispatchFromMessage", async () => ({
    mode: "composite",
    selectionCount: 1,
    prepared: [],
    rejected: [
      { selectionIndex: 0, sourceMention: "@codex", code: "registration_directory_unavailable" },
      { selectionIndex: 1, sourceMention: "@cursor", code: "registration_harness_outdated", tooOld },
    ],
  }));
  const database = placedChannelDirectory((query) => {
    if (query.name === "channel_capability_runtime_new_work_v3") {
      return allowed ? [{ channel_id: "channel", space_id: "space", mode: "open", archived_at: null, space_role: "member" }] : [];
    }
    if (query.name === "runtime_initial_message_source_v9") return [{ entity_version: 1, body_hash: bodyHash, timeline_sequence: 12, effective_author_kind: "user" }];
    if (query.name === "routing_command_lock_v1" || query.name === "runtime_replay_read_v1") return [];
    if (query.name === "runtime_replay_upsert_v1") {
      writes.push(JSON.parse(query.values[5]));
      return [];
    }
    return undefined;
  });
  const input = { database, directory: database, commandId: "dispatch", actorUserId: "caller", channelId: "channel", sourceMessageId: "message", body };
  await executeRegistrationLaunchDispatch(input);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].rejected[0].code, "registration_directory_unavailable");
  assert.deepEqual(writes[0].rejected[1].tooOld, tooOld);
  assert.equal(Object.hasOwn(writes[0], "bodyHash"), false);
  allowed = false;
  await assert.rejects(executeRegistrationLaunchDispatch(input));
  assert.equal(writes.length, 1);

  // Stage timing telemetry records launch_resolve, launch_decision, and launch_prepare.
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const points = [];
  const env = {
    RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true",
    RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (point) => points.push(point) },
  };
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, "dispatchFromMessage", async (_in, choose) => {
    await pause(30);
    await choose({ message: body, tags: {}, candidates: [] }).catch(() => undefined);
    await pause(25);
    return { selectionCount: 1, prepared: [{ launchId: "launch", runId: "run", instanceId: "instance", reused: false }], rejected: [] };
  });
  const dir = placedChannelDirectory();
  await executeRegistrationLaunchDispatch({
    env,
    database: dir,
    directory: dir,
    commandId: "dispatch",
    actorUserId: "caller",
    channelId: "channel",
    sourceMessageId: "message",
    body,
    evaluatorFor: () => async () => { throw new Error("not called"); },
  });
  const stages = Object.fromEntries(
    points.filter((p) => p.blobs[0] === "agent_launch_stage").map((p) => [p.blobs[2], { outcome: p.blobs[4], ms: p.doubles[0] }]),
  );
  assert.deepEqual(Object.keys(stages).sort(), ["launch_decision", "launch_prepare", "launch_resolve"]);
  assert.equal(stages.launch_decision.outcome, "error");
  assert.ok(stages.launch_resolve.ms >= 25 && stages.launch_prepare.ms >= 20);

  // Long commandIds hash safely within 200 bytes; edited revisions version commandId and forward allowedSummonTexts.
  const seen = [];
  const launch = async (req) => {
    seen.push({ commandId: req.commandId, allowedSummonTexts: req.allowedSummonTexts });
    databaseRequestContext({ requestId: req.commandId, operation: "registration.launch.channel" });
    return { selectionCount: 0, prepared: [], rejected: [] };
  };
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: "msg-short-1", body: "hi", actorUserId: "caller" }, { launch });
  const longA = `turn-stalled:${"a".repeat(185)}1`;
  const longB = `turn-stalled:${"a".repeat(185)}2`;
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: longA, body: "hi", actorUserId: "caller" }, { launch });
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: longA, body: "hi", actorUserId: "caller" }, { launch });
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: longB, body: "hi", actorUserId: "caller" }, { launch });
  assert.equal(seen[0].commandId, "registration-launch:msg-short-1");
  assert.match(seen[1].commandId, /^registration-launch:sha256:[0-9a-f]{64}$/u);
  assert.equal(seen[1].commandId, seen[2].commandId);
  assert.notEqual(seen[1].commandId, seen[3].commandId);

  seen.length = 0;
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: "msg-edit", body: "@cursor", actorUserId: "caller", sourceRevision: 1 }, { launch, refreshQuota: async () => undefined });
  await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "channel", messageId: "msg-edit", body: "@cursor\n@cursor", actorUserId: "caller", sourceRevision: 2, allowedSummonTexts: ["@cursor"] }, { launch, refreshQuota: async () => undefined });
  assert.deepEqual(seen, [
    { commandId: "registration-launch:msg-edit", allowedSummonTexts: undefined },
    { commandId: "registration-launch:msg-edit:v2", allowedSummonTexts: ["@cursor"] },
  ]);
});

test("composer launch preview, auto-summon, launch-anyway, and reuse fallback/confirmation", async (t) => {
  const database = placedChannelDirectory();
  const basePreview = { database, directory: database, commandId: "preview-1", actorUserId: "caller", spaceId: "space", body: "fix oauth" };
  assert.deepEqual(await executeSpaceLaunchPreview(basePreview), {
    spaceId: "space",
    decision: "unavailable",
    code: "registration_selection_unconfigured",
  });

  const evaluator = async () => ({ answers: {} });
  let previewMode = "summon";
  let eligible = true;
  let previewCalls = 0;
  const claims = [];
  t.mock.method(PostgresFirstMessageLaunchChoiceRepository.prototype, "isChannelEligibleForAutoSummon", async () => eligible);
  t.mock.method(PostgresFirstMessageLaunchChoiceRepository.prototype, "claimChannelAutoSummon", async (i) => {
    claims.push([i.harness, i.inputVersion]);
    return { claimed: true };
  });
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, "previewLaunch", async () => {
    previewCalls += 1;
    if (previewMode instanceof Error) throw previewMode;
    if (previewMode === "conversation") throw new RegistrationAccessError("start_intent_declined", 409);
    if (previewMode === "offline") throw new RegistrationAccessError("registration_daemon_offline", 409);
    return { harness: "claude", machineId: "machine:m1", machineName: "Workstation", model: "claude-opus-4-6", effort: "high", repo: "LambdaLabsHQ/xmatrix", source: "jev" };
  });

  assert.equal((await executeSpaceLaunchPreview({ ...basePreview, evaluator, askToStart: true })).decision, "summon");
  previewMode = "conversation";
  assert.deepEqual(await executeSpaceLaunchPreview({ ...basePreview, evaluator, askToStart: true }), { spaceId: "space", decision: "conversation" });
  previewMode = "offline";
  assert.deepEqual(await executeSpaceLaunchPreview({ ...basePreview, evaluator }), { spaceId: "space", decision: "unavailable", code: "registration_daemon_offline" });
  const otherSpaceDir = placedChannelDirectory((query) =>
    query.name === "channel_space_directory_resolve_v2"
      ? [{ channel_id: "other-ch", space_id: "other-space", shard_id: "shard", placement_epoch: 1, entity_version: 1 }]
      : undefined,
  );
  await assert.rejects(
    executeSpaceLaunchPreview({ ...basePreview, directory: otherSpaceDir, evaluator, channelId: "other-ch" }),
    (e) => e.code === "registration_not_found" && e.status === 404,
  );

  // Auto-summon skips image-only drafts, stays silent on conversation, surfaces expected refusals without diagnostics, claims once.
  const runAuto = (body) => executeChannelAutoSummon({ ...firstMessageInput, database, directory: database, evaluatorFor: () => evaluator, body });
  const before = previewCalls;
  assert.deepEqual(await runAuto("![image.png](attachment:abc)"), { claimed: false });
  assert.equal(previewCalls, before);
  previewMode = "conversation";
  assert.deepEqual(await runAuto("记录一下今天的会议纪要"), { claimed: false });
  assert.equal(claims.length, 0);

  const diagnostics = [];
  const start = (err) => {
    previewMode = err;
    return orchestrateProductNewConversationStart({
      ...firstMessageInput,
      body: "Fix the build",
      authorKind: "user",
      port: {
        getChannel: async (id) => ({ id, metadata: { autoName: true } }),
        decideFirstMessageLaunch: ({ body }) => runAuto(body),
        reportDiagnostic: (d) => diagnostics.push(d.error),
      },
    });
  };
  for (const [code, status] of [["registration_daemon_offline", 409], ["registration_not_found", 404], ["registration_quota_exhausted", 409]]) {
    assert.deepEqual(await start(new RegistrationAccessError(code, status)), { refused: code });
  }
  assert.deepEqual(diagnostics, []);
  await start(new RegistrationAccessError("registration_selection_invalid", 409));
  await start(new RegistrationAccessError("registration_daemon_offline", 503));
  await start(Object.assign(new Error("unexpected"), { code: "registration_daemon_offline" }));
  assert.deepEqual(diagnostics, ["registration_selection_invalid", "registration_daemon_offline", "registration_daemon_offline"]);

  previewMode = "summon";
  assert.deepEqual(await runAuto("![image.png](attachment:abc) 帮我重构启动器"), {
    claimed: true,
    harness: "claude",
    declaration: "@claude repo:LambdaLabsHQ/xmatrix machine:Workstation model:claude-opus-4-6 effort:high",
  });
  const edited = await orchestrateProductNewConversationStart({
    ...firstMessageInput,
    body: "Fix the build",
    inputVersion: 3,
    authorKind: "user",
    port: {
      getChannel: async (id) => ({ id, metadata: { autoName: true } }),
      decideFirstMessageLaunch: (decision) =>
        decideNewConversationLaunch({}, { ...firstMessageInput, ...decision }, {
          evaluator: () => () => async () => ({}),
          placement: () => ({ database, directory: database }),
        }),
    },
  });
  assert.equal(edited.harness, "claude");
  assert.deepEqual(claims.at(-1), ["claude", 3]);

  eligible = false;
  const beforeIneligible = previewCalls;
  assert.deepEqual(await runAuto("继续帮我检查接口"), { claimed: false });
  assert.equal(previewCalls, beforeIneligible);
  assert.equal(formatAutoSummonDeclaration({ harness: "codex", machineId: "m2", machineName: "My Laptop", model: "gpt-5.4", source: "jev" }), '@codex machine:"My Laptop" model:gpt-5.4');

  // decideNewConversationLaunch records evidence under real source messageId.
  const recorded = [];
  await decideNewConversationLaunch({}, { ...firstMessageInput, body: "fix routing", window: false }, {
    evaluator: (_env, context) => {
      recorded.push(context);
      return () => async () => ({ answers: {} });
    },
    placement: () => ({ database, directory: database }),
    execute: async () => ({ claimed: true, harness: "antigravity", declaration: "@antigravity" }),
  });
  assert.deepEqual(recorded, [{ feature: "start_intent", actorUserId: "author", channelId: "channel", sourceMessageId: "m1", invocationId: "new-conversation:m1" }]);

  // Launch anyway keeps stable commandId, respects refused overrides and error status.
  const anywayEnv = { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: { idFromName: (n) => n, get: () => ({ fetch: async () => Response.json({ ok: true }) }) } };
  const anywayInput = { env: anywayEnv, channelId: "c", messageId: "m", body: "Correction: @claude", actorUserId: "u", sourceMention: "@claude" };
  const anywayCalls = [];
  const anywayLaunch = async (req) => {
    anywayCalls.push(req);
    return { prepared: [{ launchId: "launch:1" }], rejected: [] };
  };
  assert.deepEqual((await dispatchRegistrationLaunchAnyway(anywayInput, { launch: anywayLaunch })).prepared, [{ launchId: "launch:1" }]);
  await dispatchRegistrationLaunchAnyway(anywayInput, { launch: anywayLaunch });
  assert.equal(anywayCalls[0].commandId, anywayCalls[1].commandId);
  assert.match(anywayCalls[0].commandId, /^registration-launch-anyway:m:/);
  assert.equal((await dispatchRegistrationLaunchAnyway(anywayInput, { launch: async () => ({ prepared: [], rejected: [{ code: "invocation_source_unavailable" }] }) })).rejected[0].code, "invocation_source_unavailable");
  await assert.rejects(
    dispatchRegistrationLaunchAnyway(anywayInput, { launch: async () => { throw new RegistrationAccessError("registration_not_found", 404); } }),
    (e) => e.code === "registration_not_found" && e.status === 404,
  );

  // Reuse: failed resting wake falls back to fresh launch; confirmed live reuse records without fresh spawn.
  const launchCalls = [];
  const dispatched = [];
  const recordedReuse = [];
  const reuseEntry = (mode, instanceId) => ({
    selectionIndex: 0,
    sourceMention: "@auto?",
    mode,
    instanceId,
    runId: `${instanceId}#1`,
    ownerUserId: "u-1",
    harness: "antigravity",
    agentName: "antigravity",
    channelInstanceId: 1,
  });
  const fallbackRes = await dispatchRegistrationLaunchesAfterMessage(
    { env: {}, channelId: "ch-1", messageId: "m-reuse-fallback", body: "@auto? check", actorUserId: "u-1" },
    {
      launch: async (i) => {
        launchCalls.push({ onlySelectionIndex: i.onlySelectionIndex, excluded: i.excludeReuseInstanceIds ? [...i.excludeReuseInstanceIds] : undefined });
        return i.excludeReuseInstanceIds
          ? { selectionCount: 1, prepared: [{ launchId: "launch-fresh-1" }], reused: [], rejected: [] }
          : { selectionCount: 1, prepared: [], reused: [reuseEntry("resting", "ch-1:1")], rejected: [] };
      },
      wakeRestingReuse: async () => ({ woken: [], refused: [{ instanceId: "ch-1:1", code: "machine_offline", permanent: false }] }),
      dispatchPrepared: async ({ launchIds }) => dispatched.push(...launchIds),
      recordReuseResult: async (_env, i) => recordedReuse.push(i),
      refreshQuota: async () => undefined,
    },
  );
  assert.deepEqual(launchCalls, [{ onlySelectionIndex: undefined, excluded: undefined }, { onlySelectionIndex: 0, excluded: ["ch-1:1"] }]);
  assert.deepEqual(dispatched, ["launch-fresh-1"]);
  assert.equal(recordedReuse.length, 0);
  assert.deepEqual(fallbackRes.prepared, [{ launchId: "launch-fresh-1" }]);

  const delivered = [];
  await dispatchRegistrationLaunchesAfterMessage(
    { env: {}, channelId: "ch-1", messageId: "m-reuse-live", body: "@antigravity? check", actorUserId: "u-1" },
    {
      launch: async () => ({ selectionCount: 1, prepared: [], reused: [reuseEntry("live", "ch-1:3")], rejected: [] }),
      readReuseEnvelope: async () => ({ sequence: 10, from: { kind: "user", userId: "u-1", label: "Daniel" }, sentAt: "2026-12-12T21:00:00.000Z" }),
      deliverLiveReuse: async (_env, i) => {
        delivered.push(i.instanceId);
        return { delivered: true };
      },
      recordReuseResult: async (_env, i) => recordedReuse.push(i.entry),
      refreshQuota: async () => undefined,
    },
  );
  assert.deepEqual(delivered, ["ch-1:3"]);
  assert.equal(recordedReuse[0].reusedInstances[0].mode, "live");
});

test("authority wakes target affected channels/shards and returning machines wake awaiting instances", async () => {
  const db = (channelIds) => ({ transaction: async (_c, work) => work({ query: async () => channelIds.map((channel_id) => ({ channel_id })) }) });
  const channels = (reply) => ({ idFromName: (n) => n, get: (n) => ({ fetch: async (_u, init) => reply(n, init) }) });

  const bodies = [];
  assert.equal(
    await wakeRegistrationChannels(
      { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels((_n, init) => { bodies.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }) },
      db(["c1", "c2"]),
      { spaceId: "space" },
    ),
    2,
  );
  assert.deepEqual(bodies.map((b) => [b.channelId, b.work]).sort(), [["c1", ["registrationStop"]], ["c2", ["registrationStop"]]]);

  for (const reply of [() => new Response(null, { status: 500 }), () => { throw new Error("coordinator reset"); }]) {
    await assert.rejects(
      wakeRegistrationChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels((n) => (n === "c2" ? reply() : new Response(null, { status: 202 }))) }, db(["c1", "c2"]), { spaceId: "space" }),
      (e) => e.status === 503 && e.retryable === true && e.code === "agent_launch_handover_unavailable",
    );
  }

  bodies.length = 0;
  const shard = (shardId, rows) => ({ shardId, database: { transaction: async (_c, work) => work({ query: async () => rows }) } });
  const woken = await wakeMachineChannels(
    { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels((_n, init) => { bodies.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }) },
    { ownerUserId: "owner", machineId: "machine" },
    [
      shard("shard-0", [{ channel_id: "queued", work: "launch" }, { channel_id: "both", work: "launch" }, { channel_id: "both", work: "registrationStop" }]),
      shard("shard-1", [{ channel_id: "parked", work: "registrationStop" }]),
    ],
  );
  assert.equal(woken, 3);
  assert.deepEqual(bodies.map((b) => [b.channelId, b.shardId, b.work]).sort(), [
    ["both", "shard-0", ["launch", "registrationStop"]],
    ["parked", "shard-1", ["registrationStop"]],
    ["queued", "shard-0", ["launch"]],
  ]);
  assert.equal(await wakeMachineChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels(() => new Response(null, { status: 202 })) }, { ownerUserId: "owner", machineId: "idle" }, [shard("shard-0", [])]), 0);

  // Real AuthorityDatabase single_read contract check: machine_waiting_channels_v4 must start with SELECT (not `(`).
  const singleReadSql = [];
  const realSingleReadDb = createAuthorityDatabase({
    connectionString: "postgres://unused:unused@127.0.0.1:5432/xmatrix_test",
    shardId: "shard-0",
    applicationName: "xmatrix-hub-machine-reconnect",
    poolFactory: () => ({
      async connect() {
        return {
          async query(query) {
            const text = typeof query === "string" ? query : query.text;
            singleReadSql.push(text);
            return { rows: [{ channel_id: "real-queued", work: "launch" }] };
          },
          release() {},
        };
      },
      async end() {},
    }),
  });
  bodies.length = 0;
  assert.equal(
    await wakeMachineChannels(
      { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels((_n, init) => { bodies.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }) },
      { ownerUserId: "owner", machineId: "machine" },
      [{ shardId: "shard-0", database: realSingleReadDb }],
    ),
    1,
  );
  assert.equal(singleReadSql.length, 1);
  assert.match(singleReadSql[0], /CROSS JOIN LATERAL \(SELECT channel_id, work FROM/u);
  assert.deepEqual(bodies.map((b) => [b.channelId, b.shardId, b.work]), [["real-queued", "shard-0", ["launch"]]]);

  // Returning machine wakes awaiting instances using the refused message or newest human message.
  const wokenInstances = [];
  assert.equal(
    await wakeInstancesAwaitingMachine({}, { ownerUserId: "owner", machineId: "machine" }, {
      shards: [shard("s0", [{ channel_id: "c1", instance_id: "c1:1", awaiting_message_id: "norn:req-1" }]), shard("s1", [{ channel_id: "c2", instance_id: "c2:1" }])],
      newest: async (_env, item) => (item.channelId === "c1" ? { messageId: item.awaitingMessageId, body: "hello" } : undefined),
      wake: async (_env, i) => { wokenInstances.push(i); return { woken: [], refused: [] }; },
    }),
    2,
  );
  assert.deepEqual(wokenInstances, [{ commandId: "machine-wake:norn:req-1:c1:1", channelId: "c1", sourceMessageId: "norn:req-1", targetInstanceId: "c1:1", prompt: "hello" }]);

  const makeRow = async (messageId, sequence, senderKind, senderId, body, extra = {}) => {
    const prepared = await prepareRelayV2MessageRecord({
      messageId, channelId: "c1", timelineSequence: sequence, senderKind, senderId,
      messageKind: "xmatrix.message.text", payloadSchemaVersion: 1, entityVersion: 1,
      sentAt: "2026-12-01T01:00:00.000Z", body, senderSnapshot: { identityId: `${senderKind}:${senderId}`, label: senderId },
    });
    return {
      messageId, channelId: "c1", sequence, senderKind, senderId, messageKind: "xmatrix.message.text",
      payloadSchemaVersion: 1, payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      sentAt: "2026-12-01T01:00:00.000Z", ...extra,
    };
  };
  const page = [
    await makeRow("m2", 2, "agent", "c1:1", "done"),
    await makeRow("norn:req-1", 3, "system", "xmatrix", "@claude:1 review"),
    await makeRow("fact", 1, "system", "xmatrix", "updated", { entityVersion: 8 }),
  ];
  assert.deepEqual(machineWakePrompt(page, { instanceId: "c1:1", awaitingMessageId: "fact" }), { messageId: "fact", body: "updated", entityVersion: 8 });
  assert.deepEqual(machineWakePrompt(page, { instanceId: "c1:1", awaitingMessageId: "norn:req-1" }), { messageId: "norn:req-1", body: "@claude:1 review" });
  assert.equal(machineWakePrompt(page, { instanceId: "c1:1" }), undefined);
  const person = await makeRow("m4", 4, "user", "owner", "and changelog");
  assert.deepEqual(machineWakePrompt([...page, person], { instanceId: "c1:1", awaitingMessageId: "gone" }), { messageId: "m4", body: "and changelog" });
});

test("execution admission enforces lease, binding, repository/workspace, continuation revocation, and phase rules", async () => {
  const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" };
  const base = {
    env: {},
    principal: { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "machine", hostId: "host" },
    runId: "run",
    spaceId: "space",
    phase: "admission",
    confirmedLease: { daemonId: "daemon", connectionEpoch: 2 },
    admission: { key, allocationId: "allocation", authorizationDigest: "a".repeat(64) },
  };
  const noDb = { cacheMode: "disabled", transaction: () => { throw new Error("must not reach resource authority"); } };

  for (const [patch, code, status] of [
    [{ confirmedLease: undefined }, "registration_startup_admission_required"],
    [{ confirmedLease: { daemonId: "daemon", connectionEpoch: 0 } }, "registration_startup_admission_required"],
    [{ spaceId: "other" }, "registration_machine_mismatch"],
    [{ principal: { ...base.principal, machineId: "other" } }, "registration_machine_mismatch"],
    [{ admission: { ...base.admission, key: { ...key, ownerUserId: "other" } } }, "registration_machine_mismatch"],
    [{ admission: { ...base.admission, authorized: true } }, "registration_admission_invalid"],
    [{ admission: null }, "registration_admission_invalid"],
    [{ admission: undefined }, "registration_run_admission_missing", 403],
  ]) {
    const res = await authorizeRegistrationExecution({ ...base, ...patch }, { directoryDatabase: noDb });
    assert.equal((await res.json()).code, code);
    if (status) assert.equal(res.status, status);
  }

  const resources = { workspaces: ["repo:owner/project"], models: ["model"], secrets: [], capabilities: ["approved"] };
  const binding = {
    schemaVersion: 1, key, runId: "run", instanceId: "instance", allocationId: "allocation",
    authorizationDigest: "a".repeat(64), environmentVersion: 1, runtimeModel: "model", resources,
  };
  for (const claimedBinding of [
    undefined,
    { ...binding, key: { ...key, spaceId: "other" } },
    { ...binding, key: { ...key, harness: "claude" } },
    { ...binding, runId: "other" },
    { ...binding, instanceId: "other" },
    { ...binding, allocationId: "other" },
    { ...binding, authorizationDigest: "b".repeat(64) },
    { ...binding, resources: { ...resources, capabilities: ["unapproved"] } },
    { ...binding, runtime: "injected" },
  ]) {
    const res = await authorizeRegistrationExecution(
      { ...base, instanceId: "instance", admission: { ...base.admission, resources }, claimedBinding },
      { directoryDatabase: noDb },
    );
    assert.equal((await res.json()).code, "registration_launch_binding_mismatch");
  }

  // Repository admission skips local workspace query; directory workspace checks exact row; continuation honors retired/disabled/stopping.
  const calls = [];
  let state = "admitted";
  let enabled = true;
  let retired = false;
  const directoryDatabase = {
    cacheMode: "disabled",
    transaction: async (_ctx, callback) =>
      callback({
        query: async (query) => {
          calls.push(query);
          if (query.name === "registration_allocation_machine_lock_v2" || query.name === "registration_allocation_terminal_collect_v1") return [{}];
          if (query.name === "registration_allocation_clock_v1") return [{ authority_now: new Date().toISOString() }];
          if (query.name === "registration_allocation_daemon_v2") return [{ status: "online", connection_epoch: 2 }];
          if (query.name === "registration_allocation_exact_v2") {
            return [{ state, daemon_id: "daemon", connection_epoch: 2, authorization_digest: binding.authorizationDigest, environment_version: 1, runtime_model: "model", generation: 1, allocation_id: "allocation", run_id: "run" }];
          }
          if (query.name === "registration_allocation_workspace_v2") return query.values[0] === "workspace" ? [{}] : [];
          if (query.name === "registration_allocation_continuation_host_v2") return [{ daemon_id: "daemon" }];
          if (query.name === "registration_allocation_continuation_environment_v1") return enabled ? [{}] : [];
          if (query.name === "registration_allocation_machine_retired_v1") return retired ? [{}] : [];
          throw new Error(`unexpected ${query.name}`);
        },
      }),
  };
  const repoReq = { ...base, instanceId: "instance", workspaceCwd: ".xmatrix/work", workspaceRepository: "owner/project", admission: { ...base.admission, resources }, claimedBinding: binding };
  for (const badRepo of [undefined, "other/project"]) {
    assert.equal((await (await authorizeRegistrationExecution({ ...repoReq, workspaceRepository: badRepo }, { directoryDatabase })).json()).code, "registration_repository_binding_mismatch");
  }
  assert.equal(await authorizeRegistrationExecution(repoReq, { directoryDatabase }), undefined);
  assert.ok(!calls.some((q) => q.name === "registration_allocation_workspace_v2"));

  const dirRes = { ...resources, workspaces: ["workspace"] };
  assert.equal(await authorizeRegistrationExecution({ ...repoReq, workspaceRepository: undefined, admission: { ...base.admission, resources: dirRes }, claimedBinding: { ...binding, resources: dirRes } }, { directoryDatabase }), undefined);
  assert.deepEqual(calls.find((q) => q.name === "registration_allocation_workspace_v2").values, ["workspace", "owner", "machine", ".xmatrix/work"]);

  assert.equal(await authorizeRegistrationExecution({ ...base, phase: "continuation", confirmedLease: undefined }, { directoryDatabase }), undefined);
  retired = true;
  assert.equal((await (await authorizeRegistrationExecution({ ...base, phase: "continuation" }, { directoryDatabase })).json()).code, "registration_machine_retired");
  retired = false;
  enabled = false;
  assert.equal((await (await authorizeRegistrationExecution({ ...base, phase: "continuation" }, { directoryDatabase })).json()).code, "registration_environment_disabled");
  enabled = true;
  state = "stopping";
  assert.equal((await (await authorizeRegistrationExecution({ ...base, phase: "continuation" }, { directoryDatabase })).json()).code, "allocation_not_admitted");

  const lease = { daemonId: "daemon", connectionEpoch: 2 };
  assert.deepEqual(
    [
      registrationExecutionPhase("starting", lease),
      registrationExecutionPhase("starting", undefined),
      registrationExecutionPhase("running", lease),
      registrationExecutionPhase("running", undefined),
    ],
    ["admission", "continuation", "continuation", "continuation"],
  );
});

test("revocation stop reconciliation: state machine, serialization, pass budget, parking, and sanitized error codes", async () => {
  function fixture() {
    const intent = {
      runId: "run", instanceId: "instance", controlId: "control", generation: 1, leaseOwner: "worker",
      channelId: "channel", hostId: "host", executionKey: "execution", allocationId: "allocation",
      key: { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" },
    };
    const events = [];
    const settlements = [];
    let released = false;
    let status = { status: "leased" };
    const repository = {
      prepare: async () => events.push("prepare"),
      claim: async (_ch, includeParked) => { events.push(`claim:${includeParked}`); return [intent]; },
      settle: async (i) => settlements.push(i),
      completeChanges: async () => events.push("ledger"),
    };
    const port = {
      release: async () => { events.push("release"); return { state: released ? "released" : "stopping" }; },
      issue: async () => { events.push("issue"); return {}; },
      status: async () => { events.push("status"); return status; },
      finalize: async () => events.push("finalize"),
    };
    return { intent, events, settlements, repository, port, run: (opts) => reconcileRegistrationStops(repository, port, "channel", opts), released: () => { released = true; }, status: (v) => { status = v; } };
  }

  // Offline / queued / leased remain pending; queued/leased park while offline keeps retrying.
  for (const mode of ["offline", "queued", "leased"]) {
    const f = fixture();
    if (mode === "offline") {
      f.status({ status: "missing" });
      f.port.issue = async () => { throw new ControlError("machine_offline", 503, "offline", true); };
    } else {
      f.status({ status: mode });
    }
    assert.equal(await f.run(), 1);
    assert.deepEqual([f.settlements[0].completed, f.settlements[0].replaceCommand, f.settlements[0].parked], [false, false, mode !== "offline"]);
    if (mode === "offline") assert.equal(f.settlements[0].errorCode, "registration_stop_deferred:machine_offline");
  }

  // Missing/expired/failed delivery rotates command without finalizing; released finalizes without issuing.
  for (const st of ["missing", "expired", "failed"]) {
    const f = fixture();
    f.status({ status: st });
    await f.run();
    assert.deepEqual([f.settlements[0].replaceCommand, f.settlements[0].completed, f.events.includes("finalize")], [true, false, false]);
  }
  const rel = fixture();
  rel.released();
  await rel.run({ includeParked: true });
  assert.deepEqual(rel.events, ["prepare", "claim:true", "release", "finalize", "ledger"]);
  assert.equal(rel.settlements[0].completed, true);

  // Completed delivery needs exact Run + Instance evidence AND global terminal release; failed finalize retries cleanly.
  for (const result of [
    { ok: false, runId: "run", instanceId: "instance" },
    { ok: true, runId: "successor", instanceId: "instance" },
    { ok: true, runId: "run", instanceId: "other" },
    { ok: true, runId: "run", instanceId: "instance" },
  ]) {
    const f = fixture();
    f.status({ status: "completed", result });
    await f.run();
    assert.equal(f.settlements[0].completed, false);
  }
  const done = fixture();
  done.port.issue = async () => { throw new Error("old issue replay expired"); };
  done.port.status = async () => { done.released(); return { status: "completed", result: { ok: true, runId: "run", instanceId: "instance" } }; };
  await done.run();
  assert.equal(done.settlements[0].completed, true);

  const retryFin = fixture();
  retryFin.released();
  retryFin.port.finalize = async () => { throw new Error("commit unknown"); };
  await retryFin.run();
  assert.equal(retryFin.settlements[0].completed, false);
  retryFin.port.finalize = async () => {};
  await retryFin.run();
  assert.equal(retryFin.settlements[1].completed, true);

  // Discovery error still drains claimed stops; unavailable status refuses issue; error codes sanitize free text.
  const disc = fixture();
  disc.released();
  disc.repository.prepare = async () => { throw new Error("discovery unavailable"); };
  await assert.rejects(disc.run, /discovery unavailable/u);
  assert.equal(disc.settlements[0].completed, true);
  assert.ok(!disc.events.includes("ledger"));

  const statusErr = fixture();
  statusErr.port.status = async () => { throw new ControlError("forbidden", 403, "refused"); };
  await statusErr.run();
  assert.ok(!statusErr.events.includes("issue"));

  const coded = fixture();
  coded.port.release = async () => { throw Object.assign(new Error("secret"), { code: "registration_not_found" }); };
  await coded.run();
  assert.equal(coded.settlements[0].errorCode, "registration_stop_deferred:registration_not_found");

  const prose = fixture();
  prose.port.release = async () => { throw new TypeError("cannot read properties of owner@example.com"); };
  await prose.run();
  assert.equal(prose.settlements[0].errorCode, "registration_stop_deferred:TypeError");

  // Serial execution (peak=1) and passMs timeout defers remaining intents untouched.
  const serial = fixture();
  const intents = ["a", "b", "c"].map((runId) => ({ ...serial.intent, runId }));
  serial.repository.claim = async () => intents;
  let active = 0;
  let peak = 0;
  serial.port.release = async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 10));
    active -= 1;
    return { state: "released" };
  };
  assert.equal(await serial.run(), 3);
  assert.equal(peak, 1);

  const slow = fixture();
  slow.repository.claim = async () => intents;
  let releases = 0;
  slow.port.release = async () => { releases += 1; await new Promise((r) => setTimeout(r, 25)); return { state: "stopping" }; };
  await slow.run({ passMs: 8 });
  assert.equal(releases, 1);
  assert.deepEqual(slow.settlements.map((s) => s.errorCode), intents.map(() => "registration_stop_deferred:registration_stop_timeout"));
});

test("stale-source launch dispatch retries surviving summons on live edits without duplicating or leaking removed summons", async (t) => {
  // 1) Top-level invocation_selection_stale retries against latest edited body with versioned commandId.
  const calls = [];
  const dispatched = [];
  const res = await dispatchRegistrationLaunchesAfterMessage(
    { env: {}, channelId: "ch", messageId: "m-live", body: "@machine:Laptop 去操作", actorUserId: "caller" },
    {
      launch: async (req) => {
        calls.push({ commandId: req.commandId, body: req.body, allowedSummonTexts: req.allowedSummonTexts });
        if (calls.length === 1) throw new ControlError("invocation_selection_stale", 409, "Invocation source has changed");
        return { selectionCount: 1, prepared: [{ launchId: "l-v2" }], rejected: [] };
      },
      readLatestMessage: async () => ({ body: "@machine:Laptop 去操作拿到吧", entityVersion: 2 }),
      dispatchPrepared: async ({ launchIds }) => { dispatched.push(...launchIds); },
      refreshQuota: async () => undefined,
    },
  );
  assert.deepEqual(calls, [
    { commandId: "registration-launch:m-live", body: "@machine:Laptop 去操作", allowedSummonTexts: undefined },
    { commandId: "registration-launch:m-live:v2", body: "@machine:Laptop 去操作拿到吧", allowedSummonTexts: ["@machine:Laptop"] },
  ]);
  assert.deepEqual(dispatched, ["l-v2"]);
  assert.deepEqual(res, { selectionCount: 1, prepared: [{ launchId: "l-v2" }], rejected: [] });

  // 2) Partial multi-summon mid-routing registration_source_changed retries only the stale summon.
  const partialCalls = [];
  const partialDispatched = [];
  const partial = await dispatchRegistrationLaunchesAfterMessage(
    { env: {}, channelId: "ch", messageId: "m-multi", body: "@codex @machine:Laptop 去操作", actorUserId: "caller" },
    {
      launch: async (req) => {
        partialCalls.push({ commandId: req.commandId, body: req.body, allowedSummonTexts: req.allowedSummonTexts });
        if (partialCalls.length === 1) {
          return {
            selectionCount: 2,
            prepared: [{ launchId: "l-codex" }],
            rejected: [{ selectionIndex: 1, code: "registration_source_changed", sourceMention: "@machine:Laptop" }],
          };
        }
        return { selectionCount: 2, prepared: [{ launchId: "l-laptop" }], rejected: [] };
      },
      readLatestMessage: async () => ({ body: "@codex @machine:Laptop 去操作拿到吧", entityVersion: 2 }),
      dispatchPrepared: async ({ launchIds }) => { partialDispatched.push(...launchIds); },
      refreshQuota: async () => undefined,
    },
  );
  assert.deepEqual(partialCalls, [
    { commandId: "registration-launch:m-multi", body: "@codex @machine:Laptop 去操作", allowedSummonTexts: undefined },
    { commandId: "registration-launch:m-multi:v2", body: "@codex @machine:Laptop 去操作拿到吧", allowedSummonTexts: ["@machine:Laptop"] },
  ]);
  assert.deepEqual(partialDispatched, ["l-codex", "l-laptop"]);
  assert.deepEqual(partial, { selectionCount: 2, prepared: [{ launchId: "l-codex" }, { launchId: "l-laptop" }], rejected: [] });

  // 3) Removing or replacing the summon stops silently with zero retries and zero rejections.
  for (const editedBody of ["算了不用了", "@machine:Workstation 去操作"]) {
    let attempts = 0;
    const silent = await dispatchRegistrationLaunchesAfterMessage(
      { env: {}, channelId: "ch", messageId: "m-removed", body: "@machine:Laptop 去操作", actorUserId: "caller" },
      {
        launch: async () => {
          attempts += 1;
          throw new ControlError("invocation_selection_stale", 409, "Invocation source has changed");
        },
        readLatestMessage: async () => ({ body: editedBody, entityVersion: 2 }),
        refreshQuota: async () => undefined,
      },
    );
    assert.equal(attempts, 1);
    assert.deepEqual(silent, { selectionCount: 0, prepared: [], rejected: [] });
  }

  // 4) Deleted/unchanged source fails closed by rethrowing invocation_selection_stale; retries stay bounded at 2.
  for (const latest of [null, { body: "@machine:Laptop 去操作", entityVersion: 1 }]) {
    await assert.rejects(
      dispatchRegistrationLaunchesAfterMessage(
        { env: {}, channelId: "ch", messageId: "m-fail", body: "@machine:Laptop 去操作", actorUserId: "caller" },
        {
          launch: async () => { throw new ControlError("invocation_selection_stale", 409, "Invocation source has changed"); },
          readLatestMessage: async () => latest,
        },
      ),
      (err) => err instanceof ControlError && err.code === "invocation_selection_stale",
    );
  }
  let version = 1;
  let boundedAttempts = 0;
  await assert.rejects(
    dispatchRegistrationLaunchesAfterMessage(
      { env: {}, channelId: "ch", messageId: "m-bound", body: "@machine:Laptop v1", actorUserId: "caller" },
      {
        launch: async () => {
          boundedAttempts += 1;
          throw new ControlError("invocation_selection_stale", 409, "Invocation source has changed");
        },
        readLatestMessage: async () => ({ body: `@machine:Laptop v${++version}`, entityVersion: version }),
      },
    ),
    (err) => err instanceof ControlError && err.code === "invocation_selection_stale",
  );
  assert.equal(boundedAttempts, 3);

  // 5) executeRegistrationLaunchDispatch does not persist routing rejections for stale-source codes.
  const recordedWrites = [];
  t.mock.method(PostgresRegistrationLaunchRepository.prototype, "dispatchFromMessage", async () => ({
    selectionCount: 1,
    prepared: [],
    rejected: [{ selectionIndex: 0, sourceMention: "@machine:Laptop", code: "invocation_selection_stale" }],
  }));
  const database = placedChannelDirectory((query) => {
    if (query.name === "runtime_replay_upsert_v1") {
      recordedWrites.push(query);
      return [];
    }
    return undefined;
  });
  const staleExec = await executeRegistrationLaunchDispatch({
    database, directory: database, commandId: "dispatch-stale", actorUserId: "caller",
    channelId: "channel", sourceMessageId: "message", body: "@machine:Laptop 去操作",
  });
  assert.equal(recordedWrites.length, 0);
  assert.equal(staleExec.rejected.length, 1);
  assert.equal(staleExec.rejected[0].code, "invocation_selection_stale");
});
