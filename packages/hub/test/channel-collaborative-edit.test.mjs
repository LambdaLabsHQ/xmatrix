import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";
import { addedSummonTexts, planDocumentWork } from "../src/channel-messages.ts";
import { postgresMessageMutation, postgresProductMessage } from "../src/postgres-message-authority.ts";
import { decodeRelayV2MessagePayloadBundle } from "../src/relay-v2-message-record.ts";
import { base64UrlDecodeBytes } from "../src/relay-v2-primitives.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { channelMessage, effectiveEditMentionScope, WORK_TARGET_INSTANCE_KEY } from "../src/runtime-transport/channel-message-frame.ts";
import {
  DEFAULT_SENT_AT,
  liveAgentPrincipal as liveAgent,
  makeEditDb,
  makeStoredBlock,
  SHARD_ENV,
} from "./support/message-authority-harness.mjs";
import { forAll } from "./support/property.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";

const SCOPE = { spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } };
const DANIEL = { kind: "user", userId: "user-daniel", label: "Daniel", email: "daniel@example.test" };
const editPlan = (edited, instances, opts = {}) =>
  planDocumentWork(effectiveEditMentionScope(edited, opts.previousBody), instances, {
    body: edited.body, explicitOnly: opts.hasNewInstanceSummon, excludeInstanceId: opts.excludeInstanceId,
  });
const mutate = (db, kind, input, env = SHARD_ENV) =>
  postgresMessageMutation(env, kind, { channelId: "ch-1", ...input }, { ...SCOPE, database: db });

