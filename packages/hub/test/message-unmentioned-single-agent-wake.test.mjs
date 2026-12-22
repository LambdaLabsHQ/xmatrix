import assert from "node:assert/strict";
import test from "node:test";
import { cellWithAgents } from "./support/live-agent-cell.mjs";
import { AgentChannelHistory } from "../src/runtime-transport/agent-channel-history.ts";
import {
  agentChannelMessageDeliveryIntent,
  agentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt,
  channelMessage,
  shouldResolveDefaultWorkTarget,
  stripCallerWorkTargetMetadata,
  WORK_TARGET_ALL_LIVE,
  WORK_TARGET_INSTANCE_KEY,
  WORK_TARGET_NONE,
} from "../src/runtime-transport/channel-message-frame.ts";
import { deliverTargetedAgentWorkMessage, publishChannelLiveDelivery } from "../src/channel-messages.ts";
import { dispatchProductMessagePostCommit, dispatchRestingInstanceWake } from "../src/product-message-post-commit.ts";
import { matchMessageSearchCandidate, postgresMessageAppend, postgresMessageMutation } from "../src/postgres-message-authority.ts";
import { messageReceiptSelection } from "../src/message-receipt-selection.ts";
import { decodeRelayV2MessagePayloadBundle } from "../src/relay-v2-message-record.ts";
import { base64UrlDecodeBytes } from "../src/relay-v2-primitives.ts";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { activePlacementRow, sessionAuthorityDatabase } from "./support/postgres-database.mjs";
import { makeDirectoryRow, SHARD_ENV } from "./support/message-authority-harness.mjs";

const SENT_AT = "2026-12-02T04:30:00.000Z";
const HUMAN_FROM = { kind: "user", label: "Daniel", userId: "owner-1", email: "daniel@example.test" };

function cellWithAgent(ownerUserId, spec) {
  const { cell, sockets } = cellWithAgents(ownerUserId, [spec]);
  return { cell, socket: sockets.get(spec.instanceId) };
}

function publishToOwnerCells(env, instanceOwnerUserIds, payload, workTarget) {
  return publishChannelLiveDelivery(
    env, () => {}, "ch-1",
    { channelId: "ch-1", from: HUMAN_FROM, sentAt: SENT_AT, ...payload },
    undefined,
    { recipientUserIds: [], recipientNotifications: [], instanceOwnerUserIds, ...(workTarget ? { workTarget } : {}) },
  );
}

