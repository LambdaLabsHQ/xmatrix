import assert from "node:assert/strict";

import test from "node:test";
import { DatabaseCommitUnknownError, DatabasePlacementStaleError } from "@xmatrix/db";
import { registeredRunRows } from "../../db/test/registered-run.fixture.mjs";

import {
  openPostgresMessageRequestScope,
  staleChannelRoute,
  postgresMessageAppend,
  postgresListSettledDocumentOpIds,
  postgresMessageAcknowledge,
  postgresMessageErrorResponse,
  postgresMessageHistory,
  postgresMessageMutation,
  postgresMessageUpdateWorkActivity,
  postgresProductMessage,
} from "../src/postgres-message-authority.ts";
import {
  postgresMessageAttachmentAuthorityRequest,
} from "../src/postgres-message-attachment-authority.ts";
import {
  POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
} from "../src/postgres-message-database-policy.ts";
import { activePlacementRow, recordingDatabase, sessionAuthorityDatabase } from "./support/postgres-database.mjs";

test("PostgreSQL Message checkout wait is bounded below the UI cancellation budget", async () => {
  assert.equal(POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS, 8_000);

});

test("PostgreSQL history presents an authorized archived Channel through the Hub contract", async () => {
  const statements = [];
  const session = {
    cacheMode: "disabled",
    openSession() { return session; },
    async close() {},
    async transaction(context, callback) {
      return callback({ async query(query) {
        statements.push({ name: query.name, context, values: query.values });
        if (query.name === "channel_space_directory_resolve_placed_v1") return [{
          channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0",
          placement_epoch: 1, entity_version: 1, placement_space_id: "space-1",
          placement_shard_id: "shard-0", placement_placement_epoch: 1, placement_state: "active",
          placement_target_shard_id: null, placement_plan_class: "shared",
        }];
        if (query.name === "message_history_sequence_tail_v7") return [{
          history_authorized: true, acknowledged_sequence: 0, content_revision: 3,
          history_head_sequence: 30, message_id: null,
        }];
        return [];
      } });
    },
  };
  const result = await postgresMessageHistory({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, {
    channelId: "channel-1", limit: 10, principal: { kind: "user", id: "user-1" },
  }, { database: session });
  // A warm history request is two statements: the directory read that selects
  // the shard, then the fenced page read that authorizes the reader.
  assert.deepEqual(statements.map((statement) => statement.name),
    ["channel_space_directory_resolve_placed_v1", "message_history_sequence_tail_v7"]);
  assert.equal(statements[0].context.placement, undefined);
  assert.deepEqual(statements[1].context.placement,
    { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 });
  assert.equal(statements[1].context.statement, "single_read");
  assert.deepEqual(statements[1].values.slice(2, 4), ["user", "user-1"],
    "the page authorizes the caller's own principal");
  assert.deepEqual(result, {
    channelId: "channel-1", messages: [], hasMore: false, historyHeadSequence: 30,
    contentAuthority: { protocolVersion: 1, contentRevision: 3 },
    principalAckedSequence: 0,
    fullHistory: {
      sources: ["postgres-authority", "immutable-payload-objects"],
      independentOfLongLivedProjection: true,
      admissibleForSteadyState: true,
      canCompleteWithoutLongLivedProjection: true,
    },
  });
});

test("cached routes admit a placement refresh only on evidence of a move", () => {
  assert.equal(staleChannelRoute(new DatabasePlacementStaleError("space")), true);
  assert.equal(staleChannelRoute({ code: "space_placement_unavailable" }), true);
  assert.equal(staleChannelRoute({ status: 403 }), false);
  assert.equal(staleChannelRoute(new DatabaseCommitUnknownError("08006")), false);
});

test("a warm Channel read survives an outage without rerouting and refreshes on a move (HUB-HG)", async () => {
  let lookups = 0;
  let failure;
  const db = sessionAuthorityDatabase(query => {
    if (query.name === "channel_space_directory_resolve_placed_v1") {
      lookups++;
      return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", entity_version: 1,
        placement_epoch: lookups, placement_space_id: "space-1", placement_shard_id: "shard-0",
        placement_placement_epoch: lookups, placement_state: "active", placement_target_shard_id: null,
        placement_plan_class: "shared" }];
    }
    if (failure) { const error = failure; failure = undefined; throw error; }
    return [{ history_authorized: true, history_head_sequence: 1, message_id: null }];
  });
  const read = () => postgresMessageHistory({ RELAY_POSTGRES_SHARD_ID: "shard-0" },
    { channelId: "channel-1", principal: { kind: "user", id: "user-1" } }, { database: db });
  await read();
  failure = Object.assign(new Error("connection lost"), { code: "08006" });
  await assert.rejects(read(), { code: "08006" });
  await read();
  assert.equal(lookups, 1, "outages do not invalidate placement");
  failure = Object.assign(new Error("moved"), { status: 404 });
  await read();
  assert.equal(lookups, 2);
});

test("PostgreSQL Message request scope opens and closes one caller-owned session", async () => {
  let opens = 0;
  let closes = 0;
  const session = {
    cacheMode: "disabled",
    openSession() { throw new Error("nested request scope"); },
    async transaction() { throw new Error("not used"); },
    async health() { throw new Error("not used"); },
    async close() { closes += 1; },
  };
  const root = {
    cacheMode: "disabled",
    openSession() { opens += 1; return session; },
    async transaction() { throw new Error("not used"); },
    async health() { throw new Error("not used"); },
  };
  const scope = openPostgresMessageRequestScope({}, { database: root });
  assert.equal(scope.database, session);
  assert.equal(scope.recoveryDatabase, root);
  await scope.close();
  assert.equal(opens, 1);
  assert.equal(closes, 1);
});

/** The Agent Instance a Codex Run sends as. */
const CODEX_SENDER_IDENTITY = {
  instance_id: "instance-1", name: "Codex", runtime: "codex",
  owner_user_id: "owner-1", owner_email: "owner@example.test",
  metadata_json: {}, version: 4,
};

function openChannelRow(channelId) {
  return { channel_id: channelId, space_id: "space-1", mode: "open", metadata_json: {} };
}

/**
 * A PostgreSQL session that commits one Agent message append. `rows` answers
 * the statements a test varies (the Run proof, the target Channel, the sender
 * identity); the sequence reservation follows `sequenceChannelId`, and the
 * commit lands in `commitChannelId`.
 */
