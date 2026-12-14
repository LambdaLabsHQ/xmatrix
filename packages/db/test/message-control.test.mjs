import assert from "node:assert/strict";
import test from "node:test";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";

import {
  isBillableMessage,
  MessageAuthorityError,
  PostgresMessageRepository,
} from "../dist/message-control.js";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { activePlacementRow, recordingDatabase as database } from "./recording-database.fixture.mjs";

function preparedMessage(overrides = {}) {
  return {
    codecId: "canonical-clone-cbor-v1",
    payloadSchemaVersion: 1,
    fieldPresenceBase64: "AA",
    payloadBundleBase64: "AA",
    bodyHash: "2".repeat(64),
    senderSnapshotDigest: "3".repeat(64),
    recordDigest: "4".repeat(64),
    recordEncodedBytes: 10,
    preview: { bodyPreview: "hello", senderSnapshot: { kind: "user", label: "User" } },
    ...overrides,
  };
}

function appendRequest(overrides = {}) {
  return {
    ...messageCommandFields(),
    sequence: 1,
    principal: { kind: "user", id: "user-1" },
    senderKind: "user",
    senderId: "user-1",
    messageKind: "xmatrix.message.text",
    sentAt: "2026-08-30T00:00:00.000Z",
    prepared: preparedMessage(),
    senderSnapshot: { userId: "user-1" },
    ...overrides,
  };
}

function appendPreflight(overrides = {}) {
  return {
    command_kind: null,
    request_digest: null,
    result_json: null,
    channel_id: "channel-1",
    channel_mode: "open",
    channel_metadata_json: {},
    channel_authorized: true,
    duplicate_exists: false,
    reservation_channel_id: "channel-1",
    reservation_sequence: 1,
    reservation_state: "reserved",
    reservation_fact_digest: null,
    ...overrides,
  };
}

function appendAgentAuthorize(overrides = {}) {
  const run = provenMessageRun(overrides.run);
  const owner = run.owner_user_id;
  const resources = { workspaces: [], models: [], capabilities: [] };
  return {
    run_json: run,
    binding_json: {
      space_id: "space-1", owner_user_id: owner, machine_id: "machine-1", harness: "codex",
      actor_user_id: owner, allocation_id: "allocation:run-1", authorization_digest: "a".repeat(64),
      grant_revision: 1, grant_execution_revision: 1, policy_revision: 1, policy_execution_revision: 1,
      requested_json: resources,
      ...overrides.binding,
    },
    members_json: overrides.members ?? [{ user_id: owner, role: "owner" }],
    access_json: {
      grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources,
      policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources,
      ...overrides.access,
    },
    actor_channel_authorized: true,
    target_agent_authorized: true,
    target_owner_authorized: true,
    source_agent_authorized: true,
    source_owner_authorized: true,
    duplicate_exists: false,
    reservation_channel_id: "channel-1",
    reservation_sequence: 1,
    reservation_state: "reserved",
    reservation_fact_digest: null,
    origin_message_id: null,
    ...overrides,
  };
}

function appendPublication(overrides = {}) {
  return {
    status: null,
    grace_until: null,
    seat_quantity: null,
    seat_count: null,
    prior_free_message_count: 0,
    free_message_count: 1,
    accepted: true,
    channel_id: "channel-1",
    sequence_confirmed: true,
    ...overrides,
  };
}

/** The fused commit and unmetered publication rows for an accepted append. */
function committedAppend(query, searchRank) {
  if (query.name === "message_append_commit_facts_v6") return [{
    search_rank: searchRank, content_revision: 0, channel_id: "channel-1",
  }];
  if (query.name === "message_append_publish_unmetered_v4") return [appendPublication({
    result_json: JSON.parse(query.values[4]),
  })];
  return undefined;
}

function provenMessageRun(overrides = {}) {
  return {
    owner_user_id: "owner-1",
    channel_id: "channel-1",
    run_status: "running",
    instance_status: "busy",
    instance_channel_id: "channel-1",
    channel_instance_id: "7",
    metadata_json: { executionKey: "execution-1" },
    ...overrides,
  };
}

function mutableMessageRow(overrides = {}) {
  return {
    space_id: "space-1",
    channel_id: "channel-1",
    message_id: "message-1",
    entity_version: 2,
    author_kind: "user",
    author_id: "user-1",
    deleted_at: null,
    ...overrides,
  };
}

function tombstoneRequest(overrides = {}) {
  return {
    ...messageCommandFields(),
    expectedEntityVersion: 1,
    principal: { kind: "user", id: "user-1" },
    kind: "delete",
    redactedContentHash: "2".repeat(64),
    ...overrides,
  };
}

test("append commits structured invocation intent with its source and excludes only its exact span from legacy resolution", async () => {
  const body = "@codex:new:org/repo fix @alice", bodyHash = await digestCanonicalCloneCborV1(body);
  const selection = { start: 0, end: 19, text: "@codex:new:org/repo",
    target: { kind: "capability", harness: "codex" } };
  selection.end = selection.text.length;
  const invocationSelections = { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: bodyHash,
    selections: [selection] };
  const db = database(query => placement(query) ?? (
    query.name === "message_append_preflight_v5"
      ? [appendPreflight()]
      : query.name === "registration_authority_active_v1" ? [{ mode: "composite" }]
      : query.name?.startsWith("channel_capability_runtime_")
        ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1, archived_at: null }]
      : query.name === "message_invocation_selection_authorize_v1" ? [{ harness: "codex" }]
      : query.name === "message_attention_candidates_v5" ? [
          { subject_id: "agent:codex-a", name: "codex" }, { subject_id: "agent:codex-b", name: "codex" },
          { subject_id: "user:alice", name: "alice" }]
      : query.name === "message_attention_authorize_v3" ? query.values[2].map(subject_id => ({ subject_id }))
      : query.name === "message_live_routing_v1"
        ? [{ recipient_count: "2", recipient_user_ids: ["alice", "bob"], instance_owner_user_ids: [],
          attention_summaries: [{ subject_id: "user:alice", unread_count: "1", message_id: "message-1", kind: "mention",
            timeline_sequence: "7", created_at: "2026-09-20T00:00:00.000Z", kinds: ["mention"] }] }]
      : (committedAppend(query, "pg:00000000000000000043") ?? [])));
  const input = appendRequest({
    sentAt: "2026-09-20T00:00:00.000Z",
    prepared: preparedMessage({ bodyHash }),
    attentionBody: body,
    invocationSelections,
  });
  const appended = await new PostgresMessageRepository(db).append(input);
  // Who it reaches is read in the append's own transaction, so it is delivered as it commits;
  // the stored receipt the sender gets back does not carry it.
  assert.deepEqual(appended.liveRouting, { recipientUserIds: ["alice", "bob"], recipientNotifications: [{
    userId: "alice", notification: { reason: "mention", attention: { channelId: "channel-1", unreadAttentionCount: 1,
      lastAttentionAt: "2026-09-20T00:00:00.000Z", lastMessageId: "message-1", lastMessageSequence: 7,
      primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: "2026-09-20T00:00:00.000Z" } } }],
    instanceOwnerUserIds: [] });
  const receipt = JSON.parse(db.calls.find(call => call.name === "message_append_publish_unmetered_v4").values[4]);
  assert.equal("liveRouting" in receipt, false);
  const commit = db.calls.find(call => call.name === "message_append_commit_facts_v6");
  assert.deepEqual(JSON.parse(commit.values[25]), { entityVersion: 1, bodyHash, targets: [], selections: invocationSelections });
  assert.deepEqual(JSON.parse(commit.values[28]), [{ subject_id: "user:alice", kind: "mention" }]);
  // A Hub-written card waits on a person it does not mention; only that row is marked.
  await new PostgresMessageRepository(db).append({ ...input, commandId: "command-card-wait",
    messageId: "message-card-wait", waitsOnUserIds: ["bob"] });
  const cardWait = db.calls.filter(call => call.name === "message_append_commit_facts_v6").at(-1);
  assert.deepEqual(JSON.parse(cardWait.values[28]), [{ subject_id: "user:alice", kind: "mention" },
    { subject_id: "user:bob", kind: "mention", waits: true }]);
  assert.equal(cardWait.values[29], false);
  await assert.rejects(() => new PostgresMessageRepository(db).append({ ...input,
    invocationSelections: { ...invocationSelections, sourceRevision: 2 } }), error => error.code === "invocation_selection_stale");
});

/** The fused history statement's one metadata row, joined to each page row. */
function historyPage(rows = [], meta = {}) {
  const head = { history_authorized: true, acknowledged_sequence: 0, content_revision: 0,
    history_head_sequence: 0, ...meta };
  const empty = { thread_channel_id: null, thread_updated_at: null, reply_count: null, reply_rows: null };
  return rows.length === 0
    ? [{ ...head, message_id: null, ...empty }]
    : rows.map((row) => ({ ...head, ...empty, ...row }));
}