test("targeted work receipts, multi-owner single-instance wake, @all, all_live, and disconnected fallback wake", async () => {
  // Targeted delivery reports only the matching socket.
  const single = cellWithAgent("owner-1", { instanceId: "ch-1:3", agentId: "agent:o1:antigravity", agentName: "antigravity", channelInstanceId: "3" });
  const singleEnv = { RELAY_RUNTIME: recordingRuntimeNamespace([], (_, req) => single.cell.fetch(req)) };
  const deliver = (instanceId) => deliverTargetedAgentWorkMessage(singleEnv, {
    ownerUserId: "owner-1", channelId: "ch-1", messageId: "doc-comment:thread:2", sequence: 2,
    body: "@antigravity:3", instanceId, from: HUMAN_FROM, sentAt: SENT_AT,
  });
  assert.equal((await deliver("ch-1:3")).delivered, true);
  assert.equal((await deliver("ch-1:4")).delivered, false);
  assert.equal(single.socket.sent.length, 1);

  // Two owner cells: single target wakes only ch-1:1; @all strips forgery & wakes both; all_live wakes both.
  const o1 = cellWithAgent("owner-1", { instanceId: "ch-1:1", agentId: "agent:o1:claude", agentName: "claude", channelInstanceId: "1" });
  const o2 = cellWithAgent("owner-2", { instanceId: "ch-1:2", agentId: "agent:o2:codex", agentName: "codex", channelInstanceId: "2" });
  const cells = new Map([["user-owner-1", o1.cell], ["user-owner-2", o2.cell]]);
  const env = { RELAY_RUNTIME: recordingRuntimeNamespace([], (name, req) => cells.get(name).fetch(req)) };

  await publishToOwnerCells(env, ["owner-1", "owner-2"], {
    messageId: "msg-unmentioned-1", sequence: 10, body: "please review the latest commit",
    metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:2" },
  }, { mode: "live", targetInstanceId: "ch-1:1" });
  assert.equal(o1.socket.sent[0].deliveryIntent, undefined);
  assert.equal(o1.socket.sent[0].interruptRequested, true);
  assert.equal(o1.socket.sent[0].steerAllowed, true);
  assert.equal(o2.socket.sent[0].deliveryIntent, "context");
  assert.equal(o2.socket.sent[0].interruptRequested, undefined);

  for (const [msg, workTarget, expectedKey] of [
    [{ messageId: "msg-broadcast-1", sequence: 11, body: "@all sync up", metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:2" } }, undefined, undefined],
    [{ messageId: "msg-all-live-1", sequence: 12, body: "全唤醒啊" }, { mode: "all_live", targetInstanceId: null }, WORK_TARGET_ALL_LIVE],
  ]) {
    o1.socket.sent.length = 0; o2.socket.sent.length = 0;
    await publishToOwnerCells(env, ["owner-1", "owner-2"], msg, workTarget);
    for (const sock of [o1.socket, o2.socket]) {
      assert.equal(sock.sent[0].deliveryIntent, undefined);
      assert.equal(sock.sent[0].interruptRequested, true);
      assert.equal(sock.sent[0].message.metadata?.[WORK_TARGET_INSTANCE_KEY], expectedKey);
    }
  }

  // Disconnected DB workTarget falls back to waking the single idlest actually-connected live Agent; mode "none" never falls back.
  const stale = cellWithAgents("owner-1", []);
  const busyAndIdle = cellWithAgents("owner-2", [
    { instanceId: "ch-1:2", agentId: "agent:o2:busy", agentName: "codex", channelInstanceId: "2", status: "busy", lastSeenAt: "2026-12-02T23:00:00.000Z", connectedAt: "2026-12-02T22:00:00.000Z" },
    { instanceId: "ch-1:3", agentId: "agent:o2:idle-old", agentName: "grok", channelInstanceId: "3", status: "idle", lastSeenAt: "2026-12-02T23:10:00.000Z", connectedAt: "2026-12-02T22:10:00.000Z" },
  ]);
  const newerIdle = cellWithAgents("owner-3", [
    { instanceId: "ch-1:4", agentId: "agent:o3:idle-new", agentName: "claude", channelInstanceId: "4", status: "idle", lastSeenAt: "2026-12-02T23:40:00.000Z", connectedAt: "2026-12-02T22:40:00.000Z" },
  ]);
  const fbCells = new Map([["user-owner-1", stale.cell], ["user-owner-2", busyAndIdle.cell], ["user-owner-3", newerIdle.cell]]);
  const fbEnv = { RELAY_RUNTIME: recordingRuntimeNamespace([], (name, req) => fbCells.get(name).fetch(req)) };
  const [busySock, idlestSock, newerSock] = [busyAndIdle.sockets.get("ch-1:2"), busyAndIdle.sockets.get("ch-1:3"), newerIdle.sockets.get("ch-1:4")];

  await publishToOwnerCells(fbEnv, ["owner-1", "owner-2", "owner-3"],
    { messageId: "msg-stale-target-1", sequence: 30, body: "ensure at least one live idle agent gets this" },
    { mode: "live", targetInstanceId: "ch-1:1" });
  assert.equal(busySock.sent.length, 1); assert.equal(busySock.sent[0].deliveryIntent, "context");
  assert.equal(newerSock.sent.length, 1); assert.equal(newerSock.sent[0].deliveryIntent, "context");
  assert.equal(idlestSock.sent.length, 2);
  assert.equal(idlestSock.sent[0].deliveryIntent, "context");
  assert.equal(idlestSock.sent[1].deliveryIntent, undefined);
  assert.equal(idlestSock.sent[1].interruptRequested, true);
  assert.equal(idlestSock.sent[1].steerAllowed, true);
  assert.equal(idlestSock.sent[1].message.metadata?.[WORK_TARGET_INSTANCE_KEY], "ch-1:3");

  for (const s of [busySock, idlestSock, newerSock]) s.sent.length = 0;
  await publishToOwnerCells(fbEnv, ["owner-1", "owner-2", "owner-3"],
    { messageId: "msg-none-target-1", sequence: 31, body: "@daniel just letting you know" },
    { mode: "none", targetInstanceId: null });
  for (const s of [busySock, idlestSock, newerSock]) {
    assert.equal(s.sent.length, 1);
    assert.equal(s.sent[0].deliveryIntent, "context");
  }
});

test("workTarget verdict stays immutable across catch-up, resting wake, append/edit/metadata forgery stripping, and explicit mentions", async () => {
  // Reconnect catch-up preserves commit-time verdict.
  const history = new AgentChannelHistory({
    read: async () => ({
      messages: [{ channelId: "ch-1", messageId: "msg-15", sequence: 15, from: HUMAN_FROM, body: "take a look at this", sentAt: SENT_AT, metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:1" } }],
      headSequence: 15, ackedSequence: 14,
    }),
    serializeAgent: () => ({ id: "agent-1" }),
  });
  const makeSession = (instanceId, channelInstanceId) => ({
    principal: { kind: "agent", agentId: `agent:${instanceId}`, agentName: "claude", ownerUserId: "owner-1", channelId: "ch-1" },
    run: { runId: `${instanceId}#1`, instanceId, channelId: "ch-1", channelInstanceId },
  });
  const targetReplay = (await history.join(makeSession("ch-1:1", "1"), { type: "join_channel", channelId: "ch-1", historyLimit: 10 })).find((f) => f.type === "channel_history_replay");
  const peerReplay = (await history.join(makeSession("ch-1:2", "2"), { type: "join_channel", channelId: "ch-1", historyLimit: 10 })).find((f) => f.type === "channel_history_replay");
  assert.equal(targetReplay.deliveryIntent, undefined); assert.equal(targetReplay.interruptRequested, true);
  assert.equal(peerReplay.deliveryIntent, "context"); assert.equal(peerReplay.interruptRequested, false);

  // Resting wake forwards targetInstanceId and skips mode "live"/"none".
  const wakeCalls = [];
  await dispatchRestingInstanceWake(
    { env: {}, channelId: "ch-1", messageId: "m-1", body: "wake one", actorUserId: "owner-1", senderKind: "user", senderId: "owner-1", targetInstanceId: "ch-1:7" },
    async (_env, input) => { wakeCalls.push(input); },
  );
  assert.deepEqual(wakeCalls.map((w) => w.targetInstanceId), ["ch-1:7"]);
  for (const workTarget of [{ mode: "live", targetInstanceId: "ch-1:1" }, { mode: "none", targetInstanceId: null }]) {
    assert.deepEqual(await dispatchProductMessagePostCommit({
      env: {}, channelId: "ch-1", messageId: `m-${workTarget.mode}`, body: "ordinary text",
      actorUserId: "owner-1", senderKind: "agent", senderId: "ch-1:1", workTarget,
    }), { refusals: [] });
  }

  // Caller forgery stripped on append & metadata mutation; edit preserves commit-time verdict.
  assert.deepEqual(stripCallerWorkTargetMetadata({ [WORK_TARGET_INSTANCE_KEY]: "forged", keep: true }), { keep: true });
  let storedBundleBase64 = "";
  const makeDb = (workTargetRow) => sessionAuthorityDatabase((spec) => {
    if (spec.name === "space_placement_resolve_v1") return [activePlacementRow("shard-0", "sp-1")];
    if (spec.name?.startsWith("channel_space_directory_resolve_")) return [makeDirectoryRow({ channelId: "ch-1", spaceId: "sp-1" })];
    if (spec.name === "message_prepare_context_v9") return [{ sequence: 5, channel_authorized: true, sender_identity: { kind: "user", id: "owner-1", email: "d@example.test", displayName: "Daniel", avatarUrl: null, version: 1 } }];
    if (spec.name === "message_work_target_peer_v1") return workTargetRow;
    if (spec.name === "message_sequence_allocate_v1") return [{ allocated_sequence: 6 }];
    if (spec.name === "message_sequence_reservation_insert_v1") return [{ channel_id: "ch-1", sequence: 6, state: "reserved" }];
    if (spec.name === "message_append_preflight_v5") return [{ command_kind: null, request_digest: null, result_json: null, channel_id: "ch-1", channel_mode: "open", channel_metadata_json: {}, channel_authorized: true, duplicate_exists: false, reservation_channel_id: "ch-1", reservation_sequence: 6, reservation_state: "reserved", reservation_fact_digest: null }];
    if (spec.name === "message_append_commit_facts_v6") { storedBundleBase64 = spec.values[13]; return [{ search_rank: "pg:00000000000000000001", content_revision: 1, channel_id: "ch-1" }]; }
    if (spec.name?.startsWith("message_append_publish_")) return [{ accepted: true, channel_id: "ch-1", sequence_confirmed: true, result_json: { messageId: "m-forge", channelId: "ch-1", spaceId: "sp-1", sequence: 6, entityVersion: 1, committedAt: SENT_AT } }];
    if (spec.name === "message_live_routing_v1") return [{ recipient_count: 1, recipient_user_ids: ["owner-1"], instance_owner_user_ids: ["owner-1"], attention_summaries: [] }];
    if (spec.name === "channel_capability_read_v1" || spec.name === "channel_capability_check_v1" || spec.text?.includes("FROM data.channels")) return [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }];
    if (spec.name === "message_mutation_candidate_read_v1" || spec.name === "message_mutation_candidate_lock_v1") {
      return [{ message_id: "m-forge", channel_id: "ch-1", timeline_sequence: 6, entity_version: 1, author_kind: "user", author_id: "owner-1", message_kind: "xmatrix.message.text", sent_at: SENT_AT, created_at: SENT_AT, updated_at: SENT_AT, edited_at: null, recalled_at: null, deleted_at: null, codec_id: "relay-v2-message-bundle", payload_schema_version: 1, payload_kind: "hot-inline", field_presence_base64: "", record_encoded_bytes: 100, content_hash: "h", payload_bundle_base64: storedBundleBase64, body_hash: "h", sender_snapshot_digest: "s", record_digest: "r", reactions_json: [], annotations_json: [], attachments_json: [] }];
    }
    if (spec.name === "message_edit_update_v1") { storedBundleBase64 = spec.values[9]; return [{ message_id: "m-forge" }]; }
    return [];
  });
  const opts = (rows) => ({ database: makeDb(rows), spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } });
  const decodeMeta = () => decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(storedBundleBase64)).residual?.appMetadata;

  const appended = await postgresMessageAppend(SHARD_ENV, "ch-1", {
    commandId: "cmd-forge-1", messageId: "m-forge", body: "unmentioned human text",
    principal: { kind: "user", id: "owner-1" }, residual: { appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "forged-inst", note: "ok" } },
  }, opts([{ instance_id: "real-inst-1" }]));
  assert.deepEqual(appended.workTarget, { mode: "all_live", targetInstanceId: null });
  assert.deepEqual(decodeMeta(), { [WORK_TARGET_INSTANCE_KEY]: WORK_TARGET_ALL_LIVE, note: "ok" });

  await postgresMessageMutation(SHARD_ENV, "edit-message", {
    commandId: "cmd-edit-1", channelId: "ch-1", messageId: "m-forge", expectedEntityVersion: 1,
    body: "edited body text", principal: { kind: "user", id: "owner-1" },
  }, opts([{ instance_id: "different-inst-2" }]));
  assert.equal(decodeMeta()?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE);

  await postgresMessageMutation(SHARD_ENV, "message-rich-reply-app-metadata", {
    commandId: "cmd-meta-1", channelId: "ch-1", messageId: "m-forge", expectedEntityVersion: 1,
    appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "forged-again", extra: 1 }, principal: { kind: "user", id: "owner-1" },
  }, opts([]));
  assert.equal(decodeMeta()?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE);
  assert.equal(decodeMeta()?.extra, 1);

  // Explicit mentions, @all, harness summons, control commands skip default work target; WORK_TARGET_NONE -> context.
  for (const body of [
    "@all status check", "@codex:1 inspect", "@codex:1 and @claude:2 sync", "@codex check build",
    "@auto harness:codex run tests", "/stop all", "/kill all", "@codex:1:stop", "@codex:1 /model gpt-5", "@codex:1:interrupt",
  ]) {
    assert.equal(shouldResolveDefaultWorkTarget({ body, messageId: "m-1", messageKind: "xmatrix.message.text", senderKind: "user" }), false);
  }
  assert.equal(shouldResolveDefaultWorkTarget({ body: "plain human message", messageId: "m-2", messageKind: "xmatrix.message.text", senderKind: "user" }), true);
  assert.equal(shouldResolveDefaultWorkTarget({ body: "plain agent progress", messageId: "m-3", messageKind: "xmatrix.message.text", senderKind: "agent" }), true);

  const rec1 = { agentName: "codex", instanceId: "ch-1:1", channelInstanceId: "1" };
  const rec2 = { agentName: "claude", instanceId: "ch-1:2", channelInstanceId: "2" };
  const humanOnly = channelMessage({ channelId: "ch-1", messageId: "m-4", sequence: 20, from: HUMAN_FROM, body: "@daniel check this", sentAt: SENT_AT, metadata: { [WORK_TARGET_INSTANCE_KEY]: WORK_TARGET_NONE } });
  assert.equal(agentChannelMessageDeliveryIntent(humanOnly, rec1), "context");
  assert.equal(agentChannelMessageDeliveryIntent(humanOnly, rec2), "context");
  assert.equal(agentChannelMessageRequestsInterrupt(humanOnly, rec1), false);
  assert.equal(agentChannelMessageMaySteer(humanOnly, rec1), false);
});