function agentAppendDatabase({ calls = [], sequenceChannelId, commitChannelId = sequenceChannelId, rows }) {
  return {
    cacheMode: "disabled",
    openSession() { return this; },
    async close() {},
    async transaction(_context, callback) {
      return callback({
        async query(query) {
          const admission = registeredRunRows(query);
          if (admission) return admission;
          calls.push(query);
          const answered = rows(query);
          if (answered) return answered;
          if (query.name === "message_prepare_observed_head_v1") return [{ sequence: 0 }];
          if (query.name === "message_sequence_reservation_read_v1") return [];
          if (query.name === "message_sequence_allocate_v1") return [{ allocated_sequence: 1 }];
          if (query.name === "message_sequence_reservation_insert_v1" ||
              query.name === "message_sequence_reservation_verify_v1") return [{
            channel_id: sequenceChannelId, sequence: 1, state: "reserved", fact_digest: null,
          }];
          if (query.name === "message_append_idempotency_read_v1" ||
              query.name === "message_append_identity_conflict_v1" ||
              query.name === "message_append_attention_respond_v2" ||
              query.name === "message_attention_release_waits_v2" ||
              query.name === "channel_lifecycle_lock_runtime_new_work_v1" ||
              query.name === "channel_lifecycle_lock_runtime_new_work_v2") return [];
          if (query.name === "message_append_commit_facts_v6") return [{
            search_rank: "pg:00000000000000000001", content_revision: 0, channel_id: commitChannelId,
          }];
          if (query.name === "message_append_publish_unmetered_v5") return [{
            status: null, grace_until: null, seat_quantity: null, seat_count: null,
            prior_free_message_count: 0, free_message_count: 1,
            accepted: true, channel_id: commitChannelId, sequence_confirmed: true,
            result_json: JSON.parse(query.values[4]),
          }];
          if (query.name.startsWith("channel_document_block_upsert_") || query.name === "channel_document_head_upsert_v1") {
            assert.equal(query.values[1], commitChannelId);
            return [];
          }
          // Who the message reaches, read in the append's own transaction.
          if (query.name === "message_live_routing_v1") return [{
            recipient_count: 1, recipient_user_ids: ["owner-1"],
            instance_owner_user_ids: ["owner-1"], attention_summaries: [],
          }];
          if (query.name === "run_registration_authority_mode_v3" ||
              query.name === "run_registration_access_binding_v3") return [];
          throw new Error(`unexpected query ${query.name}`);
        },
      });
    },
  };
}

/** An open channel-1 and the Codex sender: what every Agent append reads besides its Run. */
function agentChannelRows(query, { run = provenRunRow(), channelId = "channel-1", originMessageId = null } = {}) {
  if (query.name === "message_append_agent_probe_v1") return [{
    command_kind: null, request_digest: null, result_json: null, run_channel_id: run.channel_id,
  }];
  if (query.name === "message_append_agent_authorize_v1") {
    const resources = { workspaces: [], models: [], capabilities: [] };
    return [{
      run_json: run,
      binding_json: {
        space_id: "space-1", owner_user_id: run.owner_user_id, machine_id: "machine-1", harness: "codex",
        actor_user_id: run.owner_user_id, allocation_id: "allocation:run-1", authorization_digest: "a".repeat(64),
        grant_revision: 1, grant_execution_revision: 1, policy_revision: 1, policy_execution_revision: 1,
        requested_json: resources,
      },
      members_json: [{ user_id: run.owner_user_id, role: "owner" }],
      access_json: {
        grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
        policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources,
      },
      actor_channel_authorized: true, target_agent_authorized: true, target_owner_authorized: true,
      source_agent_authorized: true, source_owner_authorized: true, duplicate_exists: false,
      reservation_channel_id: channelId, reservation_sequence: 1, reservation_state: "reserved",
      reservation_fact_digest: null, origin_message_id: originMessageId,
    }];
  }
  if (query.name?.startsWith("channel_capability_message_")) return [openChannelRow("channel-1")];
  if (query.name === "message_sender_agent_identity_v3") return [CODEX_SENDER_IDENTITY];
  if (query.name === "message_work_target_peer_v1") return [];
  return null;
}

/** An open Channel, no attention candidates, and a clean append preflight. */
function openAppendRows(channelId) {
  return (query) => {
    if (query.name?.startsWith("channel_capability_message_")) return [openChannelRow(channelId)];
    if (query.name === "message_attention_candidates_v5") return [{ candidates: [] }];
    if (query.name === "message_append_preflight_v5") return [{
      command_kind: null, request_digest: null, result_json: null, channel_id: channelId,
      channel_mode: "open", channel_metadata_json: {}, channel_authorized: true, duplicate_exists: false,
      reservation_channel_id: channelId, reservation_sequence: 1, reservation_state: "reserved",
      reservation_fact_digest: null,
    }];
    return null;
  };
}

/** The proven Run of `instance-1`, Codex:7 in channel-1, as the append reads it. */
const provenRunRow = (extra = {}) => ({ owner_user_id: "owner-1", channel_id: "channel-1",
  run_status: "running", instance_status: "busy", instance_channel_id: "channel-1",
  channel_instance_id: "7", metadata_json: { executionKey: "execution-1" }, ...extra });

test("PostgreSQL sender identity: ordinary Agent", async () => {
  const calls = [];
  const observations = [];
  const targetChannel = "channel-1";
  const database = agentAppendDatabase({ calls, sequenceChannelId: targetChannel, commitChannelId: "channel-1",
    rows: (query) => query.name === "message_append_run_proof_v3" ? [provenRunRow()] : agentChannelRows(query) });
  const append = postgresMessageAppend({
    RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true",
    POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE: "1",
    RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (point) => observations.push(point) },
  }, targetChannel, {
    commandId: "command-1", messageId: "message-1", channelId: targetChannel,
    body: "hello", principal: { kind: "agent", id: "instance-1" },
    agentSendFingerprint: "1".repeat(64), // Untrusted command metadata is not HTTP evidence.
    agentRunProof: {
      runId: "run-1", executionKey: "execution-1", instanceId: "instance-1",
    },
    senderSnapshot: {
      identityId: "attacker", instanceId: "attacker", channelInstanceId: "999",
      label: "Attacker:999", goal: { status: "working", summary: "Review" },
      unreviewed: "discard me",
      registration: { ownerUserId: "attacker", machineId: "attacker", harness: "codex" },
      xmatrixManagementDelegate: { agentId: "attacker" }, managementActivityKind: "focus-action",
    },
  }, {
    database, spaceId: "space-1",
    agentSendFingerprint: "2".repeat(64),
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });
  const result = await append;
  assert.equal(result.agentSendFingerprint, "2".repeat(64));
  assert.equal(observations.length, 1);
  assert.equal(observations[0].blobs[1], "ok");
  assert.equal(observations[0].doubles.length, 8);
  assert.partialDeepStrictEqual(result.senderSnapshot, {
    identityId: "instance-1",
    agentId: "instance-1", instanceId: "instance-1",
    channelInstanceId: "7", instanceLabel: "Codex:7",
    label: "Codex:7",
    goal: { status: "working", summary: "Review" },
  });
  assert.equal(result.senderSnapshot.unreviewed, undefined);
  assert.deepEqual(result.senderSnapshot.registration, {
    ownerUserId: "owner-1", machineId: "machine-1", harness: "codex",
  });
  assert.equal(result.senderSnapshot.managementActivityKind, undefined);
  // A forged xMatrix persona in the caller's overlay never survives.
  assert.equal(result.senderSnapshot.xmatrixManagementDelegate, undefined);
});

