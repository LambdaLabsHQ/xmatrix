import assert from "node:assert/strict";
import test from "node:test";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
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
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { RelayRuntimeProductCallbackAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { MachineDaemonRuntimeTransport } from "../src/runtime-transport/machine-daemon-port.ts";
import { publishChannelLiveDelivery } from "../src/channel-messages.ts";
import { dispatchProductMessagePostCommit } from "../src/product-message-post-commit.ts";
import { postgresMessageAppend, postgresMessageMutation } from "../src/postgres-message-authority.ts";
import { decodeRelayV2MessagePayloadBundle } from "../src/relay-v2-message-record.ts";
import { base64UrlDecodeBytes } from "../src/relay-v2-primitives.ts";
import { agentInstanceAttachment, FakeSocket } from "./support/runtime-transport.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { activePlacementRow, sessionAuthorityDatabase } from "./support/postgres-database.mjs";

const SENT_AT = "2026-12-02T04:30:00.000Z";
const HUMAN_FROM = { kind: "user", label: "Daniel", userId: "owner-1", email: "daniel@example.test" };

function cellWithAgents(ownerUserId, specs) {
  const agentTransport = new AgentInstanceRuntimeTransport({});
  const sockets = new Map();
  for (const spec of specs) {
    const socket = new FakeSocket();
    assert.equal(agentTransport.rehydrate(socket, agentInstanceAttachment({
      principal: {
        ownerUserId,
        agentId: spec.agentId,
        agentName: spec.agentName,
        spaceId: "sp-1",
        runId: `${spec.instanceId}#1`,
        executionKey: `exec-${spec.instanceId}`,
        channelId: "ch-1",
        machineId: `machine:${ownerUserId}`,
      },
      run: {
        instanceId: spec.instanceId,
        channelInstanceId: spec.channelInstanceId,
        status: "running",
        instanceStatus: spec.status ?? "idle",
      },
      ...(spec.lastSeenAt ? { lastSeenAt: spec.lastSeenAt } : {}),
      ...(spec.connectedAt ? { connectedAt: spec.connectedAt } : {}),
    })), true);
    sockets.set(spec.instanceId, socket);
  }
  const cell = Object.create(RelayRuntimeLive.prototype);
  cell.productAdapter = new RelayRuntimeProductCallbackAdapter(
    { getWebSockets: () => [], acceptWebSocket() {} },
    new HumanRuntimeTransport({}),
    agentTransport,
    new MachineDaemonRuntimeTransport({}),
  );
  return { cell, sockets };
}

function cellWithAgent(ownerUserId, spec) {
  const { cell, sockets } = cellWithAgents(ownerUserId, [spec]);
  return { cell, socket: sockets.get(spec.instanceId) };
}

function publishToOwnerCells(env, instanceOwnerUserIds, payload, workTarget) {
  return publishChannelLiveDelivery(
    env,
    () => {},
    "ch-1",
    { channelId: "ch-1", from: HUMAN_FROM, sentAt: SENT_AT, ...payload },
    undefined,
    {
      recipientUserIds: [],
      recipientNotifications: [],
      instanceOwnerUserIds,
      ...(workTarget ? { workTarget } : {}),
    },
  );
}

test("multi-owner two-cell live delivery wakes only the single chosen Instance; peer owner cell receives context only", async () => {
  const owner1 = cellWithAgent("owner-1", {
    instanceId: "ch-1:1", agentId: "agent:o1:claude", agentName: "claude", channelInstanceId: "1",
  });
  const owner2 = cellWithAgent("owner-2", {
    instanceId: "ch-1:2", agentId: "agent:o2:codex", agentName: "codex", channelInstanceId: "2",
  });
  const cells = new Map([["user-owner-1", owner1.cell], ["user-owner-2", owner2.cell]]);
  const calls = [];
  const env = {
    RELAY_RUNTIME: recordingRuntimeNamespace(calls, (name, request) => cells.get(name).fetch(request)),
  };

  await publishToOwnerCells(
    env,
    ["owner-1", "owner-2"],
    {
      messageId: "msg-unmentioned-1",
      sequence: 10,
      body: "please review the latest commit",
      // Even if a caller attempted to pass a forged key in payload.metadata, routing.workTarget wins.
      metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:2" },
    },
    { mode: "live", targetInstanceId: "ch-1:1" },
  );

  assert.equal(owner1.socket.sent.length, 1);
  assert.equal(owner2.socket.sent.length, 1);
  assert.equal(owner1.socket.sent[0].deliveryIntent, undefined, "chosen instance receives work");
  assert.equal(owner1.socket.sent[0].interruptRequested, true);
  assert.equal(owner1.socket.sent[0].steerAllowed, true);
  assert.equal(owner2.socket.sent[0].deliveryIntent, "context", "peer owner instance receives context only");
  assert.equal(owner2.socket.sent[0].interruptRequested, undefined);

  // @all with forged caller metadata strips the forged key and still wakes BOTH owners.
  owner1.socket.sent.length = 0;
  owner2.socket.sent.length = 0;
  await publishToOwnerCells(env, ["owner-1", "owner-2"], {
    messageId: "msg-broadcast-1",
    sequence: 11,
    body: "@all sync up",
    metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:2" },
  });
  assert.equal(owner1.socket.sent[0].deliveryIntent, undefined);
  assert.equal(owner1.socket.sent[0].interruptRequested, true);
  assert.equal(owner1.socket.sent[0].message.metadata?.[WORK_TARGET_INSTANCE_KEY], undefined);
  assert.equal(owner2.socket.sent[0].deliveryIntent, undefined);
  assert.equal(owner2.socket.sent[0].interruptRequested, true);

  // Unmentioned Human message with workTarget mode "all_live" wakes BOTH owner cells as work.
  owner1.socket.sent.length = 0;
  owner2.socket.sent.length = 0;
  await publishToOwnerCells(
    env,
    ["owner-1", "owner-2"],
    {
      messageId: "msg-all-live-1",
      sequence: 12,
      body: "全唤醒啊",
    },
    { mode: "all_live", targetInstanceId: null },
  );
  assert.equal(owner1.socket.sent[0].deliveryIntent, undefined);
  assert.equal(owner1.socket.sent[0].interruptRequested, true);
  assert.equal(owner1.socket.sent[0].steerAllowed, true);
  assert.equal(owner1.socket.sent[0].message.metadata?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE);
  assert.equal(owner2.socket.sent[0].deliveryIntent, undefined);
  assert.equal(owner2.socket.sent[0].interruptRequested, true);
  assert.equal(owner2.socket.sent[0].steerAllowed, true);
});

test("chosen target verdict is immutable across reconnect catch-up even if the chosen target later terminates", async () => {
  const message = {
    channelId: "ch-1",
    messageId: "msg-15",
    sequence: 15,
    from: HUMAN_FROM,
    body: "take a look at this",
    sentAt: SENT_AT,
    metadata: { [WORK_TARGET_INSTANCE_KEY]: "ch-1:1" },
  };
  const history = new AgentChannelHistory({
    read: async () => ({ messages: [message], headSequence: 15, ackedSequence: 14 }),
    serializeAgent: () => ({ id: "agent-1" }),
  });
  const makeSession = (instanceId, channelInstanceId) => ({
    principal: { kind: "agent", agentId: `agent:${instanceId}`, agentName: "claude", ownerUserId: "owner-1", channelId: "ch-1" },
    run: { runId: `${instanceId}#1`, instanceId, channelId: "ch-1", channelInstanceId },
  });

  // Target instance ch-1:1 catches up after disconnect and still receives work.
  const targetBatch = await history.join(makeSession("ch-1:1", "1"), { type: "join_channel", channelId: "ch-1", historyLimit: 10 });
  const targetReplay = targetBatch.find((f) => f.type === "channel_history_replay");
  assert.equal(targetReplay.deliveryIntent, undefined);
  assert.equal(targetReplay.interruptRequested, true);

  // Peer ch-1:2 catches up (even if ch-1:1 is now gone/terminal): no re-assignment, peer stays context.
  const peerBatch = await history.join(makeSession("ch-1:2", "2"), { type: "join_channel", channelId: "ch-1", historyLimit: 10 });
  const peerReplay = peerBatch.find((f) => f.type === "channel_history_replay");
  assert.equal(peerReplay.deliveryIntent, "context");
  assert.equal(peerReplay.interruptRequested, false);
});

test("resting wake wakes at most the single chosen resting target, and wakes zero when live target or none was chosen", async () => {
  const wakeCalls = [];
  // Exercise dispatchProductMessagePostCommit's resting-wake gating directly via a stubbed env/helper.
  const runPostCommit = async (body, workTarget) => {
    wakeCalls.length = 0;
    const { dispatchRestingInstanceWake } = await import("../src/product-message-post-commit.ts");
    // Verify dispatchRestingInstanceWake forwards targetInstanceId when provided.
    await dispatchRestingInstanceWake(
      { env: {}, channelId: "ch-1", messageId: "m-1", body, actorUserId: "owner-1", senderKind: "user", senderId: "owner-1", targetInstanceId: workTarget?.targetInstanceId ?? undefined },
      async (_env, input) => { wakeCalls.push(input); },
    );
  };
  await runPostCommit("wake one", { mode: "resting", targetInstanceId: "ch-1:7" });
  assert.equal(wakeCalls.length, 1);
  assert.equal(wakeCalls[0].targetInstanceId, "ch-1:7");

  // Full dispatchProductMessagePostCommit skips resting wake for mode "live" and "none"
  // (would throw if it attempted to touch missing RELAY_POSTGRES binding).
  const minimalEnv = {};
  for (const workTarget of [
    { mode: "live", targetInstanceId: "ch-1:1" },
    { mode: "none", targetInstanceId: null },
  ]) {
    const res = await dispatchProductMessagePostCommit({
      env: minimalEnv,
      channelId: "ch-1",
      messageId: `m-${workTarget.mode}`,
      body: "ordinary text",
      actorUserId: "owner-1",
      senderKind: "agent",
      senderId: "ch-1:1",
      workTarget,
    });
    assert.deepEqual(res, { refusals: [] });
  }
});

test("caller-forged xmatrixWorkTargetInstanceId is stripped on append and metadata mutation, and edit never re-decides it", async () => {
  assert.deepEqual(
    stripCallerWorkTargetMetadata({ [WORK_TARGET_INSTANCE_KEY]: "forged", keep: true }),
    { keep: true },
  );

  // Drive postgresMessageAppend + postgresMessageMutation with a stubbed DB to verify
  // the sealed Relay V2 payload bundle strips caller forgery and preserves commit-time verdicts.
  let storedBundleBase64 = "";
  const makeDb = (workTargetRow) => sessionAuthorityDatabase((spec) => {
    if (spec.name === "space_placement_resolve_v1") return [activePlacementRow("shard-0", "sp-1")];
    if (spec.name?.startsWith("channel_space_directory_resolve_")) {
      return [{
        channel_id: "ch-1", space_id: "sp-1", shard_id: "shard-0",
        placement_epoch: 1, entity_version: 1, placement_space_id: "sp-1",
        placement_shard_id: "shard-0", placement_placement_epoch: 1, placement_state: "active",
        placement_target_shard_id: null, placement_plan_class: "shared",
      }];
    }
    if (spec.name === "message_prepare_context_v9") {
      return [{
        sequence: 5,
        channel_authorized: true,
        sender_identity: { kind: "user", id: "owner-1", email: "d@example.test", displayName: "Daniel", avatarUrl: null, version: 1 },
      }];
    }
    if (spec.name === "message_work_target_live_candidate_v2") return workTargetRow;
    if (spec.name === "message_work_target_resting_candidate_v1") return [];
    if (spec.name === "message_sequence_allocate_v1") return [{ allocated_sequence: 6 }];
    if (spec.name === "message_sequence_reservation_insert_v1") {
      return [{ channel_id: "ch-1", sequence: 6, state: "reserved" }];
    }
    if (spec.name === "message_append_preflight_v5") {
      return [{
        command_kind: null, request_digest: null, result_json: null,
        channel_id: "ch-1", channel_mode: "open", channel_metadata_json: {},
        channel_authorized: true, duplicate_exists: false,
        reservation_channel_id: "ch-1", reservation_sequence: 6,
        reservation_state: "reserved", reservation_fact_digest: null,
      }];
    }
    if (spec.name === "message_append_commit_facts_v6") {
      storedBundleBase64 = spec.values[13];
      return [{ search_rank: "pg:00000000000000000001", content_revision: 1, channel_id: "ch-1" }];
    }
    if (spec.name?.startsWith("message_append_publish_")) {
      return [{
        accepted: true, channel_id: "ch-1", sequence_confirmed: true,
        result_json: { messageId: "m-forge", channelId: "ch-1", spaceId: "sp-1", sequence: 6, entityVersion: 1, committedAt: SENT_AT },
      }];
    }
    if (spec.name === "message_live_routing_v1") {
      return [{ recipient_count: 1, recipient_user_ids: ["owner-1"], instance_owner_user_ids: ["owner-1"], attention_summaries: [] }];
    }
    if (spec.name === "channel_capability_read_v1" || spec.name === "channel_capability_check_v1" || spec.text?.includes("FROM data.channels")) {
      return [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }];
    }
    if (spec.name === "message_mutation_candidate_read_v1" || spec.name === "message_mutation_candidate_lock_v1") {
      return [{
        message_id: "m-forge", channel_id: "ch-1", timeline_sequence: 6, entity_version: 1,
        author_kind: "user", author_id: "owner-1", message_kind: "xmatrix.message.text",
        sent_at: SENT_AT, created_at: SENT_AT, updated_at: SENT_AT, edited_at: null, recalled_at: null, deleted_at: null,
        codec_id: "relay-v2-message-bundle", payload_schema_version: 1, payload_kind: "hot-inline",
        field_presence_base64: "", record_encoded_bytes: 100, content_hash: "h",
        payload_bundle_base64: storedBundleBase64, body_hash: "h", sender_snapshot_digest: "s", record_digest: "r",
        reactions_json: [], annotations_json: [], attachments_json: [],
      }];
    }
    if (spec.name === "message_edit_update_v1") {
      storedBundleBase64 = spec.values[9];
      return [{ message_id: "m-forge" }];
    }
    return [];
  });

  const env = { RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const appended = await postgresMessageAppend(
    env,
    "ch-1",
    {
      commandId: "cmd-forge-1",
      messageId: "m-forge",
      body: "unmentioned human text",
      principal: { kind: "user", id: "owner-1" },
      residual: { appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "forged-inst", note: "ok" } },
    },
    { database: makeDb([{ instance_id: "real-inst-1" }]), spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );
  assert.deepEqual(appended.workTarget, { mode: "all_live", targetInstanceId: null });
  const sealed = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(storedBundleBase64));
  assert.equal(sealed.residual?.appMetadata?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE, "forged target overwritten by authoritative decision");
  assert.equal(sealed.residual?.appMetadata?.note, "ok");

  // Editing the message preserves the original verdict without re-deciding (even if DB candidates changed).
  await postgresMessageMutation(
    env,
    "edit-message",
    {
      commandId: "cmd-edit-1",
      channelId: "ch-1",
      messageId: "m-forge",
      expectedEntityVersion: 1,
      body: "edited body text",
      principal: { kind: "user", id: "owner-1" },
    },
    { database: makeDb([{ instance_id: "different-inst-2" }]), spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );
  const afterEdit = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(storedBundleBase64));
  assert.equal(afterEdit.residual?.appMetadata?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE, "edit keeps immutable commit-time verdict");

  // Metadata mutation strips caller-forged key and preserves the original commit-time verdict.
  await postgresMessageMutation(
    env,
    "message-rich-reply-app-metadata",
    {
      commandId: "cmd-meta-1",
      channelId: "ch-1",
      messageId: "m-forge",
      expectedEntityVersion: 1,
      appMetadata: { [WORK_TARGET_INSTANCE_KEY]: "forged-again", extra: 1 },
      principal: { kind: "user", id: "owner-1" },
    },
    { database: makeDb([]), spaceId: "sp-1", placement: { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 } },
  );
  const afterMeta = decodeRelayV2MessagePayloadBundle(base64UrlDecodeBytes(storedBundleBase64));
  assert.equal(afterMeta.residual?.appMetadata?.[WORK_TARGET_INSTANCE_KEY], WORK_TARGET_ALL_LIVE);
  assert.equal(afterMeta.residual?.appMetadata?.extra, 1);
});