test("Human and Agent collaborative edit/delete/recall/attachment mutations preserve author, audit revisions, and fail closed on non-prose blocks", async () => {
  // 1) Human co-edits Agent prose block -> preserves Agent from, stamps editedBy, forces block_revisions; self-edit clears editedBy.
  const row = await makeStoredBlock({ body: "Updated text", appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "inst-1" } });
  const { db, getRow, blockRevisionQueries } = makeEditDb(row);
  const res = await mutate(db, "edit-message", {
    commandId: "cmd-1", messageId: row.message_id, expectedEntityVersion: 1,
    body: "Updated collaboratively by Daniel", actorSnapshot: DANIEL, principal: { kind: "user", id: "user-daniel" },
  });
  assert.deepEqual([res.from.kind, res.from.agentName, res.from.instanceId, res.entityVersion], ["agent", "claude", "inst-1", 2]);
  assert.deepEqual(res.editedBy, DANIEL);
  assert.ok(blockRevisionQueries.length > 0);
  const updated = getRow();
  const decoded = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(updated.payload_bundle_base64));
  assert.deepEqual([decoded.body, decoded.residual?.appMetadata?.[WORK_TARGET_INSTANCE_KEY]], ["Updated collaboratively by Daniel", "inst-1"]);
  const projected = postgresProductMessage({
    messageId: updated.message_id, channelId: updated.channel_id, sequence: updated.timeline_sequence,
    senderKind: updated.author_kind, senderId: updated.author_id, messageKind: updated.message_kind,
    sentAt: updated.sent_at, editedAt: updated.edited_at, payloadBundleBase64: updated.payload_bundle_base64,
    reactions: [], annotations: [], attachments: [],
  });
  assert.deepEqual([projected.from.kind, projected.editedBy, projected.editStart, channelMessage(res.editedMessage)?.editStart], ["agent", DANIEL, 8, 8]);

  const selfRes = await mutate(db, "edit-message", {
    commandId: "cmd-2", messageId: row.message_id, expectedEntityVersion: 2,
    body: "Agent refined it again", principal: liveAgent("agent:owner-1:claude"),
  });
  assert.deepEqual([selfRes.editedBy, selfRes.editRouting.hasExact], [undefined, false]);

  const firstAuthors = [{ kind: "user", userId: DANIEL.userId, label: DANIEL.label }];
  assert.deepEqual(projected.paragraphCoauthors, firstAuthors);
  assert.deepEqual(channelMessage(res.editedMessage)?.paragraphCoauthors, firstAuthors);
  assert.deepEqual(selfRes.paragraphCoauthors, firstAuthors);
  const bob = { kind: "user", userId: "user-bob", label: "Bob" };
  const next = await mutate(db, "edit-message", {
    commandId: "cmd-3", messageId: row.message_id, expectedEntityVersion: 3,
    body: "Bob extended it", principal: { kind: "user", id: bob.userId }, actorSnapshot: bob,
  });
  assert.deepEqual(next.paragraphCoauthors, [...firstAuthors, bob]);
  assert.deepEqual(next.editedBy, bob);

  const ada = { kind: "user", userId: "u-ada", label: "Ada" };
  const lei = { kind: "user", userId: "u-lei", label: "Lei" };
  const concurrent = await mutate(db, "edit-message", {
    commandId: "cmd-4", messageId: row.message_id, expectedEntityVersion: 4,
    body: "Ada and Lei in one save", principal: { kind: "user", id: lei.userId }, actorSnapshot: lei,
    skipYjsSync: true, liveAuthors: [ada, lei],
  });
  assert.deepEqual(concurrent.paragraphCoauthors, [...firstAuthors, bob, ada, lei]);
  assert.deepEqual(concurrent.editedBy, lei);

  // 2) Agent co-edits Human block, deletes peer Agent block, recalls Human block; Human attaches to Agent block.
  const agentSnap = { identityId: "agent:owner-1:antigravity", kind: "agent", label: "antigravity", agentName: "antigravity", userId: "user-daniel", instanceId: "ch-1:6" };
  const humanRow = await makeStoredBlock({ messageId: "m-h1", authorKind: "user", authorId: "user-daniel", body: "Draft", senderSnapshot: { kind: "user", userId: "user-daniel", label: "Daniel" } });
  const hEdit = makeEditDb(humanRow);
  const coEdited = await mutate(hEdit.db, "edit-message", { commandId: "c-h", messageId: "m-h1", expectedEntityVersion: 1, body: "Crystallized", actorSnapshot: agentSnap, principal: liveAgent("agent:owner-1:antigravity") });
  assert.deepEqual([coEdited.from.kind, coEdited.editedBy, hEdit.mutations.at(-1).wakeBody, hEdit.getRow().entity_version], ["user", agentSnap, "Crystallized", 2]);
  assert.ok(hEdit.blockRevisionQueries.length > 0);

  for (const [kind, field, authorKind, authorId] of [
    ["delete-message", "deleted_at", "agent", "agent:owner-1:codex"],
    ["recall-message", "recalled_at", "user", "user-daniel"],
  ]) {
    const r = await makeStoredBlock({ messageId: `m-${kind}`, authorKind, authorId, body: "Obsolete" });
    const ctx = makeEditDb(r);
    const out = await mutate(ctx.db, kind, { commandId: `c-${kind}`, messageId: r.message_id, expectedEntityVersion: 1, principal: liveAgent("agent:owner-1:antigravity") });
    assert.ok(out.entityVersion === 2 && ctx.getRow()[field] && ctx.blockRevisionQueries.length > 0, kind);
  }

  const attRow = await makeStoredBlock({ messageId: "m-att", body: "Agent prose" });
  const attCtx = makeEditDb(attRow);
  const attRes = await mutate(attCtx.db, "message-attachment", {
    commandId: "c-att", messageId: "m-att", expectedEntityVersion: 1, actorUserId: "user-daniel", principal: { kind: "user", id: "user-daniel" },
    sealedAttachments: [{ id: "att-1", name: "s.png", mimeType: "image/png", size: 1234, contentHash: "a".repeat(64), objectKey: "private-r2/test/att-1" }],
  });
  assert.deepEqual([attRes.attachments?.length, attRes.attachments?.[0]?.id, attCtx.getRow().entity_version], [1, "att-1", 2]);

  // 3) Non-prose & streaming blocks fail closed (409) for both Humans and Agents.
  const nonEditableCases = [
    [{ authorKind: "system", authorId: "system:xmatrix" }, "message_not_editable"],
    [{ authorKind: "app", authorId: "app:github" }, "message_not_editable"],
    [{ messageKind: "xmatrix.activity" }, "message_not_editable"],
    [{ appMetadata: { xmatrixProvenance: "system_fact" } }, "message_not_editable"],
    [{ appMetadata: { xmatrixEventCard: { title: "Alert" } } }, "message_not_editable"],
    [{ appMetadata: { xmatrixSettingsRequest: { id: "s1" } } }, "message_not_editable"],
    [{ appMetadata: { questionnaire: { questions: [] } } }, "message_not_editable"],
    [{ messageId: "thread-root:m-1" }, "message_not_editable"],
    [{ messageId: "norn-ask:req-1" }, "message_not_editable"],
    [{ appMetadata: { xmatrixStreaming: true } }, "block_streaming"],
  ];
  for (const [opts, code] of nonEditableCases) {
    for (const [kind, principal, isAdmin] of [
      ["edit-message", { kind: "user", id: "user-daniel" }, true],
      ["edit-message", liveAgent("agent:owner-1:antigravity"), false],
      ["delete-message", liveAgent("agent:owner-1:antigravity"), false],
    ]) {
      const r = await makeStoredBlock(opts);
      const { db: d } = makeEditDb(r, { isAdmin });
      await assert.rejects(
        () => mutate(d, kind, { commandId: `rej-${kind}-${code}`, messageId: r.message_id, expectedEntityVersion: 1, body: "x", principal }),
        (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === code,
      );
    }
  }
  const sysRow = await makeStoredBlock({ authorKind: "system", authorId: "system", body: "Sys" });
  await assert.rejects(
    () => mutate(makeEditDb(sysRow).db, "message-attachment", {
      commandId: "c-sys-att", messageId: sysRow.message_id, expectedEntityVersion: 1, actorUserId: "user-daniel", principal: { kind: "user", id: "user-daniel" },
      sealedAttachments: [{ id: "att-2", name: "b.png", mimeType: "image/png", size: 1, contentHash: "b".repeat(64), objectKey: "k" }],
    }),
    (e) => e?.status === 409 && e?.code === "message_not_editable",
  );

  // 4) Card deletion stays admin-only; runtime-failure notice dismissal allowed for human member only (not edit, not agent, not secret-request).
  const cardRow = await makeStoredBlock({ appMetadata: { xmatrixEventCard: { title: "Alert" } } });
  await assert.rejects(
    () => mutate(makeEditDb(cardRow, { isAdmin: false }).db, "delete-message", { commandId: "c-f", messageId: cardRow.message_id, expectedEntityVersion: 1, principal: { kind: "user", id: "u-m" } }),
    (e) => e instanceof MessageAuthorityError && e.status === 403 && e.code === "forbidden",
  );
  const adminCard = makeEditDb(cardRow, { isAdmin: true });
  assert.equal((await mutate(adminCard.db, "delete-message", { commandId: "c-a", messageId: cardRow.message_id, expectedEntityVersion: 1, principal: { kind: "user", id: "u-a" } })).entityVersion, 2);
  assert.ok(adminCard.getRow().deleted_at);

  const failRow = await makeStoredBlock({
    messageId: "notice-q-1", authorKind: "system", authorId: "system:xmatrix", messageKind: "xmatrix.system.runtime-failure",
    body: "Usage limit", senderSnapshot: { kind: "system", id: "system:xmatrix", label: "xMatrix" },
    appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: "a".repeat(64) },
  });
  const delFail = makeEditDb(failRow, { isAdmin: false });
  const dismissed = await mutate(delFail.db, "delete-message", { commandId: "d-1", messageId: "notice-q-1", principal: { kind: "user", id: "user-member" } });
  assert.ok(dismissed.deletedAt && delFail.blockRevisionQueries.length > 0);
  await assert.rejects(() => mutate(makeEditDb(failRow).db, "edit-message", { commandId: "d-2", messageId: "notice-q-1", body: "x", principal: { kind: "user", id: "user-member" } }), (e) => e.code === "message_not_editable");
  await assert.rejects(() => mutate(makeEditDb(failRow).db, "delete-message", { commandId: "d-3", messageId: "notice-q-1", principal: liveAgent("agent-1") }), (e) => e.code === "message_not_editable");
  const secretRow = await makeStoredBlock({ messageId: "notice-s-1", authorKind: "system", authorId: "system:xmatrix", messageKind: "xmatrix.system.secret-request", body: "Add key", appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true } });
  await assert.rejects(() => mutate(makeEditDb(secretRow).db, "delete-message", { commandId: "d-4", messageId: "notice-s-1", principal: { kind: "user", id: "user-member" } }), (e) => e.code === "message_not_editable");
});