for (const presentation of [null, {
  model: "gpt-6-astra", effort: "high",
  statusChips: [{ id: "repo", label: "Repository", value: "runtime/guess" },
    { id: "model", label: "Model", value: "gpt-6-astra" }],
}, {
  model: "claude-fable-5-2", effort: "high",
  models: [{ id: "claude-fable-5-2", model: "claude-fable-5-2", displayName: "Fable 5.2" }],
  statusChips: [{ id: "repo", label: "Repository", value: "runtime/guess" },
    { id: "model", label: "Model", value: "claude-fable-5-2" }],
}]) test(`a committed Agent message names its Run repository ${presentation?.models ? "and resolves its model label from retained catalog" : presentation ? "over stale Instance tags" : "before presentation arrives"}`, async () => {
  /* The header's tags died on this exact path and nothing caught it: the only
     guard quoted the route's source text, and the one end-to-end test runs on
     the Durable Object authority, where the read was never gated off. So assert
     the committed snapshot itself, on the PostgreSQL path, with a fake row.

     The row wins key by key, and the caller's overlay survives only where the
     row carries nothing -- an Instance whose first message outruns its first
     presentation write still stamps a header. */
  const database = agentAppendDatabase({ sequenceChannelId: "channel-1", rows: (query) =>
    query.name === "message_append_run_proof_v3" ? [provenRunRow({ presentation_json: presentation,
      metadata_json: { executionKey: "execution-1",
        remoteRepo: "https://user:private@github.com/LambdaLabsHQ/xmatrix.git?secret=hidden" },
    })] : agentChannelRows(query) });
  const result = await postgresMessageAppend({}, "channel-1", {
    commandId: "command-presentation-1", messageId: "message-presentation-1",
    channelId: "channel-1", body: "tagged", principal: { kind: "agent", id: "instance-1" },
    agentRunProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
    senderSnapshot: {
      // Stale against the row, and therefore must lose.
      model: "gpt-5",
      // Absent from the row, and therefore must survive.
      gitBranch: "feat/hub-instance-presentation-row",
      statusChips: [{ id: "repo", label: "Repository", value: "caller/guess" }],
    },
  }, {
    database, spaceId: "space-1",
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });

  const expectedModel = presentation ? presentation.model : "gpt-5";
  const expectedModelChip = presentation?.models ? "Fable 5.2" : presentation?.model;
  assert.equal(result.senderSnapshot.model, expectedModel);
  assert.equal(result.senderSnapshot.effort, presentation ? "high" : undefined);
  assert.deepEqual(result.senderSnapshot.statusChips,
    [{ id: "repo", label: "Repository", value: "LambdaLabsHQ/xmatrix" },
      ...(expectedModelChip ? [{ id: "model", label: "Model", value: expectedModelChip }] : [])]);
  assert.equal(result.senderSnapshot.gitBranch, "feat/hub-instance-presentation-row");
});

test("Message attachments require the PostgreSQL binding", async () => {
  assert.equal((await postgresMessageAttachmentAuthorityRequest({}, {})).status, 503);
});

test("PostgreSQL message attachment authority uses the fleet-routed database", async () => {

  const calls = [];
  const database = recordingDatabase((query) => {
    if (query.name === "channel_space_directory_resolve_placed_v1") {
      return [{
        channel_id: "c", space_id: "s", shard_id: "shard-1",
        placement_epoch: 2, entity_version: 1,
        placement_space_id: "s", placement_shard_id: "shard-1",
        placement_placement_epoch: 2, placement_state: "active",
        placement_target_shard_id: null, placement_plan_class: "shared",
      }];
    }
    if (query.name === "space_placement_resolve_v1") throw new Error("Query read timeout");
    return [];
  }, calls);
  let closed = false;
  database.openSession = () => database;
  database.close = async () => { closed = true; };
  const response = await postgresMessageAttachmentAuthorityRequest({
    RELAY_POSTGRES: { connectionString: "postgres://directory" },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://shard-1" },
    RELAY_POSTGRES_SHARD_1_ID: "shard-1",
  }, {
    channelId: "c", messageId: "m", attachmentId: "a",
    principal: { kind: "user", id: "u" },
  }, { database });
  assert.equal(response.status, 404, "the routed request reaches the capability check");
  assert.deepEqual(calls.filter((call) => call.operation).map((call) => call.placement),
    [undefined, { spaceId: "s", shardId: "shard-1", placementEpoch: 2 }]);
  assert.equal(closed, true);
});

test("PostgreSQL Message failures are fail-closed", async () => {
  const response = postgresMessageErrorResponse(new Error("postgres unavailable"));
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: "PostgreSQL message request failed",
    code: "postgres_message_authority_internal_error",
    retryable: false,
  });
});

test("a message request for a Channel that does not exist answers 404, not a failed request", async () => {
  const session = {
    cacheMode: "disabled",
    openSession() { return session; },
    async close() {},
    async transaction(_context, callback) {
      return callback({ async query() { return []; } });
    },
  };
  const failure = await postgresMessageHistory({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, {
    channelId: "no-such-channel", limit: 10, principal: { kind: "agent", id: "instance-1" },
  }, { database: session }).then(() => undefined, (error) => error);
  assert.ok(failure, "history of an unknown Channel must not succeed");
  const response = postgresMessageErrorResponse(failure);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    error: "Channel not found", code: "channel_not_found", retryable: false,
  });
});

test("PostgreSQL history maps its bounded Thread summary onto the canonical message", () => {
  const message = postgresProductMessage({
    messageId: "root-1", channelId: "parent-1", sequence: 7,
    senderKind: "user", senderId: "user-1", sentAt: "2026-09-02T00:00:00.000Z",
    threadSummary: {
      channelId: "thread-1", updatedAt: "2026-09-02T01:00:00.000Z", replyCount: 1,
      replies: [{
        messageId: "reply-1", channelId: "thread-1", sequence: 2,
        senderKind: "user", senderId: "user-2", sentAt: "2026-09-02T01:00:00.000Z",
      }],
    },
  });

  assert.deepEqual({ ...message.thread, replies: undefined }, {
    channelId: "thread-1", updatedAt: "2026-09-02T01:00:00.000Z", replyCount: 1,
    replies: undefined,
  });
  assert.partialDeepStrictEqual(message.thread.replies[0], {
    messageId: "reply-1", channelId: "thread-1", sequence: 2,
  });
});