test("explicit mentions, @all, bare harness summons, and control commands keep main behavior unchanged", () => {
  const rec1 = { agentName: "codex", instanceId: "ch-1:1", channelInstanceId: "1" };
  const rec2 = { agentName: "claude", instanceId: "ch-1:2", channelInstanceId: "2" };

  for (const body of [
    "@all status check",
    "@codex:1 inspect",
    "@codex:1 and @claude:2 sync",
    "@codex check build",
    "@auto harness:codex run tests",
    "/stop all",
    "/kill all",
    "@codex:1:stop",
    "@codex:1 /model gpt-5",
    "@codex:1:interrupt",
  ]) {
    assert.equal(
      shouldResolveDefaultWorkTarget({ body, messageId: "m-1", messageKind: "xmatrix.message.text", senderKind: "user" }),
      false,
      `must not apply single-target override to: ${body}`,
    );
  }

  assert.equal(
    shouldResolveDefaultWorkTarget({ body: "plain human message", messageId: "m-2", messageKind: "xmatrix.message.text", senderKind: "user" }),
    true,
  );
  assert.equal(
    shouldResolveDefaultWorkTarget({ body: "plain agent progress", messageId: "m-3", messageKind: "xmatrix.message.text", senderKind: "agent" }),
    true,
  );

  // @person-only stamped as WORK_TARGET_NONE -> context for every live instance.
  const humanOnly = channelMessage({
    channelId: "ch-1", messageId: "m-4", sequence: 20, from: HUMAN_FROM, body: "@daniel check this",
    sentAt: SENT_AT, metadata: { [WORK_TARGET_INSTANCE_KEY]: WORK_TARGET_NONE },
  });
  assert.equal(agentChannelMessageDeliveryIntent(humanOnly, rec1), "context");
  assert.equal(agentChannelMessageDeliveryIntent(humanOnly, rec2), "context");
  assert.equal(agentChannelMessageRequestsInterrupt(humanOnly, rec1), false);
  assert.equal(agentChannelMessageMaySteer(humanOnly, rec1), false);
});