test("Message history reads the fenced page in one statement of the request session", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_history_sequence_tail_v7"
      ? historyPage([], { acknowledged_sequence: 4, content_revision: 9, history_head_sequence: 17 })
      : []
  ));

  const result = await new PostgresMessageRepository(db).history({
    requestId: "history-1",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.deepEqual(result, {
    messages: [], hasMore: false, principalAckedSequence: 4, contentRevision: 9,
    historyHeadSequence: 17,
  });
  assert.equal(db.sessionOpens, 1);
  assert.equal(db.sessionCloses, 1);
  assert.deepEqual(db.calls.filter((call) => call.name).map((call) => call.name),
    ["space_placement_resolve_v1", "message_history_sequence_tail_v7"],
    "capability, page, Thread summaries and head counters share one statement");
  const pageContext = db.calls[db.calls.findIndex((call) => call.name === "message_history_sequence_tail_v7") - 1].context;
  assert.equal(pageContext.statement, "single_read");
  assert.deepEqual(pageContext.placement, { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
    "the single read carries the placement it must fence");
  const page = db.calls.find((call) => call.name === "message_history_sequence_tail_v7");
  assert.match(page.text, /authorized_channel AS MATERIALIZED/u);
  assert.match(page.text, /thread_summaries AS MATERIALIZED/u,
    "each Thread's reply count runs once, not once per history row");
  assert.match(page.text, /SELECT COUNT\(\*\) FROM data\.messages reply/u);
  assert.match(page.text, /WHERE EXISTS \(SELECT 1 FROM authorized_channel\)/u,
    "no row is read before the reader's capability holds");
  assert.match(page.text, /CASE WHEN granted\.authorized THEN/u);
});

test("Message history refuses a reader without the Channel capability and reads nothing further", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_history_sequence_tail_v7"
      ? [{ history_authorized: false, acknowledged_sequence: null, content_revision: null,
          history_head_sequence: null, message_id: null }]
      : []
  ));
  await assert.rejects(new PostgresMessageRepository(db).history({
    requestId: "history-denied", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "stranger" },
  }), (error) => error instanceof MessageAuthorityError && error.code === "channel_not_found");
  assert.deepEqual(db.calls.filter((call) => call.name).map((call) => call.name),
    ["space_placement_resolve_v1", "message_history_sequence_tail_v7"]);
  const empty = database((query) => placement(query) ?? []);
  await assert.rejects(new PostgresMessageRepository(empty).history({
    requestId: "history-no-row", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "stranger" },
  }), (error) => error.code === "channel_not_found", "a missing metadata row fails closed");
});

test("Message history uses a caller-resolved placement only while it is active", async () => {
  const resolvedPlacement = { spaceId: "space-1", shardId: "shard-2", placementEpoch: 5,
    state: "active", targetShardId: null, planClass: "shared" };
  const db = database((query) => query.name === "message_history_sequence_tail_v7" ? historyPage() : []);
  const input = { requestId: "history-placed", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "user-1" }, resolvedPlacement };
  await new PostgresMessageRepository(db).history(input);
  assert.equal(db.calls.some((call) => call.name === "space_placement_resolve_v1"), false);
  assert.deepEqual(db.calls.find((call) => call.context?.placement).context.placement,
    { spaceId: "space-1", shardId: "shard-2", placementEpoch: 5 });
  for (const stale of [{ state: "moving" }, { state: "blocked" }, { spaceId: "space-2" }]) {
    const refused = database(() => assert.fail("no read may start on an unusable placement"));
    await assert.rejects(new PostgresMessageRepository(refused).history({
      ...input, resolvedPlacement: { ...resolvedPlacement, ...stale },
    }), (error) => error.code === "space_placement_unavailable" && error.status === 503);
  }
});

test("Message history accepts the protocol's initial afterSequence zero cursor", async () => {
  const db = historyDatabase();

  await new PostgresMessageRepository(db).history({
    requestId: "history-after-zero",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" },
    afterSequence: 0,
  });

  const historyQuery = db.calls.find((call) => call.name === "message_history_sequence_after_v7");
  assert.deepEqual(historyQuery.values,
    ["space-1", "channel-1", "agent", "instance-1", 50, 51, "agent:instance-1", 0]);
  assert.match(historyQuery.text, /timeline_sequence > \$8::bigint/u);
  assert.match(historyQuery.text, /ORDER BY timeline_sequence ASC LIMIT \$6/u);
});

test("Message history is a pure read, so an owner-scoped cross-Space read moves none of the owner's state", async () => {
  // docs/cross-space-read-grants.md: a granted Agent reads history as its owner.
  // That is safe only while this read writes nothing a Human's own read would.
  const db = database((query) => placement(query) ?? (
    query.name === "message_history_sequence_tail_v7"
      ? historyPage([], { acknowledged_sequence: 3, content_revision: 1 })
      : []
  ));

  await new PostgresMessageRepository(db).history({
    requestId: "history-owner-read", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "owner-1" },
  });

  const writes = db.calls.filter((call) => /\b(INSERT|UPDATE|DELETE)\b|\bFOR\s+(UPDATE|SHARE|NO KEY)/iu
    .test(call.text ?? ""));
  assert.deepEqual(writes.map((call) => call.name), []);
});

test("Message history applies the protocol's before timestamp bound", async () => {
  const db = historyDatabase();

  await new PostgresMessageRepository(db).history({
    requestId: "history-before-time",
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" },
    before: "2026-09-10T00:00:00.000Z",
  });

  const historyQuery = db.calls.find((call) => call.name === "message_history_sequence_before_time_v7");
  assert.deepEqual(historyQuery.values, [
    "space-1", "channel-1", "agent", "instance-1", 50, 51, "agent:instance-1",
    "2026-09-10T00:00:00.000Z",
  ]);
  assert.match(historyQuery.text, /sent_at < \$8::timestamptz/u);
});