test("a recalled message is presented under its author's name, not a raw id", () => {
  const base = { channelId: "c", sequence: 3, sentAt: "2026-09-28T19:00:00.000Z",
    recalledAt: "2026-09-28T19:01:00.000Z" };
  const agent = postgresProductMessage({ ...base, messageId: "a", senderKind: "agent",
    senderId: "birth-channel:8", tombstoneSender: { label: "claude:8", name: "claude",
      agentName: "claude", instanceId: "birth-channel:8", channelInstanceId: "8", instanceLabel: "claude:8" } });
  assert.partialDeepStrictEqual(agent, { body: "", recalledAt: base.recalledAt,
    from: { kind: "agent", label: "claude:8", agentName: "claude", instanceId: "birth-channel:8" } });
  const human = postgresProductMessage({ ...base, messageId: "h", senderKind: "user",
    senderId: "user-1", tombstoneSender: { label: "Yiming Hu", name: "Yiming Hu", userId: "user-1" } });
  assert.partialDeepStrictEqual(human.from, { kind: "user", label: "Yiming Hu", userId: "user-1",
    identityId: "user:user-1" });
  // An author the shard can no longer resolve keeps its stable id.
  const unknown = postgresProductMessage({ ...base, messageId: "u", senderKind: "user", senderId: "gone" });
  assert.equal(unknown.from.label, "gone");
});

test("a recalled message no longer names the files it carried", () => {
  const attachments = [{ id: "a1", name: "salaries.xlsx", mimeType: "text/plain", size: 3,
    version: 1, contentHash: "a".repeat(64) }];
  const recalled = postgresProductMessage({ messageId: "r", channelId: "c", sequence: 1,
    sentAt: "2026-10-08T04:46:00.000Z", recalledAt: "2026-10-08T04:47:00.000Z", attachments });
  assert.deepEqual(recalled.attachments, []);
  const kept = postgresProductMessage({ messageId: "k", channelId: "c", sequence: 2,
    sentAt: "2026-10-08T04:46:00.000Z", attachments });
  assert.equal(kept.attachments[0].name, "salaries.xlsx");
});

test("PostgreSQL history supplies attachment kinds and exact copy coordinates to CLI and Web", () => {
  const attachments = [
    ["image/png", "image"], ["video/mp4", "video"],
    ["text/markdown", "markdown"], ["application/pdf", "file"],
  ].map(([mimeType]) => ({
    id: mimeType, name: "attachment", mimeType, size: 3, version: 4,
    channelId: "parent", messageId: "original", contentHash: "a".repeat(64),
  }));
  const message = postgresProductMessage({
    messageId: "thread-root:thread-1", channelId: "thread-1", attachments,
    threadSummary: { channelId: "nested", updatedAt: "2026-09-10", replyCount: 1,
      replies: [{ channelId: "nested", messageId: "reply-1", attachments }] },
  });
  assert.deepEqual(message.attachments.map((attachment) => attachment.kind),
    ["image", "video", "markdown", "file"]);
  assert.partialDeepStrictEqual(message.attachments[0], {
    channelId: "thread-1", messageId: "thread-root:thread-1", version: 4,
  });
  assert.equal(message.thread.replies[0].attachments[0].messageId, "reply-1");
  assert.equal(attachments[0].messageId, "original");
});

function acknowledgeDatabase() {
  const writes = [];
  return {
    writes,
    cacheMode: "disabled",
    openSession() { return this; },
    async close() {},
    async transaction(_context, callback) {
      return callback({ async query(query) {
        if (query.name === "channel_space_directory_resolve_v2") return [{
          channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0",
          placement_epoch: 1, entity_version: 1,
        }];
        if (query.name === "space_placement_resolve_v1") return [{
          space_id: "space-1", shard_id: "shard-0", placement_epoch: 1,
          state: "active", plan_class: "shared",
        }];
        if (query.name?.startsWith("channel_capability_message_")) return [{
          channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {},
        }];
        if (query.name === "message_ack_head_v1") return [{ sequence: 9 }];
        if (query.name === "message_ack_target_v1") return [{ sequence: 4 }];
        if (query.name === "message_ack_idempotency_write_v2") writes.push(query);
        return [];
      } });
    },
  };
}