test("disconnected DB workTarget falls back to waking the single idlest actually-connected live Agent without duplicating peer context", async () => {
  // owner-1 has NO live sockets (stale DB target ch-1:1 dropped its WS before DB marked it offline).
  const staleOwner = cellWithAgents("owner-1", []);
  // owner-2 hosts TWO live sockets: a busy peer (ch-1:2) and the longest-idle peer (ch-1:3).
  const owner2 = cellWithAgents("owner-2", [
    {
      instanceId: "ch-1:2", agentId: "agent:o2:busy", agentName: "codex", channelInstanceId: "2",
      status: "busy", lastSeenAt: "2026-12-02T23:00:00.000Z", connectedAt: "2026-12-02T22:00:00.000Z",
    },
    {
      instanceId: "ch-1:3", agentId: "agent:o2:idle-old", agentName: "grok", channelInstanceId: "3",
      status: "idle", lastSeenAt: "2026-12-02T23:10:00.000Z", connectedAt: "2026-12-02T22:10:00.000Z",
    },
  ]);
  // owner-3 hosts a more recently active idle peer (ch-1:4).
  const owner3 = cellWithAgents("owner-3", [
    {
      instanceId: "ch-1:4", agentId: "agent:o3:idle-new", agentName: "claude", channelInstanceId: "4",
      status: "idle", lastSeenAt: "2026-12-02T23:40:00.000Z", connectedAt: "2026-12-02T22:40:00.000Z",
    },
  ]);
  const cells = new Map([
    ["user-owner-1", staleOwner.cell],
    ["user-owner-2", owner2.cell],
    ["user-owner-3", owner3.cell],
  ]);
  const owners = ["owner-1", "owner-2", "owner-3"];
  const env = {
    RELAY_RUNTIME: recordingRuntimeNamespace([], (name, request) => cells.get(name).fetch(request)),
  };

  await publishToOwnerCells(
    env,
    owners,
    { messageId: "msg-stale-target-1", sequence: 30, body: "ensure at least one live idle agent gets this" },
    { mode: "live", targetInstanceId: "ch-1:1" },
  );

  const busySock = owner2.sockets.get("ch-1:2");
  const idlestSock = owner2.sockets.get("ch-1:3");
  const newerIdleSock = owner3.sockets.get("ch-1:4");

  // Pass 1 gave every live socket context; Pass 2 woke ONLY ch-1:3 (longest-idle) via wakeOnlyTargetedSubscribers.
  assert.equal(busySock.sent.length, 1, "busy peer in same owner cell receives NO duplicate frame on fallback wake");
  assert.equal(busySock.sent[0].deliveryIntent, "context");
  assert.equal(newerIdleSock.sent.length, 1, "more-recently-active idle peer stays context only");
  assert.equal(newerIdleSock.sent[0].deliveryIntent, "context");

  assert.equal(idlestSock.sent.length, 2, "idlest connected socket receives Pass-1 context then Pass-2 targeted work wake");
  assert.equal(idlestSock.sent[0].deliveryIntent, "context");
  assert.equal(idlestSock.sent[1].deliveryIntent, undefined, "fallback wake arrives as work");
  assert.equal(idlestSock.sent[1].interruptRequested, true);
  assert.equal(idlestSock.sent[1].steerAllowed, true);
  assert.equal(idlestSock.sent[1].message.metadata?.[WORK_TARGET_INSTANCE_KEY], "ch-1:3");

  // WORK_TARGET_NONE (@person-only or unmentioned Agent message) NEVER triggers fallback wake.
  for (const sock of [busySock, idlestSock, newerIdleSock]) sock.sent.length = 0;
  await publishToOwnerCells(
    env,
    owners,
    { messageId: "msg-none-target-1", sequence: 31, body: "@daniel just letting you know" },
    { mode: "none", targetInstanceId: null },
  );
  for (const sock of [busySock, idlestSock, newerIdleSock]) {
    assert.equal(sock.sent.length, 1);
    assert.equal(sock.sent[0].deliveryIntent, "context");
  }
});