test("Message history projects an authorized Thread summary without counting its root copy", async () => {
  const row = (overrides = {}) => ({
    message_id: "root-message", channel_id: "channel-1", timeline_sequence: 1,
    entity_version: 1, author_kind: "user", author_id: "user-1", message_kind: "message",
    content_hash: "hash", payload_kind: "inline", payload_ref: "inline", reactions_json: [],
    annotations_json: [], attachments_json: [], sent_at: "2026-09-02T00:00:00.000Z",
    edited_at: null, recalled_at: null, deleted_at: null, updated_at: "2026-09-02T00:00:00.000Z",
    search_rank_sequence: "pg:1", codec_id: null, payload_schema_version: null,
    field_presence_base64: null, payload_bundle_base64: "AA", body_hash: null,
    sender_snapshot_digest: null, record_digest: null, record_encoded_bytes: null,
    ...overrides,
  });
  const db = database((query) => placement(query) ?? (
    query.name === "message_history_sequence_tail_v7"
      ? historyPage([row({
          attachments_json: [{ id: "image-1", contentHash: "a".repeat(64) }],
          thread_channel_id: "thread-1", thread_updated_at: "2026-09-02T01:00:00.000Z", reply_count: 1,
          reply_rows: [row({ message_id: "reply-1", channel_id: "thread-1", timeline_sequence: 2 })],
        })])
      : query.name === "message_history_attachment_versions_v1"
        ? [{ message_id: "root-message", attachment_id: "image-1", version: 5,
            content_hash: "a".repeat(64) }]
        : []
  ));

  const result = await new PostgresMessageRepository(db).history({
    requestId: "history-thread", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.equal(result.messages[0].threadSummary.channelId, "thread-1");
  assert.equal(result.messages[0].attachments[0].version, 5);
  assert.equal(result.messages[0].threadSummary.replyCount, 1);
  assert.deepEqual(result.messages[0].threadSummary.replies.map((reply) => reply.messageId), ["reply-1"]);
  const page = db.calls.find((call) => call.name === "message_history_sequence_tail_v7");
  assert.match(page.text, /root_copy_message_id/u);
  assert.match(page.text, /ORDER BY reply.timeline_sequence DESC LIMIT 2/u);
  assert.match(page.text, /jsonb_agg\(to_jsonb\(reply_row\) ORDER BY reply_row.timeline_sequence\)/u);
  assert.match(page.text, /FROM history_page shown\s+ORDER BY shown.timeline_sequence DESC LIMIT \$5/u,
    "summaries cover only the returned page, not its hasMore probe");
  assert.doesNotMatch(page.text, /author_kind NOT IN \('agent','app'\)/u);
  // Only the legacy attachment edge needed a further read; it is fenced like the page.
  assert.deepEqual(db.calls.filter((call) => call.name).map((call) => call.name),
    ["space_placement_resolve_v1", "message_history_sequence_tail_v7", "message_history_attachment_versions_v1"]);
  const followUp = db.calls[db.calls.findIndex((call) => call.name === "message_history_attachment_versions_v1") - 1];
  assert.equal(followUp.context.statement, "single_read");
  assert.equal(followUp.context.placement.shardId, "shard-0");
});

/** Every mocked Space places on shard-0 and every Run holds its registration binding. */
function placement(query) {
  return query.name === "space_placement_resolve_v1" ? [activePlacementRow()] : registeredRunRows(query);
}

test("HTTP append receipt reads reauthorize before inspecting cached commit evidence", async () => {
  const db = database(query => placement(query) ?? []);
  await assert.rejects(new PostgresMessageRepository(db).httpAppendReceipt({
    requestId: "receipt-denied", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
    principal: { kind: "user", id: "user-1" },
  }), error => error.code === "channel_not_found");
  assert.equal(db.calls.some(query => query.name === "message_http_append_receipt_v1"), false);
});

test("receipt output is closed and cannot turn wrong-scope or missing evidence into success", async () => {
  const receipt = { spaceId: "space-1", channelId: "channel-1", messageId: "message-1", sequence: 3,
    bodyHash: "a".repeat(64), senderSnapshot: { kind: "user", userId: "user-1", token: "PRIVATE_SENTINEL" },
    body: "PRIVATE_SENTINEL", payloadBundleBase64: "PRIVATE_SENTINEL" };
  const publication = { bodyHash: receipt.bodyHash, sequence: 3, senderKind: "user", senderId: "user-1" };
  let rows = [{ receipt, publication, message_exists: true }];
  const db = database(query => placement(query) ?? (query.name?.startsWith("channel_capability_message_")
    ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
    : query.name === "message_http_append_receipt_v1" ? rows : []));
  const repo = new PostgresMessageRepository(db);
  const input = { requestId: "receipt-safe", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
    principal: { kind: "user", id: "user-1" } };
  const result = await repo.httpAppendReceipt(input);
  assert.equal(result.status, "committed");
  assert.equal(JSON.stringify(result).includes("PRIVATE_SENTINEL"), false);
  assert.deepEqual(result.sender, { kind: "user", id: "user-1" });
  assert.equal(result.agentSendFingerprint, undefined, "legacy receipts do not invent submission evidence");
  for (const fingerprint of ["b".repeat(64), "PRIVATE_SENTINEL", "b".repeat(65)]) {
    rows = [{ receipt: { ...receipt, agentSendFingerprint: fingerprint }, publication, message_exists: true }];
    const next = await repo.httpAppendReceipt(input);
    assert.equal(next.agentSendFingerprint, fingerprint.length === 64 ? fingerprint : undefined);
    assert.equal(JSON.stringify(next).includes("PRIVATE_SENTINEL"), false);
  }
  for (const field of ["spaceId", "channelId", "messageId"]) {
    rows = [{ receipt: { ...receipt, [field]: "foreign" }, publication, message_exists: false }];
    assert.equal((await repo.httpAppendReceipt(input)).status, "receipt_unavailable");
  }
  rows = [{ receipt: null, message_exists: true }];
  assert.equal((await repo.httpAppendReceipt(input)).status, "receipt_unavailable");
  rows = [{ receipt: { ...receipt, agentSendFingerprint: "b".repeat(64) }, publication: null, message_exists: true }];
  const unavailable = await repo.httpAppendReceipt(input);
  assert.equal(unavailable.status, "receipt_unavailable", "redacted or edited publication cannot expose its original body fingerprint");
  assert.equal(unavailable.agentSendFingerprint, undefined);
  rows = [{ receipt: null, message_exists: false }];
  assert.equal((await repo.httpAppendReceipt(input)).status, "not_found");
  rows = [];
  await assert.rejects(repo.httpAppendReceipt(input), error => error.code === "receipt_unavailable");
  await assert.rejects(repo.httpAppendReceipt({ ...input, messageId: "a".repeat(161) }), error => error.code === "invalid_command");
  await assert.rejects(repo.httpAppendReceipt({ ...input, principal: { kind: "agent", id: "instance-1" } }),
    error => error.code === "agent_run_forbidden");
});

test("Message sender identity resolves from the exact PostgreSQL Space", async () => {
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : query.name === "message_sender_user_identity_v2"
        ? [{ user_id: "user-1", email: "user@example.com", display_name: "User One",
            avatar_url: "https://example.com/avatar.png", version: 7 }]
        : []
  ));
  const identity = await new PostgresMessageRepository(db).senderIdentity({
    requestId: "sender-1", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
  });

  assert.deepEqual(identity, {
    kind: "user", id: "user-1", email: "user@example.com", displayName: "User One",
    avatarUrl: "https://example.com/avatar.png", version: 7,
  });
  const query = db.calls.find((call) => call.name === "message_sender_user_identity_v2");
  assert.deepEqual(query.values, ["space-1", "user-1"]);
});

test("Message append preparation combines authorization, sender identity, and observed head", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_prepare_context_v9"
      ? [{ sequence: 41, sender_identity: { kind: "user", id: "user-1", email: null,
          displayName: "User", avatarUrl: null, version: 2 },
          channel_authorized: true }]
          : []
  ));
  const prepared = await new PostgresMessageRepository(db).prepareAppend({
    requestId: "prepare-1", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    senderPrincipal: { kind: "user", id: "user-1" },
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });
  assert.deepEqual(prepared, {
    sequence: 41,
    principal: { kind: "user", id: "user-1" },
    senderIdentity: {
      kind: "user", id: "user-1", email: null, displayName: "User", avatarUrl: null, version: 2,
    },
  });
  const prepareTransactions = db.calls.filter(
    (call) => call.context?.operation === "message.prepare-append",
  );
  assert.equal(prepareTransactions.length, 1, "the request route is reused by one placed prepare transaction");
  assert.equal(db.calls.some((call) => call.name === "message_prepare_context_v9"), true);
  assert.equal(db.calls.filter((call) => call.name?.startsWith("message_prepare_")).length, 1);
});

test("Agent append preparation returns canonical identity from its exact Run proof", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_run_proof_v3"
      ? [provenMessageRun()]
      : query.name?.startsWith("channel_capability_message_")
        ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
        : agentPreparationRows(query)
  ));
  const prepared = await new PostgresMessageRepository(db).prepareAppend({
    requestId: "prepare-agent", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" },
    senderPrincipal: { kind: "agent", id: "instance-1" },
    runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
  });
  assert.deepEqual(prepared.agentRunIdentity, {
    runId: "run-1", instanceId: "instance-1", channelId: "channel-1", channelInstanceId: 7,
    registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" },
  });
  assert.equal(prepared.senderIdentity.name, "Codex");
});

test("Agent append preparation rejects mismatched Run and Instance Channel identity", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_run_proof_v3"
      ? [provenMessageRun({instance_status: "online",
instance_channel_id: "channel-2",
channel_instance_id: 7})]
      : []
  ));
  await assert.rejects(new PostgresMessageRepository(db).prepareAppend({
    requestId: "prepare-agent-mismatch", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" },
    senderPrincipal: { kind: "agent", id: "instance-1" },
    runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
  }), (error) => error instanceof MessageAuthorityError && error.code === "agent_run_forbidden" && error.reason === "instance_channel_mismatch");
});

test("XMATRIX-HUB-F0: Agent append preparation names terminal Run and proof-mismatch fences", async () => {
  for (const [overrides, expected] of [
    [{ run_status: "stopped" }, "run_not_live"],
    [{ metadata_json: { executionKey: "execution-1", instanceDeletion: { at: "2026-12-01T00:00:00Z" } } }, "instance_deleted"],
    [{ metadata_json: { executionKey: "execution-1", instanceHandoff: { targetRunId: "run-2" } } }, "instance_handed_off"],
    [{ metadata_json: { executionKey: "other-key" } }, "execution_key_mismatch"],
  ]) {
    const db = database((query) => placement(query) ?? (
      query.name === "message_append_run_proof_v3"
        ? [provenMessageRun({ instance_status: "online", channel_instance_id: 7, ...overrides })]
        : []
    ));
    await assert.rejects(new PostgresMessageRepository(db).prepareAppend({
      requestId: `prepare-agent-${expected}`, spaceId: "space-1", channelId: "channel-1",
      principal: { kind: "agent", id: "instance-1" },
      senderPrincipal: { kind: "agent", id: "instance-1" },
      runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
    }), (error) => error instanceof MessageAuthorityError && error.code === "agent_run_forbidden" && error.reason === expected, expected);
  }
});

test("Message sequence reservation allocates in PostgreSQL and replays by command", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_sequence_reservation_read_v1"
      ? []
      : query.name === "message_sequence_allocate_v1"
        ? [{ allocated_sequence: 42 }]
        : query.name === "message_sequence_reservation_insert_v1"
          ? [{ channel_id: "channel-1", sequence: 42, state: "reserved" }]
          : []
  ));
  const repository = new PostgresMessageRepository(db);
  assert.deepEqual(await repository.reserveAppendSequence({
    requestId: "reserve-1", commandId: "command-1", spaceId: "space-1",
    channelId: "channel-1", observedPostgresHead: 41,
  }), { sequence: 42, state: "reserved" });
  const allocation = db.calls.find((call) => call.name === "message_sequence_allocate_v1");
  assert.match(allocation.text, /ON CONFLICT \(space_id,channel_id\) DO UPDATE/u);
  assert.deepEqual(allocation.values.slice(0, 3), ["space-1", "channel-1", 41]);
});

test("Message sequence reservation returns an existing command without another allocation", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_sequence_reservation_read_v1"
      ? [{ channel_id: "channel-1", sequence: 7, state: "committed" }]
      : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(db).reserveAppendSequence({
    requestId: "reserve-replay", commandId: "command-1", spaceId: "space-1",
    channelId: "channel-1", observedPostgresHead: 9,
  }), { sequence: 7, state: "committed" });
  assert.equal(db.calls.some((call) => call.name === "message_sequence_allocate_v1"), false);
});