test("PostgreSQL ACK accepts omitted sequence and binds a message-id target in its digest", async () => {
  const db = acknowledgeDatabase();
  const base = { commandId: "ack-1", principal: { kind: "agent", id: "instance-1" } };
  const latest = await postgresMessageAcknowledge({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, "channel-1", base, { database: db });
  assert.equal(latest.ackedSequence, 9);
  const addressed = await postgresMessageAcknowledge({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, "channel-1",
    { ...base, commandId: "ack-2", messageId: "summon-message" }, { database: db });
  assert.equal(addressed.ackedSequence, 4);
  assert.notEqual(db.writes[0].values[2], db.writes[1].values[2]);
  const explicit = await postgresMessageAcknowledge({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, "channel-1",
    { ...base, commandId: "ack-3", sequence: 3 }, { database: db });
  assert.equal(explicit.ackedSequence, 3);
  const { createHash } = await import("node:crypto");
  const expected = createHash("sha256").update(
    '{"channelId":"channel-1","principal":{"id":"instance-1","kind":"agent"},"sequence":3}',
  ).digest("hex");
  assert.equal(db.writes[2].values[2], expected);
});

function crossChannelAppendDatabase(calls) {
  const run = {
    owner_user_id: "owner-1", channel_id: "channel-home",
    run_status: "running", instance_status: "busy", instance_channel_id: "channel-home",
    channel_instance_id: "3", metadata_json: { executionKey: "execution-1" },
  };
  return agentAppendDatabase({ calls, sequenceChannelId: "channel-away", rows: (query) => {
    if (query.name === "message_append_run_proof_v3") return [run];
    if (query.name === "agent_channel_registered_run_access_v2") return [{
      owner_user_id: "owner-1", channel_id: "channel-home", status: "running",
      metadata_json: { executionKey: "execution-1" }, instance_channel_id: "channel-home",
    }];
    if (query.name?.startsWith("channel_capability_")) return [{
      channel_id: "channel-away", space_id: "space-1", mode: "open", metadata_json: {},
      version: 1, archived_at: null,
    }];
    if (query.name === "message_append_run_origin_v1") return [{ source_message_id: "asked-1" }];
    if (query.name === "message_sender_agent_identity_v3") return [{
      instance_id: "instance-1", name: "claude", runtime: "claude",
      owner_user_id: "owner-1", owner_email: "owner@example.test", metadata_json: {}, version: 1,
    }];
    return agentChannelRows(query, { run, channelId: "channel-away", originMessageId: "asked-1" });
  } });
}

test("an Agent message written outside its own Channel is committed as a link to where it came from", async () => {
  const calls = [];
  const result = await postgresMessageAppend({}, "channel-away", {
    commandId: "command-link-1", messageId: "message-link-1", channelId: "channel-away",
    body: "can someone here confirm the schema?", principal: { kind: "agent", id: "instance-1" },
    agentRunProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
    // A Run cannot choose its own origin.
    senderSnapshot: { originChannelId: "channel-forged", originMessageId: "forged" },
  }, {
    database: crossChannelAppendDatabase(calls), spaceId: "space-1",
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });
  assert.equal(result.senderSnapshot.originChannelId, "channel-home");
  assert.equal(result.senderSnapshot.originMessageId, "asked-1");
  assert.equal(result.senderSnapshot.instanceLabel, "claude:3");
  const insert = calls.find((query) => query.name === "message_append_commit_facts_v6");
  assert.deepEqual(insert.values.slice(21, 24), ["channel-home", "asked-1", "run-1"]);
});

test("a reply to a link is relayed into the link's Channel as work, once, under the link owner", async () => {
  const { crossChannelReplyOrigin, relayCrossChannelReply } =
    await import("../src/product-cross-channel-reply.ts");
  assert.equal(crossChannelReplyOrigin({ channelId: "a", messageId: "m" }), undefined,
    "a relay without the owner whose authority it needs is not a relay");
  assert.deepEqual(crossChannelReplyOrigin({ channelId: "a", messageId: "m", ownerUserId: "o",
    replier: { kind: "user", label: "Ada", agentId: "x", instanceId: "y",
      registration: { ownerUserId: "forged", machineId: "other", harness: "codex" } } }).replier,
    { kind: "user", label: "Ada" }, "only an Agent replier names an Instance");
  const registration = { ownerUserId: "reply-owner", machineId: "server", harness: "claude" };
  assert.deepEqual(crossChannelReplyOrigin({ channelId: "a", messageId: "m", ownerUserId: "o",
    replier: { kind: "agent", label: "claude:2", registration } }).replier.registration, registration);
  const appended = [];
  await relayCrossChannelReply({
    env: {}, channelId: "channel-away", messageId: "reply-9", body: "yes, v84 is live",
    origin: { channelId: "channel-home", messageId: "link-1", ownerUserId: "owner-1",
      replier: { registration, kind: "agent", label: "claude:2", avatarUrl: "https://a/claude.png",
        agentId: "agent-7", instanceId: "channel-home:2" },
      requesterInstanceId: "channel-home:1" },
  }, {
    append: async (_env, channelId, command) => {
      appended.push({ channelId, command });
      return Response.json({ sequence: 12, committedAt: "2026-09-25T15:00:00.000Z" });
    },
  });
  assert.equal(appended.length, 1);
  const [{ channelId, command }] = appended;
  assert.equal(channelId, "channel-home");
  assert.equal(command.messageId, "link-reply:reply-9", "a retried post-commit appends the same message");
  assert.equal(command.commandId, command.messageId);
  assert.deepEqual(command.principal, { kind: "user", id: "owner-1" });
  assert.equal(command.residual.appMetadata.xmatrixProvenance, "cross_channel_reply",
    "never a system fact, which an Agent would read as context instead of work");
  assert.deepEqual(command.residual.appMetadata.crossChannelReply,
    { sourceChannelId: "channel-away", sourceMessageId: "reply-9", linkMessageId: "link-1",
      replierKind: "agent", replierRegistration: registration, replierAgentId: "agent-7", replierInstanceId: "channel-home:2",
      requesterInstanceId: "channel-home:1" },
    "where it was written lives in metadata, resolved per reader; the replying Instance is skipped live");
  assert.equal(command.body, "yes, v84 is live", "the reply reads as itself, with no relay preamble");
  assert.equal(command.senderSnapshot.label, "claude:2", "the relay shows who answered");
  assert.equal(command.senderSnapshot.avatarUrl, "https://a/claude.png");
  assert.equal(command.senderSnapshot.userId, "owner-1", "under the link owner's identity");
});

test("a relay whose replier is unknown keeps the xMatrix system face", async () => {
  const { crossChannelReplySenderSnapshot } = await import("../src/product-cross-channel-reply.ts");
  assert.equal(crossChannelReplySenderSnapshot("owner-1", undefined).label, "xMatrix");
  const noFace = crossChannelReplySenderSnapshot("owner-1", { kind: "user", label: "Ada" });
  assert.equal(noFace.label, "Ada");
  assert.equal(noFace.avatarUrl, undefined, "never the xMatrix avatar on a person's reply");
});

test("a rejected relay fails loudly instead of pretending the reply arrived", async () => {
  const { relayCrossChannelReply } = await import("../src/product-cross-channel-reply.ts");
  await assert.rejects(relayCrossChannelReply({
    env: {}, channelId: "channel-away", messageId: "reply-9", body: "hi",
    origin: { channelId: "channel-home", messageId: "link-1", ownerUserId: "owner-1" },
  }, {
    append: async () => Response.json({ error: "Channel is archived" }, { status: 409 }),
  }), /rejected \(409\): Channel is archived/u);
});

test("a message the Hub writes itself is delivered live after it commits", async () => {
  const { deliverCommittedProductMessage } = await import("../src/product-message-append.ts");
  const published = [];
  const command = { messageId: "system:1", body: "@codex stopped.", principal: { kind: "user", id: "owner-1" },
    senderSnapshot: { kind: "user", label: "xMatrix", userId: "owner-1" },
    residual: { appMetadata: { xmatrixProvenance: "system_fact" }, replyToMessageId: "m-0" } };
  await deliverCommittedProductMessage({}, "channel-1", command, {
    sequence: 7, committedAt: "2026-09-25T15:00:00.000Z", entityVersion: 1, bodyHash: "b".repeat(64),
  }, async (_env, _waitUntil, channelId, payload) => { published.push({ channelId, payload }); });
  assert.equal(published.length, 1);
  const [{ channelId, payload }] = published;
  assert.equal(channelId, "channel-1");
  assert.equal(payload.messageId, "system:1");
  assert.equal(payload.sequence, 7);
  assert.equal(payload.body, "@codex stopped.");
  assert.equal(payload.from.label, "xMatrix");
  assert.equal(payload.replyToMessageId, "m-0");
  assert.deepEqual(payload.metadata, { xmatrixProvenance: "system_fact" });

  // A failed delivery never fails the append that already committed.
  await deliverCommittedProductMessage({}, "channel-1", command, { sequence: 7 },
    async () => { throw new Error("runtime down"); });
  // Nothing to deliver without a committed sequence.
  let called = false;
  await deliverCommittedProductMessage({}, "channel-1", command, {}, async () => { called = true; });
  assert.equal(called, false);
});

test("xMatrix's own message is committed as system:xmatrix, authorized by the Human principal", async () => {
  let sourceCurrent = false;
  const open = openAppendRows("channel-1");
  const database = agentAppendDatabase({ sequenceChannelId: "channel-1", rows(query) {
    if (query.name === "message_invocation_norn_delivery_v1") return [];
    if (query.name !== "message_invocation_first_message_summon_v3") return open(query);
    assert.deepEqual(query.values, ["space-1", "channel-1", "xmatrix-summon:first", "author"]);
    return sourceCurrent ? [{ present: 1 }] : [];
  } });
  const append = (extra = {}) => postgresMessageAppend({}, "channel-1", {
    commandId: "command-xmatrix-1", messageId: "xmatrix-summon:first", channelId: "channel-1",
    body: "@codex", principal: { kind: "user", id: "author" }, xmatrixAuthor: true, ...extra,
  }, { database, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } });
  await assert.rejects(append(), error => error.code === "invocation_source_unavailable");
  sourceCurrent = true;
  const result = await append();
  assert.partialDeepStrictEqual(result.senderSnapshot, { identityId: "system:xmatrix", kind: "system", label: "xMatrix" });
  assert.partialDeepStrictEqual(postgresProductMessage({ messageId: "m", channelId: "channel-1", sequence: 2,
    senderKind: "system", senderId: "xmatrix", sentAt: "2026-10-04T00:00:00.000Z", tombstoneSender: undefined }).from,
  { kind: "system", identityId: "xmatrix" });
  await assert.rejects(append({ appAuthorId: "github" }), error => error.code === "invalid_command");
  await assert.rejects(append({ senderId: "someone" }), error => error.code === "invalid_command");
});

test("app-authored messages without structured presentation metadata are rejected fail-closed at the persistence boundary", async () => {
  const { EVENT_CARD_METADATA_KEY, genericConnectorEventCard } = await import("@xmatrix/protocol");
  const database = agentAppendDatabase({ sequenceChannelId: "channel-1", rows: openAppendRows("channel-1") });
  const appendApp = (extra = {}) => postgresMessageAppend({}, "channel-1", {
    commandId: `cmd-app-${crypto.randomUUID()}`,
    messageId: `app:github:${crypto.randomUUID()}:channel-1`,
    channelId: "channel-1",
    body: "GitHub release xMatrix v5.0.5-beta.18 in [LambdaLabsHQ/xmatrix](https://github.com/LambdaLabsHQ/xmatrix): published.",
    principal: { kind: "user", id: "author" },
    appAuthorId: "github",
    ...extra,
  }, { database, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } });

  await assert.rejects(appendApp(), (error) => error.code === "invalid_app_message_presentation");
  await assert.rejects(appendApp({ residual: { appMetadata: {} } }), (error) => error.code === "invalid_app_message_presentation");

  const card = genericConnectorEventCard({
    providerId: "github",
    providerLabel: "GitHub · LambdaLabsHQ/xmatrix",
    title: "Release xMatrix v5.0.5-beta.18 · published",
    url: "https://github.com/LambdaLabsHQ/xmatrix/releases/tag/xmatrix-v5.0.5-beta.18",
  });
  const committed = await appendApp({ residual: { appMetadata: { [EVENT_CARD_METADATA_KEY]: card } } });
  assert.partialDeepStrictEqual(committed.senderSnapshot, { identityId: "app:github", kind: "app", label: "GitHub" });
});

test("an imported message keeps its Slack author and time, and mentions nobody", async () => {
  const calls = [];
  const database = agentAppendDatabase({ calls, sequenceChannelId: "channel-1", rows: openAppendRows("channel-1") });
  const author = { source: "slack", id: "U123", name: "Ada Lovelace", email: "ada@example.com",
    avatarUrl: "https://avatars.slack-edge.com/ada.png" };
  const append = (extra = {}) => postgresMessageAppend({}, "channel-1", {
    commandId: "command-slack-1", messageId: "slack-message:job:0:0", channelId: "channel-1",
    body: "@codex /stop all", principal: { kind: "user", id: "importer" },
    sentAt: "2021-03-04T05:06:07.890Z", importedAuthor: author, ...extra,
  }, { database, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } });
  const result = await append();
  assert.partialDeepStrictEqual(result.senderSnapshot, { identityId: "user:slack:U123", kind: "user",
    label: "Ada Lovelace", email: "ada@example.com", avatarUrl: "https://avatars.slack-edge.com/ada.png" });
  assert.equal(result.committedAt, "2021-03-04T05:06:07.890Z");
  assert.equal(result.attentionTargetCount, 0, "history replays what was said elsewhere: it mentions no one");
  assert.ok(calls.filter((query) => /attention|agent_target|stop/u.test(query.name ?? ""))
    .every((query) => !JSON.stringify(query.values ?? []).includes("@codex")));
  await assert.rejects(append({ appAuthorId: "github" }), error => error.code === "invalid_command");
  await assert.rejects(append({ principal: { kind: "agent", id: "agent-1" } }), error => error.code === "invalid_command");
});