test("messageReceiptSelection rejects forged authority, bounds inputs, and preserves Agent/Human identity", () => {
  const human = { id: "human", email: "human@example.test" };
  const agent = { ...human, id: "agent-run:one", agentRun: { agentId: "agent", runId: "run", instanceId: "instance", executionKey: "signed-execution", channelId: "channel", ownerUserId: "human" } };
  const selected = messageReceiptSelection("channel", { messageId: "message" }, agent);
  assert.equal(selected.ok, true);
  assert.deepEqual(selected.input.principal, { kind: "agent", id: "agent" });
  assert.deepEqual(selected.input.runProof, { runId: "run", instanceId: "instance", executionKey: "signed-execution" });
  for (const field of ["principal", "runProof", "actorUserId", "senderRunId", "executionKey"]) {
    assert.equal(messageReceiptSelection("channel", { messageId: "message", [field]: "forged" }, agent).status, 400);
  }
  const foreign = messageReceiptSelection("foreign", { messageId: "message" }, agent);
  assert.equal(foreign.ok, true);
  assert.equal(foreign.input.channelId, "foreign");
  assert.deepEqual(foreign.input.runProof, selected.input.runProof);
  assert.equal(messageReceiptSelection("channel", { messageId: "message" }, { ...agent, agentRun: { ...agent.agentRun, instanceId: undefined } }).status, 403);

  const humanSel = messageReceiptSelection("channel", { messageId: "message", expectedBodyHash: "a".repeat(64) }, human);
  assert.deepEqual(humanSel.input, { channelId: "channel", messageId: "message", principal: { kind: "user", id: "human" }, expectedBodyHash: "a".repeat(64) });
  for (const bad of [null, [], "message", {}, { messageId: 1 }, { messageId: " " }, { messageId: "a".repeat(161) }, { messageId: "中".repeat(54) }, { messageId: "message", expectedBodyHash: "token" }]) {
    assert.equal(messageReceiptSelection("channel", bad, human).status, 400);
  }
});