test("Message sequence reservation reallocates an uncommitted rollout collision", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_sequence_reservation_read_v1"
      ? [{ channel_id: "channel-1", sequence: 7, state: "reserved" }]
      : query.name === "message_sequence_reservation_collision_v1"
        ? [{ message_id: "message-from-prior-worker" }]
        : query.name === "message_sequence_allocate_v1"
          ? [{ allocated_sequence: 9 }]
          : query.name === "message_sequence_reservation_reallocate_v2"
            ? [{ channel_id: "channel-1", sequence: 9, state: "reserved" }]
            : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(db).reserveAppendSequence({
    requestId: "reserve-collision", commandId: "command-1", spaceId: "space-1",
    channelId: "channel-1", observedPostgresHead: 8,
  }), { sequence: 9, state: "reserved" });
  const reallocation = db.calls.find(
    (call) => call.name === "message_sequence_reservation_reallocate_v2",
  );
  assert.equal(reallocation.values[5], 7);
  assert.match(reallocation.text, /state='reserved'/u);
  // PostgreSQL refuses a statement with a parameter it never reads.
  const read = new Set([...reallocation.text.matchAll(/\$(\d+)/gu)].map(match => Number(match[1])));
  assert.deepEqual([...read].sort((a, b) => a - b), reallocation.values.map((_value, index) => index + 1));
});

test("Message append reconciliation reads the command idempotency receipt", async () => {
  const result = { messageId: "message-1", sequence: 7 };
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_reconcile_v1"
      ? [{ command_kind: "message-append", request_digest: "1".repeat(64), result_json: result }]
      : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(db).reconcileAppend({
    requestId: "reconcile-1", commandId: "command-1", requestDigest: "1".repeat(64),
    spaceId: "space-1",
  }), result);
});

test("Message live delivery keeps the database row contract at 10000 while detecting overflow", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_live_routing_source_v1"
      ? [{ author_kind: "user", author_id: "user-1", metadata_json: {} }]
      : query.name === "message_live_routing_v1"
        ? [{ recipient_count: "10001", recipient_user_ids: ["user-1"], instance_owner_user_ids: [], attention_summaries: [] }]
        : []
  ));

  await assert.rejects(
    new PostgresMessageRepository(db).liveDeliveryRouting({
      requestId: "live-routing-1",
      spaceId: "space-1",
      channelId: "channel-1",
      messageId: "message-1",
    }),
    (error) => error instanceof MessageAuthorityError &&
      error.code === "live_recipient_limit_exceeded",
  );
  const query = db.calls.find((call) => call.name === "message_live_routing_v1");
  assert.equal(query.maxRows, 1);
  assert.match(query.text, /COUNT\(\*\) OVER \(\) AS recipient_count/u);
  assert.match(query.text, /LIMIT 10000/u);
});

test("Message live delivery carries the mentioned Human's unread attention summary", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_live_routing_source_v1"
      ? [{ author_kind: "agent", author_id: "instance-1", metadata_json: {} }]
      : query.name === "message_live_routing_attention_v1"
        ? [{ subject_id: "user:user-2", kind: "mention" }]
        : query.name === "message_live_routing_v1"
          ? [{ recipient_count: "2", recipient_user_ids: ["user-1", "user-2"], instance_owner_user_ids: [],
            attention_summaries: [{ subject_id: "user:user-2", unread_count: "2", message_id: "message-1", kind: "mention",
              timeline_sequence: "9", created_at: "2026-09-26T00:00:00.000Z", kinds: ["mention", "reply"] }] }]
          : []
  ));
  const routing = await new PostgresMessageRepository(db).liveDeliveryRouting({
    requestId: "live-routing-2", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
  });
  assert.deepEqual(routing.recipientNotifications, [{ userId: "user-2", notification: { reason: "mention",
    attention: { channelId: "channel-1", unreadAttentionCount: 2, lastAttentionAt: "2026-09-26T00:00:00.000Z",
      lastMessageId: "message-1", lastMessageSequence: 9, primaryTriggerKind: "mention",
      triggerKinds: ["mention", "reply"], updatedAt: "2026-09-26T00:00:00.000Z" } } }]);
  const summary = db.calls.find((call) => call.name === "message_live_routing_v1");
  assert.deepEqual(summary.values[2], ["user:user-2"]);
  assert.match(summary.text, /delivery_cursors/u);
});

test("Message live routing and audience name the owners of the Channel's active Runs, whose cells hold its Instances", async () => {
  const rows = {
    message_live_routing_source_v1: [{ author_kind: "user", author_id: "user-1", metadata_json: {} }],
    message_live_routing_v1: [{ recipient_count: "1", recipient_user_ids: ["user-1"],
      instance_owner_user_ids: ["owner-a", "owner-b"], attention_summaries: [] }],
    message_live_routing_recipients_v4: [{ user_id: "user-1", recipient_count: "1" }],
    message_live_routing_instance_owners_v1: [{ owner_user_id: "owner-a" }, { owner_user_id: "owner-b" }],
  };
  const db = database((query) => placement(query) ?? rows[query.name] ?? []);
  const repository = new PostgresMessageRepository(db);
  const routing = await repository.liveDeliveryRouting({
    requestId: "live-routing-3", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
  });
  assert.deepEqual(routing.instanceOwnerUserIds, ["owner-a", "owner-b"]);
  assert.deepEqual(db.calls.find((call) => call.name === "message_live_routing_v1").values.slice(0, 2), ["space-1", "channel-1"]);
  assert.deepEqual(await repository.liveAudience({ requestId: "live-audience-1", spaceId: "space-1", channelId: "channel-1" }),
    { recipientUserIds: ["user-1"], instanceOwnerUserIds: ["owner-a", "owner-b"] });
});

test("Message acknowledge serializes an exact command before its idempotency read", async () => {
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : query.name === "message_ack_idempotency_read_v1"
        ? []
        : query.name === "message_ack_head_v1"
          ? [{ sequence: 7 }]
          : query.name === "message_ack_cursor_lock_v2"
            ? [{
                acknowledged_sequence: 6,
                version: 2,
                updated_at: "2026-09-04T00:00:00.000Z",
              }]
            : []
  ));

  const result = await new PostgresMessageRepository(db).acknowledge({
    requestId: "ack-1",
    commandId: "command-1",
    requestDigest: "1".repeat(64),
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    sequence: 7,
  });

  assert.equal(result.ackedSequence, 7);
  const lockIndex = db.calls.findIndex((call) => call.name === "message_ack_idempotency_lock_v1");
  const readIndex = db.calls.findIndex((call) => call.name === "message_ack_idempotency_read_v1");
  assert.ok(lockIndex >= 0 && lockIndex < readIndex);
  const lock = db.calls[lockIndex];
  assert.deepEqual(lock.values, ["space-1", "command-1"]);
  assert.equal(lock.maxRows, 1);
  assert.match(lock.text, /pg_advisory_xact_lock/u);
  assert.match(lock.text, /message-ack:/u);
});

test("a billing notice goes back with its commit, never into the stored receipt", async () => {
  const noticing = { id: "noticing", metered: true,
    async spaceCreated() {}, async spaceDeletion() { return null; }, async seatAdmission() { return null; },
    async durableWrite() { return null; },
    message: { ctes: "admission AS MATERIALIZED (SELECT TRUE AS raised)", accepts: "TRUE", rejection: () => null,
      notice: (row) => row.raised ? { key: "credits:2026-09-01:1", body: "80% used" } : null } };
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_preflight_v5" ? [appendPreflight()]
      : query.name === "message_append_commit_facts_v6"
        ? [{ search_rank: "pg:00000000000000000042", content_revision: 0, channel_id: "channel-1" }]
      : query.name === "message_append_publish_noticing_v4"
        ? [appendPublication({ raised: true, result_json: JSON.parse(query.values[4]) })]
      : []));
  const result = await new PostgresMessageRepository(db, false, noticing).append(appendRequest());
  assert.deepEqual(result.billingNotice, { key: "credits:2026-09-01:1", body: "80% used" });
  const publish = db.calls.find((call) => call.name === "message_append_publish_noticing_v4");
  assert.equal("billingNotice" in JSON.parse(publish.values[4]), false);
  assert.equal(publish.values[12], "user", "the policy is told who wrote it");
});