test("postgresMessageUpdateWorkActivity updates in-progress work monotonically and returns null when absent", async () => {
  const { prepareRelayV2MessageRecord, RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION } = await import(
    "../src/relay-v2-message-record.ts"
  );
  const { base64UrlEncodeBytes } = await import("../src/relay-v2-primitives.ts");
  const { CHANNEL_ACTIVITY_MESSAGE_KIND, CHANNEL_ACTIVITY_PROVENANCE } = await import("@xmatrix/protocol");

  const encodeActivity = async (activity, entityVersion = 1) => {
    const prepared = await prepareRelayV2MessageRecord({
      messageId: "work-1", channelId: "channel-1", timelineSequence: 4,
      senderKind: "agent", senderId: "agent-1", messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION, entityVersion,
      sentAt: "2026-12-01T18:00:00.000Z", body: "Worked for 2s · 1 action",
      senderSnapshot: { identityId: "agent-1", kind: "agent", label: "antigravity", userId: "owner" },
      residual: { appMetadata: { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: activity } },
    });
    return {
      message_id: "work-1", channel_id: "channel-1", timeline_sequence: 4, entity_version: entityVersion,
      author_kind: "agent", author_id: "agent-1", message_kind: CHANNEL_ACTIVITY_MESSAGE_KIND,
      content_hash: prepared.bodyHash, payload_kind: "inline", payload_ref: "inline:1",
      reactions_json: [], annotations_json: [], attachments_json: [],
      sent_at: "2026-12-01T18:00:00.000Z", edited_at: null, recalled_at: null, deleted_at: null,
      updated_at: "2026-12-01T18:00:00.000Z", search_rank_sequence: 4,
      codec_id: prepared.codecId, payload_schema_version: prepared.payloadSchemaVersion,
      field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
      payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      body_hash: prepared.bodyHash, sender_snapshot_digest: prepared.senderSnapshotDigest,
      record_digest: prepared.recordDigest, record_encoded_bytes: prepared.recordEncodedBytes,
    };
  };

  let storedRow = null;
  let updates = 0;
  let contentRevisionBumps = 0;
  const database = sessionAuthorityDatabase((query) => {
    const registered = registeredRunRows(query);
    if (registered) return registered;
    if (query.name === "agent_channel_registered_run_access_v2") return [{ owner_user_id: "owner-1",
      channel_id: "channel-1", instance_channel_id: "channel-1", status: "running", metadata_json: { executionKey: "execution-1" } }];
    if (query.name === "channel_space_directory_resolve_v2") {
      return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
    }
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (query.name?.startsWith("channel_capability_message_")) {
      return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }];
    }
    if (query.name === "message_mutation_candidate_read_v1" || query.name === "message_mutation_candidate_lock_v1") {
      return storedRow ? [storedRow] : [];
    }
    if (query.name === "message_mutation_content_revision_v2" || query.name === "message_mutation_finalize_v1") {
      contentRevisionBumps += 1;
      return [{ content_revision: contentRevisionBumps }];
    }
    if (query.name === "message_edit_update_v1") {
      updates += 1;
      storedRow = {
        ...storedRow,
        entity_version: query.values[3],
        edited_at: query.values[5],
        payload_bundle_base64: query.values[9],
      };
      return [{ message_id: "work-1" }];
    }
    return [];
  });

  const step1 = { tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" };
  const step2 = { tool: "Edit", detail: "a.ts", diff: "-old\n+new", at: "2026-12-01T18:00:04Z" };
  const deps = { database, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } };
  const call = (commandId, activity) => postgresMessageUpdateWorkActivity({ RELAY_POSTGRES_SHARD_ID: "shard-0" }, {
    commandId, channelId: "channel-1", messageId: "work-1",
    principal: { kind: "agent", id: "agent-1",
      writeProof: { runId: "run-1", instanceId: "agent-1", executionKey: "execution-1" } }, activity,
  }, deps);

  // Absent message returns null so the caller appends it.
  assert.equal(await call("c-0", { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:02Z", inProgress: true, steps: [step1] }), null);

  // Existing in-progress row updates in place with step2 + diff without bumping content_revision.
  storedRow = await encodeActivity({ kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:02Z", inProgress: true, steps: [step1] }, 1);
  const cp2 = await call("c-1", { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", inProgress: true, steps: [step1, step2] });
  assert.equal(updates, 1);
  assert.equal(contentRevisionBumps, 0);
  assert.equal(cp2.contentRevision, undefined);
  assert.equal(cp2.editedMessage.metadata.xmatrixActivity.steps[1].diff, "-old\n+new");

  // Shorter stale checkpoint is ignored without writing.
  const stale = await call("c-2", { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:03Z", inProgress: true, steps: [step1] });
  assert.equal(stale.unchanged, true);
  assert.equal(updates, 1);
  assert.equal(contentRevisionBumps, 0);

  // Finalizing removes inProgress and bumps content_revision once so caches converge.
  const done = await call("c-3", { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:09Z", steps: [step1, step2] });
  assert.equal(updates, 2);
  assert.equal(contentRevisionBumps, 1);
  assert.equal(done.contentRevision, 1);
  assert.equal(done.editedMessage.metadata.xmatrixActivity.inProgress, undefined);

  const afterDone = await call("c-4", { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:05Z", inProgress: true, steps: [step1, step2] });
  assert.equal(afterDone.unchanged, true);
  assert.equal(updates, 2);
});

function makeStoredEditCandidateRow({
  messageId, sequence, entityVersion, sentAt, prepared, base64UrlEncodeBytes,
}) {
  return {
    message_id: messageId, channel_id: "channel-1", timeline_sequence: sequence, entity_version: entityVersion,
    author_kind: "user", author_id: "user-1", message_kind: "xmatrix.message.text",
    content_hash: prepared.bodyHash, payload_kind: "inline", payload_ref: `inline:${entityVersion}`,
    reactions_json: [], annotations_json: [], attachments_json: [],
    sent_at: sentAt, edited_at: null, recalled_at: null, deleted_at: null,
    updated_at: sentAt, search_rank_sequence: sequence,
    codec_id: prepared.codecId, payload_schema_version: prepared.payloadSchemaVersion,
    field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    body_hash: prepared.bodyHash, sender_snapshot_digest: prepared.senderSnapshotDigest,
    record_digest: prepared.recordDigest, record_encoded_bytes: prepared.recordEncodedBytes,
  };
}

function baseChannelAuthorityRows(query, entityVersion = 1) {
  if (query.name === "channel_space_directory_resolve_v2") {
    return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-0", placement_epoch: 1, entity_version: entityVersion }];
  }
  if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
  if (query.name?.startsWith("channel_capability_message_")) {
    return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }];
  }
  return null;
}

test("single persistence boundary rejects retired imperative controls before DB write on both append and edit", async () => {
  const { prepareRelayV2MessageRecord, RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION } = await import(
    "../src/relay-v2-message-record.ts"
  );
  const { base64UrlEncodeBytes } = await import("../src/relay-v2-primitives.ts");

  let appendQueries = 0;
  const untouchedDb = sessionAuthorityDatabase(() => {
    appendQueries += 1;
    throw new Error("DB must not be touched when retired control syntax is rejected at admission");
  });

  for (const body of ["@grok:1:stop", "/stop all", "@claude:1:reborn", "@claude:1:handoff:@auto", "@claude:1 /model opus"]) {
    await assert.rejects(
      postgresMessageAppend(
        {},
        "channel-1",
        {
          commandId: "cmd-reject-1",
          messageId: "msg-reject-1",
          channelId: "channel-1",
          body,
          principal: { kind: "agent", id: "antigravity" },
        },
        { database: untouchedDb, spaceId: "space-1" },
      ),
      (error) => error.code === "retired_control_syntax" && error.status === 400,
    );
  }
  assert.equal(appendQueries, 0, "retired controls must fail closed before opening any DB query");

  // Edit mutation must also reject retired imperative controls before persisting message_edit_update_v1.
  const prepared = await prepareRelayV2MessageRecord({
    messageId: "msg-edit-1",
    channelId: "channel-1",
    timelineSequence: 2,
    senderKind: "user",
    senderId: "user-1",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt: "2026-12-05T17:00:00.000Z",
    body: "Initial declarative text",
    senderSnapshot: { identityId: "user:user-1", kind: "user", label: "Daniel", userId: "user-1" },
  });
  let editUpdates = 0;
  const candidateRow = makeStoredEditCandidateRow({
    messageId: "msg-edit-1", sequence: 2, entityVersion: 1, sentAt: "2026-12-05T17:00:00.000Z", prepared, base64UrlEncodeBytes,
  });
  const editDb = sessionAuthorityDatabase((query) => {
    const base = baseChannelAuthorityRows(query, 1);
    if (base) return base;
    if (query.name === "message_mutation_candidate_read_v1" || query.name === "message_mutation_candidate_lock_v1") {
      return [candidateRow];
    }
    if (query.name === "message_edit_update_v1") {
      editUpdates += 1;
      return [{ message_id: "msg-edit-1" }];
    }
    return [];
  });

  await assert.rejects(
    postgresMessageMutation(
      { RELAY_POSTGRES_SHARD_ID: "shard-0" },
      "edit-message",
      {
        commandId: "cmd-edit-reject-1",
        channelId: "channel-1",
        messageId: "msg-edit-1",
        body: "@grok:1:stop",
        principal: { kind: "user", id: "user-1" },
      },
      { database: editDb, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } },
    ),
    (error) => error.code === "retired_control_syntax" && error.status === 400,
  );
  assert.equal(editUpdates, 0, "edit-message must reject retired control syntax before any UPDATE");
});

test("Phase 2 edit-message atomically settles recoveryOpIds, listSettledDocumentOpIds queries them, and stale cross-actor conflict prefers committed ours", async () => {
  const { prepareRelayV2MessageRecord, RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION } = await import(
    "../src/relay-v2-message-record.ts"
  );
  const { base64UrlEncodeBytes } = await import("../src/relay-v2-primitives.ts");

  const prepared = await prepareRelayV2MessageRecord({
    messageId: "msg-p2-1",
    channelId: "channel-1",
    timelineSequence: 3,
    senderKind: "user",
    senderId: "user-1",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 2,
    sentAt: "2026-12-11T03:00:00.000Z",
    body: "Committed human text",
    senderSnapshot: { identityId: "user:user-1", kind: "user", label: "Daniel", userId: "user-1" },
  });
  const candidateRow = makeStoredEditCandidateRow({
    messageId: "msg-p2-1", sequence: 3, entityVersion: 2, sentAt: "2026-12-11T03:00:00.000Z", prepared, base64UrlEncodeBytes,
  });

  const settledRows = new Set();
  let editUpdateCount = 0;
  const db = sessionAuthorityDatabase((query) => {
    const base = baseChannelAuthorityRows(query, 2);
    if (base) return base;
    if (
      query.name === "message_mutation_candidate_read_v1"
      || query.name === "message_mutation_candidate_lock_v1"
      || query.name === "block_revision_message_read_v1"
    ) {
      return [candidateRow];
    }
    if (query.name === "message_edit_update_v1") {
      editUpdateCount += 1;
      return [{ message_id: "msg-p2-1" }];
    }
    if (query.name === "document_settled_ops_insert_v1") {
      for (const opId of query.values[3]) settledRows.add(`${query.values[0]}:${query.values[1]}:${opId}`);
      return [];
    }
    if (query.name === "document_settled_ops_query_v1") {
      return query.values[2]
        .filter((opId) => settledRows.has(`${query.values[0]}:${query.values[1]}:${opId}`))
        .sort()
        .map((op_id) => ({ op_id }));
    }
    if (query.name === "channel_content_revision_bump_v1") return [{ content_revision: 5 }];
    return [];
  });
  const deps = { database: db, spaceId: "space-1", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } };

  // 1) Overlapping edits converge cleanly without throwing 409 edit_conflict_unmerged or conflict markers.
  const crossConverged = await postgresMessageMutation(
    { RELAY_POSTGRES_SHARD_ID: "shard-0" },
    "edit-message",
    {
      commandId: "cmd-p2-conflict-cross",
      channelId: "channel-1",
      messageId: "msg-p2-1",
      baseBody: "Original text",
      body: "Cross-actor converged edit",
      principal: { kind: "user", id: "user-2" },
    },
    deps,
  );
  assert.equal(crossConverged.editedMessage.body, "Cross-actor human converged edit");
  assert.equal(editUpdateCount, 1);

  // 2) Clean recovery edit atomically inserts into document_settled_ops and returns settledRecoveryOpIds.
  const cleanReceipt = await postgresMessageMutation(
    { RELAY_POSTGRES_SHARD_ID: "shard-0" },
    "edit-message",
    {
      commandId: "cmd-p2-clean-1",
      channelId: "channel-1",
      messageId: "msg-p2-1",
      baseBody: "Committed human text",
      body: "Committed human text 字",
      recoveryOpIds: ["orph-p2-1", "orph-p2-2"],
      principal: { kind: "user", id: "user-1" },
    },
    deps,
  );
  assert.equal(cleanReceipt.editedMessage.body, "Committed human text 字");
  assert.deepEqual(cleanReceipt.settledRecoveryOpIds, ["orph-p2-1", "orph-p2-2"]);
  assert.equal(editUpdateCount, 2);

  // 2b) Duplicate recoveryOpId under a different commandId (even mixed with new typing!) MUST fail closed
  //     with 409 recovery_op_already_settled BEFORE updating data.messages (zero a字字bc duplicate).
  await assert.rejects(
    () => postgresMessageMutation(
      { RELAY_POSTGRES_SHARD_ID: "shard-0" },
      "edit-message",
      {
        commandId: "cmd-p2-dup-mixed",
        channelId: "channel-1",
        messageId: "msg-p2-1",
        baseBody: "Committed human text",
        body: "Committed human text 字字 新输入",
        recoveryOpIds: ["orph-p2-1"],
        principal: { kind: "user", id: "user-1" },
      },
      deps,
    ),
    (err) =>
      err.code === "recovery_op_already_settled"
      && err.status === 409
      && Array.isArray(err.details?.settledRecoveryOpIds)
      && err.details.settledRecoveryOpIds.includes("orph-p2-1"),
  );
  assert.equal(editUpdateCount, 2, "duplicate recoveryOpId must be rejected BEFORE UPDATE data.messages");

  // 3) Reopen query returns ONLY truly settled ops.
  const queried = await postgresListSettledDocumentOpIds(
    { RELAY_POSTGRES_SHARD_ID: "shard-0" },
    {
      channelId: "channel-1",
      blockId: "msg-p2-1",
      principal: { kind: "user", id: "user-1" },
      opIds: ["orph-p2-1", "orph-unseen", "orph-p2-2"],
    },
    deps,
  );
  assert.deepEqual(queried.settledRecoveryOpIds, ["orph-p2-1", "orph-p2-2"]);
});

test("postgresMessageAppend persists command.afterMessageId in payload residual even when caller omits residual.afterMessageId", async () => {
  const calls = [];
  const database = agentAppendDatabase({
    calls,
    sequenceChannelId: "channel-1",
    commitChannelId: "channel-1",
    rows: (query) => {
      if (query.name === "message_append_run_proof_v3") return [provenRunRow()];
      if (query.name === "message_move_channel_lock_v1") return [{}];
      if (query.name === "message_block_position_anchor_v2") {
        return [{
          target_message_id: "comment-reply-16",
          resolved_parent_id: "parent-12",
          lo: "0000000000000000016",
          hi: null,
          max_sequence: 17,
        }];
      }
      return agentChannelRows(query);
    },
  });

  await postgresMessageAppend({}, "channel-1", {
    commandId: "command-after-residual-1",
    messageId: "reply-18",
    channelId: "channel-1",
    body: "streamed reply inside comment thread",
    afterMessageId: "comment-reply-16",
    principal: { kind: "agent", id: "instance-1" },
    agentRunProof: {
      runId: "run-1",
      executionKey: "execution-1",
      instanceId: "instance-1",
    },
  }, {
    database,
    spaceId: "space-1",
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });

  const commitQuery = calls.find((q) => q.name === "message_append_commit_facts_v6");
  assert.ok(commitQuery, "expected message_append_commit_facts_v6 insert");
  const product = postgresProductMessage({
    channelId: "channel-1",
    messageId: "reply-18",
    sequence: 18,
    entityVersion: 1,
    senderKind: "agent",
    senderId: "instance-1",
    sentAt: "2026-12-14T08:53:23.576Z",
    parentMessageId: "parent-12",
    codecId: commitQuery.values[10],
    payloadSchemaVersion: commitQuery.values[11],
    fieldPresenceBase64: commitQuery.values[12],
    payloadBundleBase64: commitQuery.values[13],
  });
  assert.equal(product.afterMessageId, "comment-reply-16");
  assert.equal(product.parentMessageId, "parent-12");
  assert.equal(product.body, "streamed reply inside comment thread");
});