test("matchMessageSearchCandidate matches body, attachments, snippets, empty needle, and Agent name filter", () => {
  const candidate = (overrides = {}) => ({
    messageId: "message-1", channelId: "channel-1", timelineSequence: 7, entityVersion: 2,
    searchRankSequence: "pg:00000000000000000042", authorKind: "user", authorId: "user-1",
    payloadBundleBase64: null, legacyBody: "Deploy the Hub after the release train finishes",
    sentAt: "2026-10-04T00:00:00.000Z", ...overrides,
  });

  const hit = matchMessageSearchCandidate(candidate(), "release train");
  assert.deepEqual({ ...hit, snippet: undefined }, {
    kind: "message", entityId: "message-1", entityVersion: 2, matchTier: "verified_substring",
    field: "body", fieldPriority: 0, searchRankSeq: "pg:00000000000000000042", snippet: undefined,
    channelId: "channel-1", messageId: "message-1", timelineSequence: 7, senderLabel: "", sentAt: "2026-10-04T00:00:00.000Z",
  });
  assert.match(hit.snippet, /release train/u);
  assert.equal(matchMessageSearchCandidate(candidate(), "deploy")?.field, "body");
  assert.equal(matchMessageSearchCandidate(candidate(), "nothing like this"), null);
  assert.equal(matchMessageSearchCandidate(candidate({ legacyBody: null }), "deploy"), null);

  const attHit = matchMessageSearchCandidate(candidate({ legacyBody: "", attachmentNames: ["quarterly-ledger.pdf"] }), "ledger");
  assert.equal(attHit.field, "attachment");
  assert.equal(attHit.snippet, "quarterly-ledger.pdf");
  assert.equal(matchMessageSearchCandidate(candidate({ legacyBody: "ledger", attachmentNames: ["quarterly-ledger.pdf"] }), "ledger")?.field, "body");

  const longHit = matchMessageSearchCandidate(candidate({ legacyBody: `${"a".repeat(500)} needle ${"b".repeat(500)}` }), "needle");
  assert.ok(longHit.snippet.length <= 162);
  assert.match(longHit.snippet, /^…a+ needle b+…$/u);

  const emptyHit = matchMessageSearchCandidate(candidate(), "");
  assert.equal(emptyHit.field, "body");
  assert.match(emptyHit.snippet, /^Deploy the Hub/u);
  assert.equal(matchMessageSearchCandidate(candidate({ authorKind: "agent", authorId: "instance-1" }), "deploy", "claude"), null);
});