test("Message append reauthorizes and commits every relational fact with one outbox", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_preflight_v5"
      ? [appendPreflight()]
      : (committedAppend(query, "pg:00000000000000000042") ?? (query.name === "message_attention_authorize_v3"
        ? [{ subject_id: "user:user-2" }]
        : []))
  ));
  const result = await new PostgresMessageRepository(db).append(appendRequest({
    attentionTargets: [{ subjectId: "user:user-2", kind: "mention" }],
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  }));

  assert.equal(result.messageId, "message-1");
  assert.equal(result.searchRankSeq, "pg:00000000000000000042");
  const appendAuthorization = db.calls.find((call) => call.name === "message_append_preflight_v5");
  assert.doesNotMatch(appendAuthorization.text, /FOR UPDATE/u);
  for (const queryName of [
    "message_append_preflight_v5",
    "message_append_commit_facts_v6",
    "message_append_publish_unmetered_v4",
    "message_live_routing_v1",
  ]) assert.equal(db.calls.some((call) => call.name === queryName), true, queryName);
  const billingAdvance = db.calls.find(
    (call) => call.name === "message_append_publish_unmetered_v4",
  );
  assert.doesNotMatch(billingAdvance.text, /space_billing_/u,
    "the default deployment meters nothing, so publishing reads no billing table");
  assert.match(billingAdvance.text, /INSERT INTO data\.outbox/u);
  assert.match(billingAdvance.text, /INSERT INTO data\.idempotency_keys/u);
  assert.match(
    billingAdvance.text,
    /updated_at=GREATEST\(updated_at,\$6::timestamptz\)/u,
    "a client message timestamp older than reservation creation cannot move updated_at backwards",
  );
  const committedFacts = db.calls.find((call) => call.name === "message_append_commit_facts_v6");
  assert.deepEqual(JSON.parse(committedFacts.values[24]),
    { bodyPreview: "hello", senderSnapshot: { kind: "user", label: "User" } },
    "the preview is written with the payload it was derived from");
  assert.deepEqual(JSON.parse(committedFacts.values[28]), [{ subject_id: "user:user-2", kind: "mention" }]);
  assert.doesNotMatch(committedFacts.text, /UPDATE data\.channels/u);
  assert.match(billingAdvance.text, /UPDATE data\.channels/u);
  assert.doesNotMatch(billingAdvance.text, /archived_at IS NULL/u,
    "the shared locked capability gate is the only lifecycle admission decision");
  assert.match(billingAdvance.text, /RETURNING channel_id/u);
  assert.equal(db.calls.indexOf(billingAdvance) > db.calls.findIndex(
    (call) => call.name === "message_append_commit_facts_v6",
  ), true, "billing admission must remain at the short transaction tail");
  assert.equal(db.calls.some((call) => call.name === "space_placement_resolve_v1"), false);
  const appendSqlCount = db.calls.filter((call) => call.name).length;
  assert.ok(appendSqlCount + 2 <= 12, `human message.append used ${appendSqlCount + 2} round trips (budget 12)`);
});

test("retired imperative Human stop messages do not fence Runs on append", async () => {
  const append = async (input) => {
    const db = database((query) => placement(query) ?? (
      query.name === "message_append_preflight_v5"
        ? [appendPreflight()]
        : (committedAppend(query, "pg:00000000000000000042") ?? (query.name === "channel_stop_fence_v4"
          ? [{ run_id: "run-1", version: 2, instance_id: "instance-1" }]
        : query.name === "message_agent_target_resolve_v6"
          ? query.values[2].filter((ordinal) => ordinal === "1").map((ordinal) => ({ ordinal,
            instance_id: "instance-1", run_id: "run-1", display_name: "Codex", harness: "codex" }))
        : query.name === "runtime_control_head_advance_v1"
          ? [{ commit_sequence: 9 }]
          : []))
    ));
    const result = await new PostgresMessageRepository(db).append(appendRequest({
      sentAt: "2026-09-26T09:00:00.000Z",
      placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
      ...input,
    }));
    return { db, result };
  };

  for (const attentionBody of ["/kill all", "@codex:1:stop", "/stop codex:1 wrong branch", "@xMatrix:stop", "please /kill all", "`/kill all`", "hello", undefined]) {
    const { db, result } = await append(attentionBody === undefined ? {} : { attentionBody });
    assert.equal(result.messageId, "message-1");
    assert.equal(db.calls.some((call) => call.name === "channel_stop_fence_v4"), false, String(attentionBody));
  }
});

test("retired imperative Agent stop messages do not fence Runs on append", async () => {
  const append = async (attentionBody) => {
    const db = database((query) => placement(query) ?? (
      query.name === "message_append_agent_probe_v1"
        ? [{ command_kind: null, request_digest: null, result_json: null, run_channel_id: "channel-1" }]
        : query.name === "message_append_agent_authorize_v1"
          ? [appendAgentAuthorize({ run: { owner_user_id: "user-owner", instance_status: "online", channel_instance_id: 1 } })]
          : (committedAppend(query, "pg:00000000000000000044") ?? (query.name === "channel_stop_fence_v4"
          ? [{ run_id: "run-2", version: 2, instance_id: "instance-2" }]
        : query.name === "runtime_control_head_advance_v1"
          ? [{ commit_sequence: 9 }]
          : []))
    ));
    await new PostgresMessageRepository(db).append(appendRequest({
      requestId: "request-agent-stop",
      commandId: "command-agent-stop",
      messageId: "message-agent-stop",
      principal: { kind: "agent", id: "instance-1" },
      senderKind: "agent",
      senderId: "instance-1",
      sentAt: "2026-09-29T14:31:18.000Z",
      senderSnapshot: { agentId: "instance-1" },
      runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
      ...(attentionBody === undefined ? {} : { attentionBody }),
    }));
    return db;
  };

  for (const body of ["/stop all verification", "hello", "please /stop all", undefined]) {
    const ordinary = await append(body);
    assert.equal(ordinary.calls.some((call) => call.name === "channel_stop_fence_v4"), false,
      String(body));
    const txQueries = ordinary.calls.filter((call) => call.name && call.name !== "space_placement_resolve_v1").length;
    assert.ok(txQueries + 2 <= 12, `agent message.append (${String(body)}) used ${txQueries + 2} round trips (budget 12)`);
  }
});

test("Message append writes any number of attachments with at most one SQL call", async () => {
  const appendInput = (count) => (appendRequest({
    requestId: `request-${count}`,
    commandId: `command-${count}`,
    messageId: `message-${count}`,
    attachmentOwnerUserId: "user-1",
    attachments: Array.from({ length: count }, (_, index) => ({
      id: `attachment-${index}`, objectKey: `objects/${index}`,
      contentHash: String(index % 10).repeat(64), size: index + 1,
      mimeType: "text/plain", name: `file-${index}.txt`, width: index + 10,
    })),
  }));
  for (const count of [0, 1, 40]) {
    const db = database((query) => placement(query) ?? (
      query.name === "message_append_preflight_v5"
        ? [appendPreflight()]
        : (committedAppend(query, "pg:00000000000000000042") ?? ([]))
    ));
    await new PostgresMessageRepository(db).append(appendInput(count));
    const commit = db.calls.find((call) => call.name === "message_append_commit_facts_v6");
    assert.equal(JSON.parse(commit.values[27]).length, count);
    if (count > 0) {
      assert.equal(JSON.parse(commit.values[27])[0].presentation_residual_json.width, 10);
      assert.match(commit.text, /jsonb_to_recordset/u);
    }
  }
});

for (const [body, ambiguous, broadcast] of [
  ["＠王力 Hu please review", false, false],
  ["@alice please review", false, false],
  ["@Duplicate please review", true, false],
  ["@alice with @everyone", false, true],
]) test(`PostgreSQL attention resolves display names safely: ${body}`, async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_agent_probe_v1"
      ? [{ command_kind: null, request_digest: null, result_json: null, run_channel_id: "channel-1" }]
      : query.name === "message_append_agent_authorize_v1"
        ? [appendAgentAuthorize({ run: agentRunProofRow() })]
      : query.name === "message_attention_candidates_v5"
        ? [
            { subject_id: "agent:instance-1", name: "Manager" },
            { subject_id: "user:user-2", name: "王力 Hu", handle: "alice" },
            { subject_id: "user:user-3", name: "Duplicate" },
            { subject_id: "user:user-4", name: "Duplicate" },
          ]
      : query.name === "message_attention_authorize_v3"
        ? query.values[2].map(subject_id => ({ subject_id }))
              : (committedAppend(query, "pg:00000000000000000043") ?? ([]))
  ));
  const request = appendRequest(agentAppendFields({ attentionBody: body }));
  const append = () => new PostgresMessageRepository(db).append(request);

  if (ambiguous) {
    await assert.rejects(append(), (error) => error.code === "attention_target_ambiguous");
    assert.equal(db.calls.some((call) => call.name === "message_append_commit_facts_v6"), false);
    return;
  }
  await append();

  const mutation = db.calls.find((call) => call.name === "message_append_commit_facts_v6");
  assert.deepEqual(JSON.parse(mutation.values[28]), broadcast ? [
    { subject_id: "user:user-2", kind: "broadcast" },
    { subject_id: "user:user-3", kind: "broadcast" },
    { subject_id: "user:user-4", kind: "broadcast" },
  ] : [{ subject_id: "user:user-2", kind: "mention" }]);
  const attentionCandidates = db.calls.find(
    (call) => call.name === "message_attention_candidates_v5",
  );
  assert.equal(attentionCandidates.maxRows, 10_000);
  assert.match(attentionCandidates.text, /LEFT JOIN control.auth_users h ON h.id=m.user_id/u);
  assert.match(attentionCandidates.text, /COUNT\(\*\) OVER \(\) AS total_count/u);
  assert.match(attentionCandidates.text, /LIMIT 10000/u);
  assert.deepEqual(mutation.values.slice(18, 20), ["agent", "instance-1"]);
  // atomicAttentionTargets already filters candidates by message_content_read in this transaction.
  assert.equal(db.calls.some((call) => call.name === "message_attention_authorize_v3"), false);
  const txQueries = db.calls.filter((call) => call.name && call.name !== "space_placement_resolve_v1").length;
  assert.ok(txQueries + 2 <= 12, `agent mention append (${body}) used ${txQueries + 2} round trips (budget 12)`);
  await new PostgresMessageRepository(db).append({ ...request, commandId: "command-literal-attention",
    messageId: "message-literal-attention", attentionBody: "`@everyone`\n\n> @everyone\n\n@alice inspect" });
  const literalWrite = db.calls.filter(call => call.name === "message_append_commit_facts_v6").at(-1);
  assert.deepEqual(JSON.parse(literalWrite.values[28]), [{ subject_id: "user:user-2", kind: "mention" }]);

});