test("transport wake separation, edit target/resting-wake matrix, addedSummonTexts, and previousBody contract", async () => {
  const transport = new AgentInstanceRuntimeTransport({ async authenticate() { throw new Error("unused"); }, async execute() { return { frames: [] }; }, async disconnected() {} });
  const mkSock = (name, num) => new AttachedSocket(agentInstanceAttachment({
    principal: { ownerUserId: "owner-1", agentName: name, agentId: `agent:owner-1:${name}`, spaceId: "sp-1", channelId: "ch-1", runId: `run-${num}`, executionKey: `exec-${num}`, machineId: "m-1" },
    run: { channelId: "ch-1", instanceId: `inst-${num}`, channelInstanceId: String(num), status: "running", instanceStatus: "idle" },
  }));
  const [sock1, sock2] = [mkSock("claude", 1), mkSock("codex", 2)];
  assert.deepEqual([transport.rehydrate(sock1, sock1.deserializeAttachment()), transport.rehydrate(sock2, sock2.deserializeAttachment())], [true, true]);
  const calls = [];
  assert.ok(recordingRuntimeNamespace(calls, async (_n, r) => Response.json({ agent: transport.deliverChannelMessage(await r.json()) })));

  const basePayload = { channelId: "ch-1", messageId: "msg-1", sequence: 4, entityVersion: 2, body: "Edited", sentAt: DEFAULT_SENT_AT, editedAt: DEFAULT_SENT_AT, from: { kind: "agent", agentName: "claude", instanceId: "inst-1", label: "claude:1" }, deliveryKind: "update" };
  const passive = transport.deliverChannelMessage({ ...basePayload, reportLiveDeliveryInventory: true });
  assert.deepEqual([passive.wokenInstanceIds, (passive.connectedInstances ?? []).map((e) => e.instanceId).sort()], [undefined, ["inst-1", "inst-2"]]);
  assert.deepEqual([sock1.sent.filter((f) => f.type === "channel_message_updated").length, sock1.sent.filter((f) => f.type === "channel_message_received").length, sock2.sent.filter((f) => f.type === "channel_message_received").length], [1, 0, 0]);

  const directed = transport.deliverChannelMessage({ ...basePayload, body: "@codex:2 take over", wakeSubscriberInstanceIds: ["inst-2"], reportLiveDeliveryInventory: true });
  assert.deepEqual([directed.wokenInstanceIds, sock1.sent.filter((f) => f.type === "channel_message_received").length, sock2.sent.filter((f) => f.type === "channel_message_received").length], [["inst-2"], 0, 1]);

  const [b1, b2] = [sock1.sent.length, sock2.sent.length];
  const targetedOnly = transport.deliverChannelMessage({ channelId: "ch-1", messageId: "m-e", sequence: 9, entityVersion: 2, body: "Fallback", sentAt: DEFAULT_SENT_AT, from: { kind: "user", userId: "u-d", label: "Daniel" }, wakeSubscriberInstanceIds: ["inst-2"], wakeOnlyTargetedSubscribers: true, reportLiveDeliveryInventory: true });
  assert.deepEqual([targetedOnly.wokenInstanceIds, sock1.sent.length, sock2.sent.length, sock2.sent.at(-1).type], [["inst-2"], b1, b2 + 1, "channel_message_received"]);

  const instances = [
    { id: "inst-1", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "idle", lastSeenAt: "2026-12-02T21:40:00.000Z" },
    { id: "inst-2", agentName: "codex", channelInstanceId: "2", label: "codex:2", status: "online", lastSeenAt: "2026-12-02T21:10:00.000Z" },
    { id: "inst-3", agentName: "gemini", channelInstanceId: "3", label: "gemini:3", status: "offline", lastSeenAt: "2026-12-02T20:00:00.000Z" },
    { id: "inst-4", agentName: "antigravity", channelInstanceId: "4", label: "antigravity:4", status: "busy", lastSeenAt: "2026-12-02T20:05:00.000Z" },
  ];
  const allLive = ["inst-1", "inst-2", "inst-4"];
  const userFrom = { kind: "user", userId: "user-daniel" };
  const agentFrom = { kind: "agent", instanceId: "inst-1" };
  const liveTable = [
    [{ body: "Check @codex:2", from: agentFrom }, instances, {}, ["inst-2"]],
    [{ body: "No mention", from: agentFrom }, instances, {}, allLive],
    [{ body: "Human tweak", from: userFrom }, instances, {}, allLive],
    [{ body: "All busy", from: userFrom }, [{ id: "b1", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "busy" }, { id: "b2", agentName: "codex", channelInstanceId: "2", label: "codex:2", status: "busy" }], {}, ["b1", "b2"]],
    [{ body: "Unreachable", from: userFrom }, [{ id: "u1", agentName: "claude", channelInstanceId: "1", status: "idle", offlineReason: "machine_offline" }, { id: "l1", agentName: "codex", channelInstanceId: "2", status: "idle" }], {}, ["l1"]],
    [{ body: "Offline @gemini:3", from: userFrom }, instances, {}, []],
    [{ body: "Unknown @ghost:99", from: userFrom }, instances, {}, []],
    [{ body: "@all review", from: userFrom }, instances, {}, allLive],
    [{ body: "Offline author", from: { kind: "agent", instanceId: "inst-3", agentName: "gemini", label: "gemini:3" } }, instances, {}, allLive],
    [{ body: "Blank meta", from: { kind: "agent", agentId: "a", label: "", agentName: "" } }, instances, {}, allLive],
    [{ body: "System block", from: { kind: "system", label: "xMatrix" } }, instances, {}, allLive],
    [{ body: "Launch @antigravity machine:m1", from: userFrom }, instances, { hasNewInstanceSummon: true }, []],
    [{ body: "@codex:2 launch @antigravity", from: userFrom }, instances, { hasNewInstanceSummon: true }, ["inst-2"]],
    [{ body: "Updated\n\n等 @claude:1 收尾", from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" } }, instances, { previousBody: "Old\n\n等 @claude:1 收尾" }, allLive],
    [{ body: "Clarified\n\nOld @gemini:3", from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" } }, instances, { previousBody: "Old @gemini:3" }, allLive],
    [{ body: "Follow-up @antigravity:4\n\n等 @claude:1 收尾", from: { kind: "agent", instanceId: "inst-4", agentName: "antigravity", label: "antigravity:4" } }, instances, { previousBody: "等 @claude:1 收尾" }, ["inst-4"]],
    [{ body: "Refined @antigravity:4", from: userFrom }, instances, { previousBody: "Initial @antigravity:4" }, ["inst-4"]],
    [{ body: "Old @claude:1 and new @antigravity:4", from: userFrom }, instances, { previousBody: "Old @claude:1" }, ["inst-4"]],
    [{ body: "Updated @all", from: { kind: "agent", instanceId: "inst-4" }, editedBy: { kind: "agent", instanceId: "inst-4" } }, instances, { previousBody: "Old", excludeInstanceId: "inst-4" }, ["inst-1", "inst-2"]],
  ];
  for (const [edited, insts, opts, want] of liveTable) assert.deepEqual(editPlan(edited, insts, opts).liveIds, want, edited.body);

  assert.deepEqual(addedSummonTexts("Draft", "Draft @antigravity"), ["@antigravity"]);
  assert.deepEqual(addedSummonTexts("@codex fix", "@codex fix\n\n@antigravity machine:m1 model:m2 check"), ["@antigravity machine:m1 model:m2"]);
  assert.deepEqual(addedSummonTexts("Already @antigravity", "Already @antigravity tweaked"), []);
  assert.deepEqual(addedSummonTexts("Normal", "Code `@antigravity`\n> @claude"), []);

  const resting = [
    { id: "r1", agentName: "claude", channelInstanceId: "1", label: "claude:1", status: "offline", rest: "sleeping" },
    { id: "r2", agentName: "antigravity", channelInstanceId: "2", label: "antigravity:2", status: "offline", rest: "sleeping" },
    { id: "r3", agentName: "gemini", channelInstanceId: "3", label: "gemini:3", status: "offline", rest: "wake_failed" },
  ];
  const mixed = [{ id: "live-2", agentName: "grok", channelInstanceId: "2", label: "grok:2", status: "idle" }, ...resting];
  const restingTable = [
    [{ body: "Check latest", from: { kind: "agent", instanceId: "r2" } }, resting, {}, { mode: "all" }],
    [{ body: "Check @claude:1", from: { kind: "agent", instanceId: "r2" } }, resting, {}, { mode: "targets", instanceIds: ["r1"] }],
    [{ body: "@all pick up", from: userFrom }, resting, {}, { mode: "all" }],
    [{ body: "Follow-up", from: { kind: "agent", instanceId: "live-2" } }, mixed, {}, { mode: "all" }],
    [{ body: "Hey @claude:1", from: userFrom }, mixed, {}, { mode: "targets", instanceIds: ["r1"] }],
    [{ body: "Hey @grok:2", from: userFrom }, mixed, {}, { mode: "none" }],
    [{ body: "Launch @codex", from: userFrom }, resting, { hasNewInstanceSummon: true }, { mode: "none" }],
    [{ body: "@claude:1 launch @codex", from: userFrom }, resting, { hasNewInstanceSummon: true }, { mode: "targets", instanceIds: ["r1"] }],
    [{ body: "/kill all", from: userFrom }, resting, {}, { mode: "none" }],
    [{ body: "@claude:1:reborn", from: userFrom }, resting, {}, { mode: "none" }],
    [{ body: "New q\n\nOld @claude:1", from: { kind: "agent", instanceId: "r2" } }, resting, { previousBody: "Old @claude:1" }, { mode: "all" }],
  ];
  for (const [edited, insts, opts, want] of restingTable) assert.deepEqual(editPlan(edited, insts, opts).resting, want, edited.body);

  assert.equal(channelMessage({ channelId: "ch-1", messageId: "m1", sequence: 1, sentAt: DEFAULT_SENT_AT, editedAt: DEFAULT_SENT_AT, from: userFrom, body: "New", previousBody: "Old" })?.previousBody, "Old");
  assert.equal(channelMessage({ channelId: "ch-1", messageId: "m1", sequence: 1, sentAt: DEFAULT_SENT_AT, editedAt: DEFAULT_SENT_AT, from: userFrom, body: "Same", previousBody: "Same" })?.previousBody, undefined);
});

test("Property: planDocumentWork never wakes excluded self or offline instances and respects explicit @name:N targeting", async () => {
  await forAll(0x701e5eed, 25, (rng) => {
    const names = ["claude", "codex", "gemini", "antigravity"];
    const insts = names.map((name, i) => ({
      id: `inst-${i + 1}`,
      agentName: name,
      channelInstanceId: String(i + 1),
      label: `${name}:${i + 1}`,
      status: rng.pick(["idle", "online", "busy", "offline"]),
      ...(rng.bool(0.3) ? { rest: "sleeping" } : {}),
    }));
    const selfId = rng.pick(insts).id;
    const targetIdx = rng.int(0, insts.length - 1);
    const body = rng.bool() ? `Please check @${insts[targetIdx].label}` : `Plain update ${rng.text(4)}`;
    const plan = editPlan({ body, from: { kind: "user", userId: "u-1" } }, insts, { excludeInstanceId: selfId });
    assert.equal(plan.liveIds.includes(selfId), false);
    for (const id of plan.liveIds) {
      const found = insts.find((x) => x.id === id);
      assert.ok(found && found.status !== "offline");
    }
  });
});

test("edit-message 3-way merge, strict CAS 409, single-tx liveRouting, attachment UUID canonicalization, wake scope, and voice checkpoints", async () => {
  // 1) Concurrent version bump retry + 3-way merge + stale baseBody convergence + strict CAS 409.
  const row = await makeStoredBlock({ body: "Line 1 original\n\nLine 2 original" });
  const agentRow = await makeStoredBlock({ messageId: row.message_id, body: "Line 1 original\n\nLine 2 refined by Agent" });
  let locks = 0;
  const { db } = makeEditDb(row, { onBeforeLock: (cur) => (++locks === 1 ? { ...agentRow, entity_version: 2 } : cur) });
  const runEdit = (input, targetDb = db, messageId = row.message_id) =>
    mutate(targetDb, "edit-message", { messageId, actorSnapshot: DANIEL, principal: { kind: "user", id: "user-daniel" }, ...input });

  const merged = await runEdit({ commandId: "m-1", body: "Line 1 edited by Daniel\n\nLine 2 original" });
  assert.deepEqual([locks, merged.entityVersion, merged.editedMessage.body], [2, 3, "Line 1 edited by Daniel\n\nLine 2 refined by Agent"]);
  const overlap = await runEdit({ commandId: "m-2", baseBody: "Line 1 edited by Daniel\n\nLine 2 original", body: "Line 1 edited by Daniel\n\nLine 2 rewritten" });
  assert.deepEqual([overlap.editedMessage.body, overlap.editedMessage.body.includes("Concurrent edit")], ["Line 1 edited by Daniel\n\nLine 2 rewritten", false]);
  await runEdit({ commandId: "m-3", body: "当前 web/hub" });
  const cont = await runEdit({ commandId: "m-4", baseBody: "当前", body: "当前 web/hub 加载慢 @antigravity machine:dev-box" });
  assert.equal(cont.editedMessage.body.includes("Concurrent edit"), false);
  await assert.rejects(() => runEdit({ commandId: "m-cas", expectedEntityVersion: 1, body: "fail" }), (e) => e instanceof MessageAuthorityError && e.code === "message_version_conflict" && e.status === 409);

  // Same-person & cross-author stale baseBody convergence without conflict markers.
  const ownRow = await makeStoredBlock({ messageId: "m-own", authorKind: "user", authorId: "user-daniel", body: "怎么还会有冲突呢？那正确的东西就是不会有任何处理。", senderSnapshot: DANIEL });
  const { db: ownDb } = makeEditDb(ownRow);
  const corr = "怎么还会有冲突呢？那正确的东西就是不会有任何冲突";
  assert.equal((await runEdit({ commandId: "o-1", baseBody: "怎么还会有冲突呢？", body: corr }, ownDb, "m-own")).editedMessage.body, corr);
  const coRow = await makeStoredBlock({ messageId: "m-co", body: "旧结论段落\n\n优化缓存方案" });
  const { db: coDb } = makeEditDb(coRow);
  await runEdit({ commandId: "co-1", baseBody: "旧结论段落\n\n优化缓存方案", body: "旧结论补充\n\n优化缓存降低成本" }, coDb, "m-co");
  const co2 = await runEdit({ commandId: "co-2", baseBody: "旧结论段落\n\n优化缓存方案", body: "优化缓存提高利润" }, coDb, "m-co");
  assert.ok(!co2.editedMessage.body.includes("Concurrent edit") && co2.editedMessage.body.includes("提高利润"));

  // 2) Single-tx liveRouting + openQuestionsByInstance.
  const rtRow = await makeStoredBlock({ authorKind: "user", authorId: "user-daniel", body: "Before", senderSnapshot: DANIEL });
  const queries = [];
  const rtBase = makeEditDb(rtRow, {
    extraQuery: (spec) => {
      queries.push(spec.name);
      if (spec.name === "message_live_routing_v1") {
        return [{ recipient_count: "2", recipient_user_ids: ["user-daniel", "user-peer"], instance_owner_user_ids: ["user-daniel"], attention_summaries: [], open_questions: [{ request_ref: "q-42", asker_instance_id: "ch-1:1", text: "Ship?" }] }];
      }
      return undefined;
    },
  });
  const rtRes = await runEdit({ commandId: "rt-1", expectedEntityVersion: 1, body: "After" }, rtBase.db, rtRow.message_id);
  assert.deepEqual(rtRes.liveRouting, { recipientUserIds: ["user-daniel", "user-peer"], recipientNotifications: [], instanceOwnerUserIds: ["user-daniel"], openQuestionsByInstance: { "ch-1:1": [{ requestRef: "q-42", text: "Ship?" }] } });
  assert.deepEqual([queries.filter((q) => q === "message_live_routing_v1").length, queries.includes("norn_open_question_cards_by_asker_v1")], [1, false]);

  // 3) Attachment UUID canonicalization.
  const uuid = "869b08e2-87b2-408e-a70b-5396cfe21b0e";
  const aRow = await makeStoredBlock({ messageId: "m-att-m", body: `Done.\n\n![img.png](attachment:${uuid})`, appMetadata: { xmatrixLastEditedBy: DANIEL } });
  aRow.attachments_json = [{ id: uuid, name: "img.png", mimeType: "image/png", size: 100, mediaId: "med-1" }];
  const aRes = await runEdit({ commandId: "am-1", baseBody: "Done.", body: "Done.\n\n![img.png](attachment:1)" }, makeEditDb(aRow).db, "m-att-m");
  assert.deepEqual([aRes.editedMessage.body, aRes.attachments?.length, aRes.attachments?.[0]?.id], ["Done.\n\n![img.png](attachment:1)", 1, uuid]);

  // 4) Delivery scope recorded even with legacy notifyAgents:false; duplicate settle silent; voice checkpoints stay silent until manual edit.
  const wRow = await makeStoredBlock({ body: "Baseline" });
  const wCtx = makeEditDb(wRow);
  const wEdit = async (body, extra = {}) => {
    const v = wCtx.mutations.length + 1;
    const r = await mutate(wCtx.db, "edit-message", { commandId: `w-${v}`, messageId: wRow.message_id, expectedEntityVersion: v, body, actorSnapshot: DANIEL, principal: { kind: "user", id: "user-daniel" }, ...extra }, { ...SHARD_ENV, JEV_AI_GATEWAY_API_KEY: "k" });
    return { ...wCtx.mutations.at(-1), msg: r.editedMessage };
  };
  const w1 = await wEdit("Baseline+", { notifyAgents: false });
  assert.deepEqual([w1.wakeBody, w1.msg.previousBody, w1.wakeMentionScope, Object.hasOwn(w1, "notifyAgents")], ["Baseline+", "Baseline", "", false]);
  assert.equal((await wEdit("Baseline+", { notifyAgents: true })).wakeMentionScope, null);
  assert.equal((await wEdit("Baseline+。")).wakeBody, "Baseline+。");
  assert.equal((await wEdit("@antigravity:1 review")).wakeMentionScope, "@antigravity:1");
  assert.equal((await wEdit("@codex review")).wakeMentionScope, "");

  const vOrig = "**Voice transcript**\n\n- **You**: Hi";
  const vRow = await makeStoredBlock({ body: vOrig, authorKind: "user", authorId: "user-daniel", senderSnapshot: DANIEL });
  const vCtx = makeEditDb(vRow);
  const vWrite = (v, opts) => mutate(vCtx.db, "edit-message", { commandId: `v-${v}`, messageId: vRow.message_id, expectedEntityVersion: v, principal: { kind: "user", id: "user-daniel" }, ...opts });
  const cp = `${vOrig}\n- **Voice**: @codex`;
  await vWrite(1, { baseBody: vOrig, voiceTranscript: cp });
  assert.equal(vCtx.mutations.at(-1).wakeMentionScope, null);
  await vWrite(2, { baseBody: cp, voiceTranscript: cp, fold: { defaultCollapsed: true, summary: "Hi", kind: "voice" } });
  assert.equal(vCtx.mutations.at(-1).wakeMentionScope, null);
  await vWrite(3, { baseBody: cp, body: `${cp}!` });
  assert.equal(vCtx.mutations.at(-1).wakeBody, `${cp}!`);
  await assert.rejects(() => vWrite(4, { baseBody: `${cp}!`, voiceTranscript: "ordinary" }), { status: 409 });
});