test("PostgreSQL append rejects an over-limit attention directory within the query row cap", async () => {
  const db = database((query) => placement(query) ?? (
    query.name === "message_append_preflight_v5"
      ? [appendPreflight()]
      : query.name === "message_attention_candidates_v5"
        ? [{ subject_id: "user:user-2", name: "alice", total_count: "10001" }]
        : []
  ));
  await assert.rejects(new PostgresMessageRepository(db).append(appendRequest({
    requestId: "request-attention-limit",
    commandId: "command-attention-limit",
    messageId: "message-attention-limit",
    attentionBody: "@alice",
  })), (error) => error instanceof MessageAuthorityError &&
    error.code === "attention_candidate_limit_exceeded");
  const candidates = db.calls.find((call) => call.name === "message_attention_candidates_v5");
  assert.equal(candidates.maxRows, 10_000);
  assert.equal(db.calls.some((call) => call.name === "message_append_commit_facts_v6"), false);
});

test("Message mutation rejects a lost entity CAS before any fact update", async () => {
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : query.name === "message_mutation_candidate_lock_v1"
        ? [mutableMessageRow()]
        : []
  ));
  await assert.rejects(new PostgresMessageRepository(db).tombstone(tombstoneRequest()), (error) => error instanceof MessageAuthorityError && error.code === "message_version_conflict");
  assert.equal(db.calls.some((call) => call.name === "message_delete_update_v1"), false);
});

test("Message tombstone binds the redaction scope inside its transaction", async () => {
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "closed", metadata_json: {} }]
      : query.name === "message_mutation_candidate_lock_v1"
        ? [mutableMessageRow({timeline_sequence: 8,
entity_version: 1})]
        : query.name === "message_delete_update_v1"
          ? [{ message_id: "message-1" }]
          : query.name === "message_mutation_finalize_v1"
            ? [{ content_revision: "9" }]
            : []
  ));
  const result = await new PostgresMessageRepository(db).tombstone(tombstoneRequest({requestId: "request-delete",
commandId: "command-delete"}));

  assert.equal(result.spaceId, "space-1");
  assert.equal(result.visibilityScopeId, "channel:channel-1");
  assert.equal(result.contentRevision, 9);
  const tombstone = db.calls.find((call) => call.name === "message_delete_update_v1");
  assert.match(tombstone.text, /payload_ref = \$8/u);
  assert.equal(tombstone.values[7], `redacted:${"2".repeat(64)}`);
  const finalize = db.calls.find((call) => call.name === "message_mutation_finalize_v1");
  assert.ok(finalize, "mutation ledger, outbox, content revision, and replay collapse into one round trip");
  assert.match(String(finalize.values[10]), /channel:channel-1/u);
  assert.equal(db.calls.some((call) => call.name === "message_mutation_ledger_v1"), false);
  assert.equal(db.calls.some((call) => call.name === "message_mutation_outbox_v1"), false);
  assert.equal(db.calls.some((call) => call.name === "message_mutation_content_revision_v2"), false);
  assert.equal(db.calls.some((call) => call.name === "message_mutation_idempotency_write_v1"), false);
});

test("Message edit collapses finalize writes and copy-on-first-edit revisions to stay within connection round-trip budget", async () => {
  const replies = {
    message_mutation_candidate_lock_v1: [mutableMessageRow({ timeline_sequence: 4, entity_version: 1, payload_kind: "prose", payload_bundle_base64: "AA", recalled_at: null, sent_at: "2026-12-07T08:00:00.000Z" })],
    message_edit_update_v1: [{ message_id: "message-1" }],
    message_mutation_finalize_v1: [{ content_revision: "12" }],
    // Production edit-message always includes live routing (postgres-message-authority.ts).
    message_live_routing_v1: [{
      recipient_count: "1",
      recipient_user_ids: ["user-1"],
      instance_owner_user_ids: [],
      attention_summaries: [],
      open_questions: [],
    }],
  };
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : (replies[query.name] ?? [])
  ));
  const result = await new PostgresMessageRepository(db).updatePrepared({
    requestId: "req-edit-budget",
    commandId: "cmd-edit-budget",
    spaceId: "space-1",
    channelId: "channel-1",
    messageId: "message-1",
    expectedEntityVersion: 1,
    requestDigest: "1".repeat(64),
    principal: { kind: "user", id: "user-1" },
    editedAt: "2026-12-07T09:00:00.000Z",
    prepared: preparedMessage(),
    recordBlockRevision: true,
    previousBody: "before",
    nextBody: "after",
    includeLiveRouting: true,
  });
  assert.equal(result.entityVersion, 2);
  assert.equal(result.contentRevision, 12);
  assert.deepEqual(result.liveRouting, {
    recipientUserIds: ["user-1"],
    recipientNotifications: [],
    instanceOwnerUserIds: [],
  });
  const names = db.calls.map((call) => call.name);
  assert.ok(names.includes("block_revision_insert_pair_v1"), "copy-on-first-edit inserts baseline and next revision in one statement");
  assert.equal(names.includes("block_revision_insert_v1"), false);
  assert.ok(names.includes("message_mutation_finalize_v1"));
  assert.ok(names.includes("message_live_routing_v1"), "production edit-message reads live routing in the same transaction");
  // Excluding placement resolution and unnamed BEGIN/COMMIT, the production copy-on-first-edit
  // path is 9 named SQL queries (11 round trips total: 8 edit SQL + live routing + BEGIN/COMMIT).
  const txQueries = names.filter((name) => Boolean(name) && name !== "space_placement_resolve_v1");
  assert.equal(txQueries.length, 9, `expected 9 named SQL queries inside message.edit transaction, got ${txQueries.length}: ${txQueries.join(", ")}`);
  assert.ok(txQueries.length + 2 <= 12, `production message.edit used ${txQueries.length + 2} round trips (budget 12)`);
});

test("Message reads hide the nonempty PostgreSQL redaction sentinel", async () => {
  const db = database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : query.name === "message_mutation_candidate_read_v1"
        ? [mutableMessageRow({timeline_sequence: 1,
message_kind: "xmatrix.message.text",
content_hash: "2".repeat(64),
payload_kind: "redacted",
payload_ref: `redacted:${"2".repeat(64)}`,
reactions_json: [],
annotations_json: [],
attachments_json: [],
sent_at: "2026-08-30T00:00:00.000Z",
edited_at: null,
recalled_at: null,
updated_at: "2026-08-30T00:00:01.000Z",
search_rank_sequence: "postgres:1",
codec_id: null,
payload_schema_version: null,
field_presence_base64: null,
payload_bundle_base64: null,
body_hash: null,
sender_snapshot_digest: null,
record_digest: null,
record_encoded_bytes: null})]
        : []
  ));

  const message = await new PostgresMessageRepository(db).mutationCandidate({
    requestId: "request-redacted", spaceId: "space-1", channelId: "channel-1",
    messageId: "message-1", principal: { kind: "user", id: "user-1" },
  });

  assert.equal(message.payloadKind, "redacted");
  assert.equal(message.payloadRef, "");
});

function cursorDatabase({ target = 4, authorized = true, replay } = {}) {
  return database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? authorized ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }] : []
      : query.name === "message_ack_idempotency_read_v1"
        ? replay ? [replay] : []
        : query.name === "message_ack_head_v1"
          ? [{ sequence: 9 }]
          : query.name === "message_ack_target_v1"
            ? target === null ? [] : [{ sequence: target }]
            : []
  ));
}

const cursorInput = {
  requestId: "cursor-1", commandId: "cursor-command-1", requestDigest: "2".repeat(64),
  spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" },
  messageId: "summon-message",
};

test("Message-id ACK parks at the addressed message without consuming newer messages", async () => {
  const db = cursorDatabase();
  const result = await new PostgresMessageRepository(db).acknowledge(cursorInput);
  assert.equal(result.ackedSequence, 4);
  assert.equal(result.committedSequence, 9);
  const target = db.calls.find((call) => call.name === "message_ack_target_v1");
  assert.deepEqual(target.values, ["space-1", "channel-1", "summon-message"]);
  assert.match(target.text, /space_id = \$1 AND channel_id = \$2 AND message_id = \$3/u);
  const write = db.calls.find((call) => call.name === "message_ack_cursor_write_v2");
  assert.equal(write.values[1], "agent:instance-1");
  assert.equal(write.values[3], 4);
});

test("Message-id ACK rejects an absent target and conflicting coordinates before writing", async () => {
  for (const [target, extra, code] of [
    [null, {}, "message_not_found"], [4, { sequence: 5 }, "invalid_command"],
  ]) {
    const db = cursorDatabase({ target });
    await assert.rejects(new PostgresMessageRepository(db).acknowledge({ ...cursorInput, ...extra }),
      (error) => error.code === code);
    assert.equal(db.calls.some((call) => call.name === "message_ack_cursor_write_v2"), false);
  }
});

test("Message-id ACK retains authorization and replays without resolving the target again", async () => {
  const denied = cursorDatabase({ authorized: false });
  await assert.rejects(new PostgresMessageRepository(denied).acknowledge(cursorInput));
  assert.equal(denied.calls.some((call) => call.name === "message_ack_target_v1"), false);
  const result = { ackedSequence: 4 };
  const db = cursorDatabase({ replay: {
    command_kind: "message-acknowledge", request_digest: cursorInput.requestDigest, result_json: result,
  } });
  assert.deepEqual(await new PostgresMessageRepository(db).acknowledge(cursorInput), result);
  assert.equal(db.calls.some((call) => call.name === "message_ack_target_v1"), false);
});

test("Agent reply authority survives transport loss but preserves lifecycle and identity fences", async () => {
  let overrides = {};
  const db = database(query => placement(query) ?? (
    query.name === "message_append_run_proof_v3" ? [provenMessageRun({instance_status: "offline",
channel_instance_id: 7,
...overrides})] : query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : agentPreparationRows(query)));
  const repo = new PostgresMessageRepository(db);
  const input = { requestId: "reply-during-disconnect", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" },
    runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" } };
  await repo.prepareAppend(input);
  for (const forbidden of [
    { run_status: "stopping" }, { run_status: "stopped" }, { run_status: "completed" },
    { instance_channel_id: "other-channel" },
    { metadata_json: { executionKey: "other-execution" } },
    { metadata_json: { executionKey: "execution-1", instanceDeletion: { state: "pending" } } },
    { metadata_json: { executionKey: "execution-1", instanceHandoff: { schemaVersion: 1 } } },
  ]) {
    overrides = forbidden;
    await assert.rejects(repo.prepareAppend(input), error => error.code === "agent_run_forbidden");
  }
});

function crossChannelRunDatabase({ handling } = { handling: "source-1" }) {
  return database((query) => placement(query) ?? (
    query.name === "message_append_run_proof_v3"
      ? [provenMessageRun()]
      : query.name === "agent_channel_registered_run_access_v2"
        ? [{ owner_user_id: "owner-1", channel_id: "channel-1", status: "running",
            metadata_json: { executionKey: "execution-1" }, instance_channel_id: "channel-1" }]
      : query.name?.startsWith("channel_capability_")
        ? [{ channel_id: query.values?.[1] ?? "channel-2", space_id: "space-1", mode: "open",
            metadata_json: {}, version: 1, archived_at: null }]
      : query.name === "message_append_run_origin_v1"
        ? handling ? [{ source_message_id: handling }] : []
      : agentPreparationRows(query)
  ));
}

test("a cross-Channel Agent write names the Run's own Channel and the message it was handling", async () => {
  const db = crossChannelRunDatabase();
  const prepared = await new PostgresMessageRepository(db).prepareAppend({
    requestId: "prepare-link", spaceId: "space-1", channelId: "channel-2",
    principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" },
    runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
  });
  assert.deepEqual(prepared.agentRunIdentity.origin,
    { channelId: "channel-1", runId: "run-1", messageId: "source-1" });
  const origin = db.calls.find((call) => call.name === "message_append_run_origin_v1");
  assert.deepEqual(origin.values, ["run-1", "channel-1"],
    "the handled message is read from the Run's own executions in its own Channel");
});

test("a cross-Channel write between turns names only the Run's Channel", async () => {
  const prepared = await new PostgresMessageRepository(crossChannelRunDatabase({ handling: null }))
    .prepareAppend({
      requestId: "prepare-link-idle", spaceId: "space-1", channelId: "channel-2",
      principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" },
      runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
    });
  assert.deepEqual(prepared.agentRunIdentity.origin, { channelId: "channel-1", runId: "run-1" });
});

test("an Agent write in its own Channel has no origin and reads no executions", async () => {
  const db = crossChannelRunDatabase();
  const prepared = await new PostgresMessageRepository(db).prepareAppend({
    requestId: "prepare-home", spaceId: "space-1", channelId: "channel-1",
    principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" },
    runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" },
  });
  assert.equal(prepared.agentRunIdentity.origin, undefined);
  assert.equal(db.calls.some((call) => call.name === "message_append_run_origin_v1"), false);
});

async function appendReplyTo(replyTarget, senderSnapshot =
  { userId: "user-1", kind: "user", label: "Ada", avatarUrl: "https://a/ada.png" }) {
  const body = "sounds good", bodyHash = await digestCanonicalCloneCborV1(body);
  const db = database(query => placement(query) ?? (
    query.name === "message_append_preflight_v5"
      ? [appendPreflight()]
      : query.name?.startsWith("channel_capability_runtime_")
        ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1, archived_at: null }]
      : query.name === "message_append_reply_target_v3" ? [replyTarget]
      : query.name === "message_attention_authorize_v3" ? query.values[2].map(subject_id => ({ subject_id }))
      : (committedAppend(query, "pg:00000000000000000043") ?? [])));
  const result = await new PostgresMessageRepository(db).append(appendRequest({
    requestId: "request-reply",
    commandId: "command-reply",
    messageId: "reply-1",
    sentAt: "2026-09-25T00:00:00.000Z",
    prepared: preparedMessage({ bodyHash }),
    senderSnapshot,
    attentionBody: body,
    replyToMessageId: "link-1",
  }));
  return { db, result };
}

test("a reply to a cross-Channel link returns where to relay it, under the link Run owner's authority", async () => {
  const { db, result } = await appendReplyTo({ author_kind: "agent", author_id: "instance-1",
    origin_channel_id: "channel-origin", origin_owner_user_id: "owner-1",
    origin_instance_id: "channel-origin:3" });
  assert.deepEqual(result.replyOrigin,
    { channelId: "channel-origin", messageId: "link-1", ownerUserId: "owner-1",
      requesterInstanceId: "channel-origin:3",
      replier: { kind: "user", label: "Ada", avatarUrl: "https://a/ada.png" } },
    "the relay shows who answered, taken from the reply's own committed snapshot");
  const target = db.calls.find(call => call.name === "message_append_reply_target_v3");
  assert.match(target.text, /LEFT JOIN data\.runs r ON r\.run_id = m\.origin_run_id/u);
  assert.match(target.text, /split_part\(m\.origin_run_id, '#', 1\)/u,
    "the link's Run names the Instance that asked, the only one the answer is work for");
  const insert = db.calls.find(call => call.name === "message_append_commit_facts_v6");
  assert.deepEqual(insert.values.slice(21, 24), [null, null, null], "a Human reply is never itself a link");
});

test("an Agent's reply to a link names its exact Instance so the relay can skip it", async () => {
  const registration = { ownerUserId: "owner-1", machineId: "server", harness: "claude" };
  const { result } = await appendReplyTo({ author_kind: "agent", author_id: "instance-1",
    origin_channel_id: "channel-origin", origin_owner_user_id: "owner-1" },
  { registration, kind: "agent", agentId: "agent-7", instanceId: "channel-origin:2", label: "claude:2", userId: "owner-1" });
  assert.deepEqual(result.replyOrigin.replier,
    { registration, kind: "agent", label: "claude:2", agentId: "agent-7", instanceId: "channel-origin:2" });
});

test("a reply to an ordinary message, or to a link whose Run is gone, relays nothing", async () => {
  for (const target of [
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: null, origin_owner_user_id: null },
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-origin", origin_owner_user_id: null },
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-1", origin_owner_user_id: "owner-1" },
  ]) {
    const { result } = await appendReplyTo(target);
    assert.equal(result.replyOrigin, undefined);
  }
});

function agentRunProofRow(overrides = {}) {
  return { owner_user_id: "user-owner", channel_id: "channel-1", run_status: "running", instance_status: "online",
    instance_channel_id: "channel-1", channel_instance_id: 1, metadata_json: { executionKey: "execution-1" }, ...overrides };
}

function agentSenderRow(overrides = {}) {
  return { instance_id: "instance-1", name: "Codex", runtime: "codex", owner_user_id: "owner-1", owner_email: "owner@example.test", metadata_json: {}, version: 3, ...overrides };
}

function agentPreparationRows(query) {
  if (query.name === "message_sender_agent_identity_v3") return [agentSenderRow()];
  if (query.name === "message_prepare_observed_head_v1") return [{ sequence: 9 }];
  return [];
}

function agentAppendFields(overrides = {}) {
  return { requestId: "request-agent", commandId: "command-agent", messageId: "message-agent", principal: { kind: "agent", id: "instance-1" }, senderKind: "agent", senderId: "instance-1", senderSnapshot: { agentId: "instance-1" }, runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" }, ...overrides };
}

function messageCommandFields() {
  return { requestId: "request-1", commandId: "command-1", requestDigest: "1".repeat(64),
    spaceId: "space-1", channelId: "channel-1", messageId: "message-1" };
}

function historyDatabase() {
  return database(query => placement(query) ?? (query.name?.startsWith("message_history_sequence_") ? historyPage() : []));
}

test("xMatrix's own messages never use a Space's writes", () => {
  // People, Agents and apps write; the counter and credits read this flag.
  assert.equal(isBillableMessage("user", "xmatrix.message.text"), true);
  assert.equal(isBillableMessage("agent", "xmatrix.message.text"), true);
  assert.equal(isBillableMessage("app", "xmatrix.message.text"), true);
  // A system notice, a welcome step written under the owner's name, and the
  // summon xMatrix sends for a first message are xMatrix speaking.
  assert.equal(isBillableMessage("user", "xmatrix.system.runtime-failure"), false);
  assert.equal(isBillableMessage("user", "xmatrix.onboarding.v1"), false);
  assert.equal(isBillableMessage("system", "xmatrix.message.text"), false);
});

test("applyDocumentPatchBatch locks targets in sorted messageId order inside one transaction and aborts before any update on conflict", async () => {
  const lockedIds = [];
  const updatedIds = [];
  const makeRow = (id, seq, version) => ({
    message_id: id,
    channel_id: "channel-1",
    timeline_sequence: seq,
    position: null,
    parent_message_id: null,
    entity_version: version,
    author_kind: "user",
    author_id: "user-1",
    message_kind: "xmatrix.message.text",
    content_hash: "2".repeat(64),
    payload_kind: "inline",
    payload_ref: null,
    reactions_json: [],
    annotations_json: [],
    attachments_json: [],
    sent_at: "2026-12-06T00:00:00.000Z",
    edited_at: null,
    recalled_at: null,
    deleted_at: null,
    updated_at: "2026-12-06T00:00:00.000Z",
    search_rank_sequence: seq,
    codec_id: "canonical-clone-cbor-v1",
    payload_schema_version: 1,
    field_presence_base64: "AA",
    payload_bundle_base64: "AA",
    body_hash: "2".repeat(64),
    sender_snapshot_digest: "3".repeat(64),
    record_digest: "4".repeat(64),
    record_encoded_bytes: 10,
  });

  const makeDb = (versions) => database((query) => {
    const resolved = placement(query);
    if (resolved) return resolved;
    if (query.name === "message_mutation_idempotency_read_v1") return [];
    if (query.name?.startsWith("channel_capability_message_")) return [{ authorized: true, mode: "open" }];
    if (query.name === "message_mutation_candidate_lock_v1") {
      const id = query.values[2];
      lockedIds.push(id);
      return [makeRow(id, id === "m-a" ? 1 : 2, versions[id])];
    }
    if (query.name === "message_edit_update_v1" || query.name === "message_recall_update_v1") {
      const id = query.values[2];
      updatedIds.push(id);
      return [{ message_id: id }];
    }
    if (query.name === "message_mutation_content_revision_v2") return [{ content_revision: 5 }];
    return [];
  });

  const batchArgs = (id, operations) => ({
    requestId: `req-${id}`,
    commandId: `cmd-${id}`,
    requestDigest: "1".repeat(64),
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    operations,
  });

  // Input intentionally supplies m-z before m-a; lock order must be sorted [m-a, m-z].
  const dbOk = makeDb({ "m-a": 1, "m-z": 1 });
  const repoOk = new PostgresMessageRepository(dbOk);
  const committed = await repoOk.applyDocumentPatchBatch(batchArgs("batch-1", [
    { kind: "edit", messageId: "m-z", expectedEntityVersion: 1, editedAt: "2026-12-06T01:00:00.000Z", prepared: preparedMessage() },
    { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
  ]));
  assert.deepEqual(lockedIds, ["m-a", "m-z"]);
  assert.deepEqual(updatedIds, ["m-z", "m-a"]);
  assert.equal(committed.operations.length, 2);
  assert.equal(committed.contentRevision, 5);
  assert.equal(
    dbOk.calls.filter((call) => call.name === "message_mutation_content_revision_v2").length,
    1,
    "content_revision advances once for the whole atomic document patch",
  );

  // Version mismatch on second locked row aborts before ANY UPDATE runs.
  lockedIds.length = 0;
  updatedIds.length = 0;
  const repoConflict = new PostgresMessageRepository(makeDb({ "m-a": 1, "m-z": 9 }));
  await assert.rejects(
    () => repoConflict.applyDocumentPatchBatch(batchArgs("batch-2", [
      { kind: "edit", messageId: "m-a", expectedEntityVersion: 1, editedAt: "2026-12-06T01:00:00.000Z", prepared: preparedMessage() },
      { kind: "recall", messageId: "m-z", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
    ])),
    (err) => err instanceof MessageAuthorityError && err.code === "message_version_conflict",
  );
  assert.deepEqual(updatedIds, [], "no UPDATE may execute when any target fails optimistic version check");

  // Duplicate target IDs and empty operations fail closed with 400 invalid_command.
  await assert.rejects(
    () => repoOk.applyDocumentPatchBatch(batchArgs("batch-empty", [])),
    (err) => err instanceof MessageAuthorityError && err.code === "invalid_command",
  );
  await assert.rejects(
    () => repoOk.applyDocumentPatchBatch(batchArgs("batch-dup", [
      { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
      { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
    ])),
    (err) => err instanceof MessageAuthorityError && err.code === "invalid_command",
  );
});

test("Message acknowledge persists multi-device Fresh Ink watermarks without advancing unread sequence", async () => {
  const makeAckDb = (cursorRow) => database((query) => placement(query) ?? (
    query.name?.startsWith("channel_capability_message_")
      ? [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {} }]
      : query.name === "message_ack_idempotency_read_v1" ? []
      : query.name === "message_ack_head_v1" ? [{ sequence: 12 }]
      : query.name === "message_ack_cursor_lock_v2" ? [cursorRow]
      : []
  ));
  const ackArgs = (suffix, extra) => ({
    requestId: `fi-ack-${suffix}`,
    commandId: `fi-cmd-${suffix}`,
    requestDigest: suffix.repeat(64),
    spaceId: "space-1",
    channelId: "channel-1",
    principal: { kind: "user", id: "user-1" },
    ...extra,
  });

  // 1. Sequence-only advance on a legacy cursor row (fresh_ink_seen_at = null)
  //    preserves the prior updated_at as seenAt so in-place edits above the fold stay visible.
  const seqAck = await new PostgresMessageRepository(makeAckDb({
    acknowledged_sequence: 10,
    version: 3,
    updated_at: "2026-12-10T18:00:00.000Z",
    fresh_ink_seen_at: null,
    fresh_ink_seen_blocks: {},
  })).acknowledge(ackArgs("3", { sequence: 11 }));
  assert.equal(seqAck.ackedSequence, 11);
  assert.equal(seqAck.freshInkReadState.seenAt, "2026-12-10T18:00:00.000Z");
  assert.ok(Date.parse(seqAck.freshInkReadState.readAt) > Date.parse("2026-12-10T18:00:00.000Z"));

  // 2. Fresh-ink-only single-block mark-seen does NOT jump acknowledged_sequence to committed head (12).
  const blockAckDb = makeAckDb({
    acknowledged_sequence: 10,
    version: 4,
    updated_at: "2026-12-10T18:00:00.000Z",
    fresh_ink_seen_at: "2026-12-10T18:00:00.000Z",
    fresh_ink_seen_blocks: { "m-3": "2026-12-10T18:05:00.000Z" },
  });
  const blockAck = await new PostgresMessageRepository(blockAckDb).acknowledge(ackArgs("4", {
    freshInkSeenBlocks: { "m-4": "2026-12-10T18:06:00.000Z" },
  }));
  assert.equal(blockAck.ackedSequence, 10);
  assert.equal(blockAck.advanced, false);
  assert.equal(blockAck.freshInkUpdated, true);
  assert.deepEqual(blockAck.freshInkReadState, {
    seenAt: "2026-12-10T18:00:00.000Z",
    readAt: "2026-12-10T18:00:00.000Z",
    seenBlocks: {
      "m-4": "2026-12-10T18:06:00.000Z",
      "m-3": "2026-12-10T18:05:00.000Z",
    },
  });

  // 3. Advancing freshInkSeenAt prunes seenBlocks at or below the new watermark.
  const dismissAck = await new PostgresMessageRepository(blockAckDb).acknowledge(ackArgs("5", {
    freshInkSeenAt: "2026-12-10T18:06:00.000Z",
  }));
  assert.equal(dismissAck.ackedSequence, 10);
  assert.equal(dismissAck.freshInkUpdated, true);
  assert.deepEqual(dismissAck.freshInkReadState, {
    seenAt: "2026-12-10T18:06:00.000Z",
    readAt: "2026-12-10T18:00:00.000Z",
  });
});

test("replies to app and system blocks succeed without authorizing non-principal attention targets", async () => {
  for (const author_kind of ["app", "system"]) {
    const { db, result } = await appendReplyTo({
      author_kind,
      author_id: author_kind === "app" ? "github" : "xmatrix",
      origin_channel_id: null,
      origin_owner_user_id: null,
      origin_instance_id: null,
    });
    assert.equal(result.messageId, "reply-1");
    assert.equal(
      db.calls.some((call) => call.name === "message_attention_authorize_v3"),
      false,
      `${author_kind} reply targets must not be submitted as user/agent attention targets`,
    );
  }
});
