import assert from "node:assert/strict";
import test from "node:test";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  isBillableMessage,
  MessageAuthorityError,
  PostgresMessageRepository,
} from "../dist/message-control.js";
import { assertControlError } from "./unit-helpers.fixture.mjs";
import { activePlacementRow, recordingDatabase as database, storedMessageRow } from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";

const OPEN_CH = { channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1, archived_at: null };
const placement = (q) => (q.name === "space_placement_resolve_v1" ? [activePlacementRow()] : registeredRunRows(q));
const cmdFields = () => ({ requestId: "request-1", commandId: "command-1", requestDigest: "1".repeat(64), spaceId: "space-1", channelId: "channel-1", messageId: "message-1" });
const preparedMessage = (overrides = {}) => ({
  codecId: "canonical-clone-cbor-v1", payloadSchemaVersion: 1, fieldPresenceBase64: "AA", payloadBundleBase64: "AA",
  bodyHash: "2".repeat(64), senderSnapshotDigest: "3".repeat(64), recordDigest: "4".repeat(64), recordEncodedBytes: 10,
  preview: { bodyPreview: "hello", senderSnapshot: { kind: "user", label: "User" } }, ...overrides,
});
const appendReq = (overrides = {}) => ({
  ...cmdFields(), sequence: 1, principal: { kind: "user", id: "user-1" }, senderKind: "user", senderId: "user-1",
  messageKind: "xmatrix.message.text", sentAt: "2026-08-30T00:00:00.000Z", prepared: preparedMessage(), senderSnapshot: { userId: "user-1" }, ...overrides,
});
const preflightRow = (overrides = {}) => ({
  command_kind: null, request_digest: null, result_json: null, channel_id: "channel-1", channel_mode: "open",
  channel_metadata_json: {}, channel_authorized: true, duplicate_exists: false, reservation_channel_id: "channel-1",
  reservation_sequence: 1, reservation_state: "reserved", reservation_fact_digest: null, ...overrides,
});
const provenRun = (overrides = {}) => ({
  owner_user_id: "owner-1", channel_id: "channel-1", run_status: "running", instance_status: "busy",
  instance_channel_id: "channel-1", channel_instance_id: "7", metadata_json: { executionKey: "execution-1" }, ...overrides,
});
const agentAuthRow = (overrides = {}) => {
  const run = provenRun(overrides.run);
  const owner = run.owner_user_id;
  const resources = { workspaces: [], models: [], capabilities: [] };
  return {
    run_json: run,
    binding_json: { space_id: "space-1", owner_user_id: owner, machine_id: "machine-1", harness: "codex", actor_user_id: owner, allocation_id: "allocation:run-1", authorization_digest: "a".repeat(64), grant_revision: 1, grant_execution_revision: 1, policy_revision: 1, policy_execution_revision: 1, requested_json: resources, ...overrides.binding },
    members_json: overrides.members ?? [{ user_id: owner, role: "owner" }],
    access_json: { grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources, policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources, ...overrides.access },
    actor_channel_authorized: true, target_agent_authorized: true, target_owner_authorized: true, source_agent_authorized: true, source_owner_authorized: true,
    duplicate_exists: false, reservation_channel_id: "channel-1", reservation_sequence: 1, reservation_state: "reserved", reservation_fact_digest: null, origin_message_id: null, ...overrides,
  };
};
const pubRow = (overrides = {}) => ({
  status: null, grace_until: null, seat_quantity: null, seat_count: null, prior_free_message_count: 0,
  free_message_count: 1, accepted: true, channel_id: "channel-1", sequence_confirmed: true, ...overrides,
});
const committedAppend = (q, searchRank) => (
  q.name === "message_append_commit_facts_v6" ? [{ search_rank: searchRank, content_revision: 0, channel_id: "channel-1" }]
    : q.name === "message_append_publish_unmetered_v5" ? [pubRow({ result_json: JSON.parse(q.values[4]) })] : undefined
);
const agentPrepRows = (q) => (
  q.name === "message_sender_agent_identity_v3" ? [{ instance_id: "instance-1", name: "Codex", runtime: "codex", owner_user_id: "owner-1", owner_email: "owner@example.test", metadata_json: {}, version: 3 }]
    : q.name === "message_prepare_observed_head_v1" ? [{ sequence: 9 }] : []
);
const historyPage = (rows = [], meta = {}) => {
  const head = { history_authorized: true, acknowledged_sequence: 0, content_revision: 0, history_head_sequence: 0, ...meta };
  const empty = { thread_channel_id: null, thread_updated_at: null, reply_count: null, reply_rows: null };
  return rows.length === 0 ? [{ ...head, message_id: null, ...empty }] : rows.map((row) => ({ ...head, ...empty, ...row }));
};

// ── Append: invocation intent, billing, attachments, attention, stop non-fencing ──

test("append commits structured invocation intent, live routing, card waits, billing notice, and attachments in budget", async () => {
  const body = "@codex:new:org/repo fix @alice", bodyHash = await digestCanonicalCloneCborV1(body);
  const invocationSelections = {
    schemaVersion: 1, sourceRevision: 1, sourceBodyHash: bodyHash,
    selections: [{ start: 0, end: 19, text: "@codex:new:org/repo", target: { kind: "capability", harness: "codex" } }],
  };
  const db = database((q) => placement(q) ?? (
    q.name === "message_append_preflight_launch_v1" ? [preflightRow()]
      : q.name === "registration_authority_active_v1" ? [{ mode: "composite" }]
      : q.name?.startsWith("channel_capability_runtime_") ? [OPEN_CH]
      : q.name === "message_invocation_selection_authorize_v1" ? [{ harness: "codex" }]
      : q.name === "message_attention_candidates_v5" ? [{ subject_id: "agent:codex-a", name: "codex" }, { subject_id: "agent:codex-b", name: "codex" }, { subject_id: "user:alice", name: "alice" }]
      : q.name === "message_attention_authorize_v3" ? q.values[2].map((subject_id) => ({ subject_id }))
      : q.name === "message_live_routing_v1" ? [{ recipient_count: "2", recipient_user_ids: ["alice", "bob"], instance_owner_user_ids: [], attention_summaries: [{ subject_id: "user:alice", unread_count: "1", message_id: "message-1", kind: "mention", timeline_sequence: "7", created_at: "2026-09-20T00:00:00.000Z", kinds: ["mention"] }] }]
      : (committedAppend(q, "pg:00000000000000000043") ?? [])
  ));
  const input = appendReq({ sentAt: "2026-09-20T00:00:00.000Z", prepared: preparedMessage({ bodyHash }), attentionBody: body, invocationSelections });
  const appended = await new PostgresMessageRepository(db).append(input);
  assert.deepEqual(appended.liveRouting, {
    recipientUserIds: ["alice", "bob"], instanceOwnerUserIds: [],
    recipientNotifications: [{ userId: "alice", notification: { reason: "mention", attention: { channelId: "channel-1", unreadAttentionCount: 1, lastAttentionAt: "2026-09-20T00:00:00.000Z", lastMessageId: "message-1", lastMessageSequence: 7, primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: "2026-09-20T00:00:00.000Z" } } }],
  });
  assert.equal("liveRouting" in JSON.parse(db.calls.find((c) => c.name === "message_append_publish_unmetered_v5").values[4]), false);
  const commit = db.calls.find((c) => c.name === "message_append_commit_facts_v6");
  assert.deepEqual(JSON.parse(commit.values[25]), { entityVersion: 1, bodyHash, targets: [], selections: invocationSelections });
  assert.deepEqual(JSON.parse(commit.values[28]), [{ subject_id: "user:alice", kind: "mention" }]);

  await new PostgresMessageRepository(db).append({ ...input, commandId: "command-card-wait", messageId: "message-card-wait", waitsOnUserIds: ["bob"] });
  const cardWait = db.calls.filter((c) => c.name === "message_append_commit_facts_v6").at(-1);
  assert.deepEqual(JSON.parse(cardWait.values[28]), [{ subject_id: "user:alice", kind: "mention" }, { subject_id: "user:bob", kind: "mention", waits: true }]);
  assert.equal(cardWait.values[29], false);
  await assertControlError(() => new PostgresMessageRepository(db).append({ ...input, invocationSelections: { ...invocationSelections, sourceRevision: 2 } }), { code: "invocation_selection_stale" });

  // Billing notice returned on commit, excluded from stored receipt
  const noticing = {
    id: "noticing", metered: true,
    async spaceCreated() {}, async spaceDeletion() { return null; }, async seatAdmission() { return null; }, async durableWrite() { return null; },
    message: { ctes: "admission AS MATERIALIZED (SELECT TRUE AS raised)", accepts: "TRUE", rejection: () => null, notice: (row) => (row.raised ? { key: "credits:2026-09-01:1", body: "80% used" } : null) },
  };
  const billDb = database((q) => placement(q) ?? (
    q.name === "message_append_preflight_v5" ? [preflightRow()]
      : q.name === "message_append_commit_facts_v6" ? [{ search_rank: "pg:00000000000000000042", content_revision: 0, channel_id: "channel-1" }]
      : q.name === "message_append_publish_noticing_v5" ? [pubRow({ raised: true, result_json: JSON.parse(q.values[4]) })] : []
  ));
  const billed = await new PostgresMessageRepository(billDb, false, noticing).append(appendReq());
  assert.deepEqual(billed.billingNotice, { key: "credits:2026-09-01:1", body: "80% used" });
  const publishCall = billDb.calls.find((c) => c.name === "message_append_publish_noticing_v5");
  assert.equal("billingNotice" in JSON.parse(publishCall.values[4]), false);
  assert.equal(publishCall.values[12], "user");

  // Unmetered append SQL structure & round-trip budget + attachments batching
  const stdDb = database((q) => placement(q) ?? (
    q.name === "message_append_preflight_v5" ? [preflightRow()]
      : (committedAppend(q, "pg:00000000000000000042") ?? (q.name === "message_attention_authorize_v3" ? [{ subject_id: "user:user-2" }] : []))
  ));
  const stdRes = await new PostgresMessageRepository(stdDb).append(appendReq({
    attentionTargets: [{ subjectId: "user:user-2", kind: "mention" }],
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  }));
  assert.deepEqual([stdRes.messageId, stdRes.searchRankSeq], ["message-1", "pg:00000000000000000042"]);
  const preCall = stdDb.calls.find((c) => c.name === "message_append_preflight_v5");
  assert.doesNotMatch(preCall.text, /FOR UPDATE/u);
  const commitCall = stdDb.calls.find((c) => c.name === "message_append_commit_facts_v6");
  const pubCall = stdDb.calls.find((c) => c.name === "message_append_publish_unmetered_v5");
  assert.ok(pubCall && stdDb.calls.some((c) => c.name === "message_live_routing_v1"));
  assert.doesNotMatch(pubCall.text, /space_billing_|archived_at IS NULL/u);
  assert.match(pubCall.text, /INSERT INTO data\.outbox/u);
  assert.match(pubCall.text, /INSERT INTO data\.idempotency_keys/u);
  assert.match(pubCall.text, /updated_at=GREATEST\(updated_at,\$6::timestamptz\)/u);
  assert.match(pubCall.text, /UPDATE data\.channels[\s\S]*RETURNING channel_id/u);
  assert.doesNotMatch(commitCall.text, /UPDATE data\.channels/u);
  assert.deepEqual(JSON.parse(commitCall.values[24]), { bodyPreview: "hello", senderSnapshot: { kind: "user", label: "User" } });
  assert.deepEqual(JSON.parse(commitCall.values[28]), [{ subject_id: "user:user-2", kind: "mention" }]);
  assert.ok(stdDb.calls.indexOf(pubCall) > stdDb.calls.indexOf(commitCall));
  assert.equal(stdDb.calls.some((c) => c.name === "space_placement_resolve_v1"), false);
  assert.ok(stdDb.calls.filter((c) => c.name).length + 2 <= 12);

  for (const count of [0, 1, 40]) {
    const attDb = database((q) => placement(q) ?? (q.name === "message_append_preflight_v5" ? [preflightRow()] : (committedAppend(q, "pg:00000000000000000042") ?? [])));
    await new PostgresMessageRepository(attDb).append(appendReq({
      requestId: `req-${count}`, commandId: `cmd-${count}`, messageId: `msg-${count}`, attachmentOwnerUserId: "user-1",
      attachments: Array.from({ length: count }, (_, i) => ({ id: `att-${i}`, objectKey: `objects/${i}`, contentHash: String(i % 10).repeat(64), size: i + 1, mimeType: "text/plain", name: `f-${i}.txt`, width: i + 10 })),
    }));
    const c = attDb.calls.find((x) => x.name === "message_append_commit_facts_v6");
    assert.equal(JSON.parse(c.values[27]).length, count);
    if (count > 0) {
      assert.equal(JSON.parse(c.values[27])[0].presentation_residual_json.width, 10);
      assert.match(c.text, /jsonb_to_recordset/u);
    }
  }
});

test("retired imperative Human and Agent stop messages never fence Runs on append", async () => {
  for (const attentionBody of ["/kill all", "@codex:1:stop", "/stop codex:1 wrong branch", "@xMatrix:stop", "please /kill all", "`/kill all`", "hello", undefined]) {
    const db = database((q) => placement(q) ?? (
      q.name === "message_append_preflight_v5" ? [preflightRow()]
        : (committedAppend(q, "pg:00000000000000000042") ?? (q.name === "channel_stop_fence_v4" ? [{ run_id: "run-1", version: 2, instance_id: "instance-1" }] : []))
    ));
    const res = await new PostgresMessageRepository(db).append(appendReq({
      sentAt: "2026-09-26T09:00:00.000Z", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
      ...(attentionBody === undefined ? {} : { attentionBody }),
    }));
    assert.equal(res.messageId, "message-1");
    assert.equal(db.calls.some((c) => c.name === "channel_stop_fence_v4"), false);
  }
  for (const body of ["/stop all verification", "hello", "please /stop all", undefined]) {
    const db = database((q) => placement(q) ?? (
      q.name === "message_append_agent_probe_v1" ? [{ command_kind: null, request_digest: null, result_json: null, run_channel_id: "channel-1" }]
        : q.name === "message_append_agent_authorize_v1" ? [agentAuthRow({ run: { owner_user_id: "user-owner", instance_status: "online", channel_instance_id: 1 } })]
        : (committedAppend(q, "pg:00000000000000000044") ?? [])
    ));
    await new PostgresMessageRepository(db).append(appendReq({
      requestId: "req-stop", commandId: "cmd-stop", messageId: "msg-stop", principal: { kind: "agent", id: "instance-1" },
      senderKind: "agent", senderId: "instance-1", sentAt: "2026-09-29T14:31:18.000Z", senderSnapshot: { agentId: "instance-1" },
      runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" }, ...(body === undefined ? {} : { attentionBody: body }),
    }));
    assert.equal(db.calls.some((c) => c.name === "channel_stop_fence_v4"), false);
    assert.ok(db.calls.filter((c) => c.name && c.name !== "space_placement_resolve_v1").length + 2 <= 12);
  }
});

test("PostgreSQL attention resolves display names, handles, ambiguity, broadcast, literal exclusions, and candidate limit", async () => {
  for (const [body, ambiguous, broadcast] of [
    ["＠王力 Hu please review", false, false],
    ["@alice please review", false, false],
    ["@Duplicate please review", true, false],
    ["@alice with @everyone", false, true],
  ]) {
    const db = database((q) => placement(q) ?? (
      q.name === "message_append_agent_probe_v1" ? [{ command_kind: null, request_digest: null, result_json: null, run_channel_id: "channel-1" }]
        : q.name === "message_append_agent_authorize_v1" ? [agentAuthRow({ run: { owner_user_id: "user-owner", instance_status: "online", channel_instance_id: 1 } })]
        : q.name === "message_attention_candidates_v5" ? [
            { subject_id: "agent:instance-1", name: "Manager" },
            { subject_id: "user:user-2", name: "王力 Hu", handle: "alice" },
            { subject_id: "user:user-3", name: "Duplicate" },
            { subject_id: "user:user-4", name: "Duplicate" },
          ]
        : (committedAppend(q, "pg:00000000000000000043") ?? [])
    ));
    const req = appendReq({
      requestId: "req-a", commandId: "cmd-a", messageId: "msg-a", principal: { kind: "agent", id: "instance-1" },
      senderKind: "agent", senderId: "instance-1", senderSnapshot: { agentId: "instance-1" },
      runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" }, attentionBody: body,
    });
    if (ambiguous) {
      await assertControlError(() => new PostgresMessageRepository(db).append(req), { code: "attention_target_ambiguous" });
      assert.equal(db.calls.some((c) => c.name === "message_append_commit_facts_v6"), false);
      continue;
    }
    await new PostgresMessageRepository(db).append(req);
    const mut = db.calls.find((c) => c.name === "message_append_commit_facts_v6");
    assert.deepEqual(JSON.parse(mut.values[28]), broadcast
      ? [{ subject_id: "user:user-2", kind: "broadcast" }, { subject_id: "user:user-3", kind: "broadcast" }, { subject_id: "user:user-4", kind: "broadcast" }]
      : [{ subject_id: "user:user-2", kind: "mention" }]);
    const cand = db.calls.find((c) => c.name === "message_attention_candidates_v5");
    assert.equal(cand.maxRows, 10_000);
    assert.match(cand.text, /LEFT JOIN control\.auth_users h ON h\.id=m\.user_id/u);
    assert.match(cand.text, /COUNT\(\*\) OVER \(\) AS total_count[\s\S]*LIMIT 10000/u);
    assert.deepEqual(mut.values.slice(18, 20), ["agent", "instance-1"]);
    assert.equal(db.calls.some((c) => c.name === "message_attention_authorize_v3"), false);
    assert.ok(db.calls.filter((c) => c.name && c.name !== "space_placement_resolve_v1").length + 2 <= 12);

    await new PostgresMessageRepository(db).append({ ...req, commandId: "cmd-lit", messageId: "msg-lit", attentionBody: "`@everyone`\n\n> @everyone\n\n@alice inspect" });
    assert.deepEqual(JSON.parse(db.calls.filter((c) => c.name === "message_append_commit_facts_v6").at(-1).values[28]), [{ subject_id: "user:user-2", kind: "mention" }]);
  }

  const overDb = database((q) => placement(q) ?? (
    q.name === "message_append_preflight_v5" ? [preflightRow()]
      : q.name === "message_attention_candidates_v5" ? [{ subject_id: "user:user-2", name: "alice", total_count: "10001" }] : []
  ));
  await assertControlError(new PostgresMessageRepository(overDb).append(appendReq({ requestId: "req-lim", commandId: "cmd-lim", messageId: "msg-lim", attentionBody: "@alice" })), {
    ErrorClass: MessageAuthorityError, code: "attention_candidate_limit_exceeded",
  });
  assert.equal(overDb.calls.some((c) => c.name === "message_append_commit_facts_v6"), false);
});

// ── History reads, placement fencing, cursors, and thread summaries ───────────

test("Message history reads fenced single_read, fails closed on denied/stale placement, supports cursors, and projects Thread summaries", async () => {
  const db = database((q) => placement(q) ?? (q.name === "message_history_sequence_tail_v7" ? historyPage([], { acknowledged_sequence: 4, content_revision: 9, history_head_sequence: 17 }) : []));
  assert.deepEqual(await new PostgresMessageRepository(db).history({ requestId: "h-1", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" } }), {
    messages: [], hasMore: false, principalAckedSequence: 4, contentRevision: 9, historyHeadSequence: 17,
  });
  assert.deepEqual([db.sessionOpens, db.sessionCloses], [1, 1]);
  assert.deepEqual(db.calls.filter((c) => c.name).map((c) => c.name), ["space_placement_resolve_v1", "message_history_sequence_tail_v7"]);
  const pageCtx = db.calls[db.calls.findIndex((c) => c.name === "message_history_sequence_tail_v7") - 1].context;
  assert.equal(pageCtx.statement, "single_read");
  assert.deepEqual(pageCtx.placement, { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 });
  const pageSql = db.calls.find((c) => c.name === "message_history_sequence_tail_v7").text;
  for (const pat of [/authorized_channel AS MATERIALIZED/u, /thread_summaries AS MATERIALIZED/u, /SELECT COUNT\(\*\) FROM data\.messages reply/u, /WHERE EXISTS \(SELECT 1 FROM authorized_channel\)/u, /CASE WHEN granted\.authorized THEN/u]) {
    assert.match(pageSql, pat);
  }
  assert.deepEqual(db.calls.filter((c) => /\b(INSERT|UPDATE|DELETE)\b|\bFOR\s+(UPDATE|SHARE|NO KEY)/iu.test(c.text ?? "")), []);

  // Denied & missing metadata row
  for (const rows of [[{ history_authorized: false, acknowledged_sequence: null, content_revision: null, history_head_sequence: null, message_id: null }], []]) {
    const deniedDb = database((q) => placement(q) ?? (q.name === "message_history_sequence_tail_v7" ? rows : []));
    await assertControlError(new PostgresMessageRepository(deniedDb).history({ requestId: "h-deny", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "stranger" } }), {
      ErrorClass: MessageAuthorityError, code: "channel_not_found",
    });
  }

  // Caller-resolved placement reuse & rejection when unusable
  const resolvedPlacement = { spaceId: "space-1", shardId: "shard-2", placementEpoch: 5, state: "active", targetShardId: null, planClass: "shared" };
  const placedDb = database((q) => (q.name === "message_history_sequence_tail_v7" ? historyPage() : []));
  await new PostgresMessageRepository(placedDb).history({ requestId: "h-p", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" }, resolvedPlacement });
  assert.equal(placedDb.calls.some((c) => c.name === "space_placement_resolve_v1"), false);
  assert.deepEqual(placedDb.calls.find((c) => c.context?.placement).context.placement, { spaceId: "space-1", shardId: "shard-2", placementEpoch: 5 });
  for (const stale of [{ state: "moving" }, { state: "blocked" }, { spaceId: "space-2" }]) {
    await assertControlError(
      new PostgresMessageRepository(database(() => assert.fail("no read"))).history({ requestId: "h-s", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" }, resolvedPlacement: { ...resolvedPlacement, ...stale } }),
      { code: "space_placement_unavailable", status: 503 },
    );
  }

  // afterSequence=0 and before timestamp cursors
  const curDb = database((q) => placement(q) ?? (q.name?.startsWith("message_history_sequence_") ? historyPage() : []));
  await new PostgresMessageRepository(curDb).history({ requestId: "h-after", spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, afterSequence: 0 });
  const afterQ = curDb.calls.find((c) => c.name === "message_history_sequence_after_v7");
  assert.deepEqual(afterQ.values, ["space-1", "channel-1", "agent", "instance-1", 50, 51, "agent:instance-1", 0]);
  assert.match(afterQ.text, /timeline_sequence > \$8::bigint[\s\S]*ORDER BY timeline_sequence ASC LIMIT \$6/u);

  await new PostgresMessageRepository(curDb).history({ requestId: "h-before", spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, before: "2026-09-10T00:00:00.000Z" });
  const beforeQ = curDb.calls.find((c) => c.name === "message_history_sequence_before_time_v7");
  assert.deepEqual(beforeQ.values, ["space-1", "channel-1", "agent", "instance-1", 50, 51, "agent:instance-1", "2026-09-10T00:00:00.000Z"]);
  assert.match(beforeQ.text, /sent_at < \$8::timestamptz/u);

  // Thread summary + legacy attachment version hydration
  const row = (o = {}) => storedMessageRow("2026-09-02T00:00:00.000Z", { message_id: "root-message", author_id: "user-1", message_kind: "message", ...o });
  const threadDb = database((q) => placement(q) ?? (
    q.name === "message_history_sequence_tail_v7" ? historyPage([row({
      attachments_json: [{ id: "image-1", contentHash: "a".repeat(64) }],
      thread_channel_id: "thread-1", thread_updated_at: "2026-09-02T01:00:00.000Z", reply_count: 1,
      reply_rows: [row({ message_id: "reply-1", channel_id: "thread-1", timeline_sequence: 2 })],
    })])
      : q.name === "message_history_attachment_versions_v1" ? [{ message_id: "root-message", attachment_id: "image-1", version: 5, content_hash: "a".repeat(64) }] : []
  ));
  const tr = await new PostgresMessageRepository(threadDb).history({ requestId: "h-th", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" } });
  assert.deepEqual([tr.messages[0].threadSummary.channelId, tr.messages[0].attachments[0].version, tr.messages[0].threadSummary.replyCount], ["thread-1", 5, 1]);
  assert.deepEqual(tr.messages[0].threadSummary.replies.map((x) => x.messageId), ["reply-1"]);
  const thSql = threadDb.calls.find((c) => c.name === "message_history_sequence_tail_v7").text;
  assert.match(thSql, /root_copy_message_id/u);
  assert.match(thSql, /ORDER BY reply\.timeline_sequence DESC LIMIT 2/u);
  assert.match(thSql, /FROM history_page shown\s+ORDER BY shown\.timeline_sequence DESC LIMIT \$5/u);
  assert.doesNotMatch(thSql, /author_kind NOT IN \('agent','app'\)/u);
  const followUp = threadDb.calls[threadDb.calls.findIndex((c) => c.name === "message_history_attachment_versions_v1") - 1];
  assert.deepEqual([followUp.context.statement, followUp.context.placement.shardId], ["single_read", "shard-0"]);
});

// ── Receipts, sender identity, prepareAppend, sequence reservations, live routing ──

test("HTTP append receipts, senderIdentity, prepareAppend fences, sequence reservations, and liveDeliveryRouting", async () => {
  // Receipt auth & closed output
  const deniedRec = database((q) => placement(q) ?? []);
  await assertControlError(new PostgresMessageRepository(deniedRec).httpAppendReceipt({ requestId: "r-deny", spaceId: "space-1", channelId: "channel-1", messageId: "message-1", principal: { kind: "user", id: "user-1" } }), { code: "channel_not_found" });
  assert.equal(deniedRec.calls.some((q) => q.name === "message_http_append_receipt_v1"), false);

  const receipt = { spaceId: "space-1", channelId: "channel-1", messageId: "message-1", sequence: 3, bodyHash: "a".repeat(64), senderSnapshot: { kind: "user", userId: "user-1", token: "PRIVATE_SENTINEL" }, body: "PRIVATE_SENTINEL", payloadBundleBase64: "PRIVATE_SENTINEL" };
  const publication = { bodyHash: receipt.bodyHash, sequence: 3, senderKind: "user", senderId: "user-1" };
  let rows = [{ receipt, publication, message_exists: true }];
  const recRepo = new PostgresMessageRepository(database((q) => placement(q) ?? (q.name?.startsWith("channel_capability_message_") ? [OPEN_CH] : q.name === "message_http_append_receipt_v1" ? rows : [])));
  const recIn = { requestId: "r-safe", spaceId: "space-1", channelId: "channel-1", messageId: "message-1", principal: { kind: "user", id: "user-1" } };
  const recRes = await recRepo.httpAppendReceipt(recIn);
  assert.deepEqual([recRes.status, JSON.stringify(recRes).includes("PRIVATE_SENTINEL"), recRes.agentSendFingerprint], ["committed", false, undefined]);
  assert.deepEqual(recRes.sender, { kind: "user", id: "user-1" });
  for (const fp of ["b".repeat(64), "PRIVATE_SENTINEL", "b".repeat(65)]) {
    rows = [{ receipt: { ...receipt, agentSendFingerprint: fp }, publication, message_exists: true }];
    const n = await recRepo.httpAppendReceipt(recIn);
    assert.equal(n.agentSendFingerprint, fp.length === 64 ? fp : undefined);
    assert.equal(JSON.stringify(n).includes("PRIVATE_SENTINEL"), false);
  }
  for (const field of ["spaceId", "channelId", "messageId"]) {
    rows = [{ receipt: { ...receipt, [field]: "foreign" }, publication, message_exists: false }];
    assert.equal((await recRepo.httpAppendReceipt(recIn)).status, "receipt_unavailable");
  }
  rows = [{ receipt: null, message_exists: true }];
  assert.equal((await recRepo.httpAppendReceipt(recIn)).status, "receipt_unavailable");
  rows = [{ receipt: { ...receipt, agentSendFingerprint: "b".repeat(64) }, publication: null, message_exists: true }];
  const unavail = await recRepo.httpAppendReceipt(recIn);
  assert.deepEqual([unavail.status, unavail.agentSendFingerprint], ["receipt_unavailable", undefined]);
  rows = [{ receipt: null, message_exists: false }];
  assert.equal((await recRepo.httpAppendReceipt(recIn)).status, "not_found");
  rows = [];
  await assertControlError(recRepo.httpAppendReceipt(recIn), { code: "receipt_unavailable" });
  await assertControlError(recRepo.httpAppendReceipt({ ...recIn, messageId: "a".repeat(161) }), { code: "invalid_command" });
  await assertControlError(recRepo.httpAppendReceipt({ ...recIn, principal: { kind: "agent", id: "instance-1" } }), { code: "agent_run_forbidden" });

  // senderIdentity & human prepareAppend
  const idDb = database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [OPEN_CH]
      : q.name === "message_sender_user_identity_v2" ? [{ user_id: "user-1", email: "user@example.com", display_name: "User One", avatar_url: "https://example.com/avatar.png", version: 7 }]
      : q.name === "message_prepare_context_v9" ? [{ sequence: 41, sender_identity: { kind: "user", id: "user-1", email: null, displayName: "User", avatarUrl: null, version: 2 }, channel_authorized: true }] : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(idDb).senderIdentity({ requestId: "s-1", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" } }), {
    kind: "user", id: "user-1", email: "user@example.com", displayName: "User One", avatarUrl: "https://example.com/avatar.png", version: 7,
  });
  assert.deepEqual(idDb.calls.find((c) => c.name === "message_sender_user_identity_v2").values, ["space-1", "user-1"]);
  const prep = await new PostgresMessageRepository(idDb).prepareAppend({
    requestId: "prep-1", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" },
    senderPrincipal: { kind: "user", id: "user-1" }, placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });
  assert.equal(prep.sequence, 41);
  assert.equal(idDb.calls.filter((c) => c.name?.startsWith("message_prepare_")).length, 1);

  // Agent prepareAppend proof, offline resilience, and terminal/mismatch fences (XMATRIX-HUB-F0)
  let runOverrides = {};
  const agentDb = database((q) => placement(q) ?? (
    q.name === "message_append_run_proof_v3" ? [provenRun(runOverrides)]
      : q.name?.startsWith("channel_capability_message_") ? [OPEN_CH] : agentPrepRows(q)
  ));
  const agentPrepIn = { requestId: "prep-a", spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" }, runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" } };
  const agentPrep = await new PostgresMessageRepository(agentDb).prepareAppend(agentPrepIn);
  assert.deepEqual(agentPrep.agentRunIdentity, { runId: "run-1", instanceId: "instance-1", channelId: "channel-1", channelInstanceId: 7, registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" } });
  assert.equal(agentPrep.senderIdentity.name, "Codex");
  runOverrides = { instance_status: "offline" };
  await new PostgresMessageRepository(agentDb).prepareAppend(agentPrepIn);
  for (const [overrides, reason] of [
    [{ instance_status: "online", instance_channel_id: "channel-2" }, "instance_channel_mismatch"],
    [{ run_status: "stopping" }, "run_not_live"],
    [{ run_status: "stopped" }, "run_not_live"],
    [{ run_status: "completed" }, "run_not_live"],
    [{ metadata_json: { executionKey: "execution-1", instanceDeletion: { at: "2026-12-01T00:00:00Z" } } }, "instance_deleted"],
    [{ metadata_json: { executionKey: "execution-1", instanceHandoff: { targetRunId: "run-2" } } }, "instance_handed_off"],
    [{ metadata_json: { executionKey: "other-key" } }, "execution_key_mismatch"],
  ]) {
    runOverrides = overrides;
    await assert.rejects(new PostgresMessageRepository(agentDb).prepareAppend(agentPrepIn), (e) => e instanceof MessageAuthorityError && e.code === "agent_run_forbidden" && e.reason === reason, reason);
  }

  // Sequence reservation: allocate, replay, collision reallocation, and reconcileAppend
  const seqDb = database((q) => placement(q) ?? (
    q.name === "message_sequence_allocate_v1" ? [{ allocated_sequence: 42 }]
      : q.name === "message_sequence_reservation_insert_v1" ? [{ channel_id: "channel-1", sequence: 42, state: "reserved" }] : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(seqDb).reserveAppendSequence({ requestId: "res-1", commandId: "cmd-1", spaceId: "space-1", channelId: "channel-1", observedPostgresHead: 41 }), { sequence: 42, state: "reserved" });
  assert.deepEqual(seqDb.calls.find((c) => c.name === "message_sequence_allocate_v1").values.slice(0, 3), ["space-1", "channel-1", 41]);

  const replaySeqDb = database((q) => placement(q) ?? (q.name === "message_sequence_reservation_read_v1" ? [{ channel_id: "channel-1", sequence: 7, state: "committed" }] : []));
  assert.deepEqual(await new PostgresMessageRepository(replaySeqDb).reserveAppendSequence({ requestId: "res-2", commandId: "cmd-1", spaceId: "space-1", channelId: "channel-1", observedPostgresHead: 9 }), { sequence: 7, state: "committed" });
  assert.equal(replaySeqDb.calls.some((c) => c.name === "message_sequence_allocate_v1"), false);

  const collDb = database((q) => placement(q) ?? (
    q.name === "message_sequence_reservation_read_v1" ? [{ channel_id: "channel-1", sequence: 7, state: "reserved" }]
      : q.name === "message_sequence_reservation_collision_v1" ? [{ message_id: "prior-worker" }]
      : q.name === "message_sequence_allocate_v1" ? [{ allocated_sequence: 9 }]
      : q.name === "message_sequence_reservation_reallocate_v2" ? [{ channel_id: "channel-1", sequence: 9, state: "reserved" }] : []
  ));
  assert.deepEqual(await new PostgresMessageRepository(collDb).reserveAppendSequence({ requestId: "res-3", commandId: "cmd-1", spaceId: "space-1", channelId: "channel-1", observedPostgresHead: 8 }), { sequence: 9, state: "reserved" });
  const realloc = collDb.calls.find((c) => c.name === "message_sequence_reservation_reallocate_v2");
  assert.equal(realloc.values[5], 7);
  assert.deepEqual([...new Set([...realloc.text.matchAll(/\$(\d+)/gu)].map((m) => Number(m[1])))].sort((a, b) => a - b), realloc.values.map((_, i) => i + 1));

  const recAppDb = database((q) => placement(q) ?? (q.name === "message_append_reconcile_v1" ? [{ command_kind: "message-append", request_digest: "1".repeat(64), result_json: { messageId: "message-1", sequence: 7 } }] : []));
  assert.deepEqual(await new PostgresMessageRepository(recAppDb).reconcileAppend({ requestId: "rec-1", commandId: "cmd-1", requestDigest: "1".repeat(64), spaceId: "space-1" }), { messageId: "message-1", sequence: 7 });

  // Live routing overflow, attention summary, and active Run owner audience
  const overRouting = database((q) => placement(q) ?? (
    q.name === "message_live_routing_source_v1" ? [{ author_kind: "user", author_id: "user-1", metadata_json: {} }]
      : q.name === "message_live_routing_v1" ? [{ recipient_count: "10001", recipient_user_ids: ["user-1"], instance_owner_user_ids: [], attention_summaries: [] }] : []
  ));
  await assertControlError(new PostgresMessageRepository(overRouting).liveDeliveryRouting({ requestId: "lr-1", spaceId: "space-1", channelId: "channel-1", messageId: "message-1" }), { ErrorClass: MessageAuthorityError, code: "live_recipient_limit_exceeded" });
  assert.equal(overRouting.calls.find((c) => c.name === "message_live_routing_v1").maxRows, 1);

  const routingDb = database((q) => placement(q) ?? (
    q.name === "message_live_routing_source_v1" ? [{ author_kind: "agent", author_id: "instance-1", metadata_json: {} }]
      : q.name === "message_live_routing_attention_v1" ? [{ subject_id: "user:user-2", kind: "mention" }]
      : q.name === "message_live_routing_v1" ? [{ recipient_count: "2", recipient_user_ids: ["user-1", "user-2"], instance_owner_user_ids: ["owner-a", "owner-b"], attention_summaries: [{ subject_id: "user:user-2", unread_count: "2", message_id: "message-1", kind: "mention", timeline_sequence: "9", created_at: "2026-09-26T00:00:00.000Z", kinds: ["mention", "reply"] }] }]
      : q.name === "message_live_audience_v1" ? [{ recipient_count: "1", recipient_user_ids: ["user-1"], instance_owner_user_ids: ["owner-a", "owner-b"] }] : []
  ));
  const lr = await new PostgresMessageRepository(routingDb).liveDeliveryRouting({ requestId: "lr-2", spaceId: "space-1", channelId: "channel-1", messageId: "message-1" });
  assert.deepEqual(lr.instanceOwnerUserIds, ["owner-a", "owner-b"]);
  assert.equal(lr.recipientNotifications[0].notification.attention.unreadAttentionCount, 2);
  assert.deepEqual(await new PostgresMessageRepository(routingDb).liveAudience({ requestId: "la-1", spaceId: "space-1", channelId: "channel-1" }), { recipientUserIds: ["user-1"], instanceOwnerUserIds: ["owner-a", "owner-b"] });
});

// ── Acknowledge, mutations, edit budget, redaction, cross-channel replies, document patch batch, Fresh Ink ──

test("Message acknowledge advisory lock, messageId cursor, Fresh Ink watermarks, and billability", async () => {
  const ackDb = database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [OPEN_CH]
      : q.name === "message_ack_head_v1" ? [{ sequence: 7 }]
      : q.name === "message_ack_cursor_lock_v2" ? [{ acknowledged_sequence: 6, version: 2, updated_at: "2026-09-04T00:00:00.000Z" }] : []
  ));
  assert.equal((await new PostgresMessageRepository(ackDb).acknowledge({ requestId: "ack-1", commandId: "command-1", requestDigest: "1".repeat(64), spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" }, sequence: 7 })).ackedSequence, 7);
  const lockIdx = ackDb.calls.findIndex((c) => c.name === "message_ack_idempotency_lock_v1");
  const readIdx = ackDb.calls.findIndex((c) => c.name === "message_ack_idempotency_read_v1");
  assert.ok(lockIdx >= 0 && lockIdx < readIdx);
  assert.match(ackDb.calls[lockIdx].text, /pg_advisory_xact_lock[\s\S]*message-ack:/u);

  const curInput = { requestId: "c-1", commandId: "cc-1", requestDigest: "2".repeat(64), spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, messageId: "summon-message" };
  const mkCurDb = ({ target = 4, authorized = true, replay } = {}) => database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? (authorized ? [OPEN_CH] : [])
      : q.name === "message_ack_idempotency_read_v1" ? (replay ? [replay] : [])
      : q.name === "message_ack_head_v1" ? [{ sequence: 9 }]
      : q.name === "message_ack_target_v1" ? (target === null ? [] : [{ sequence: target }]) : []
  ));
  const curDb = mkCurDb();
  const curRes = await new PostgresMessageRepository(curDb).acknowledge(curInput);
  assert.deepEqual([curRes.ackedSequence, curRes.committedSequence], [4, 9]);
  assert.equal(curDb.calls.find((c) => c.name === "message_ack_cursor_write_v2").values[3], 4);
  for (const [target, extra, code] of [[null, {}, "message_not_found"], [4, { sequence: 5 }, "invalid_command"]]) {
    const badDb = mkCurDb({ target });
    await assertControlError(new PostgresMessageRepository(badDb).acknowledge({ ...curInput, ...extra }), { code });
    assert.equal(badDb.calls.some((c) => c.name === "message_ack_cursor_write_v2"), false);
  }
  const deniedCur = mkCurDb({ authorized: false });
  await assert.rejects(new PostgresMessageRepository(deniedCur).acknowledge(curInput));
  assert.equal(deniedCur.calls.some((c) => c.name === "message_ack_target_v1"), false);
  const replayedCur = mkCurDb({ replay: { command_kind: "message-acknowledge", request_digest: curInput.requestDigest, result_json: { ackedSequence: 4 } } });
  assert.deepEqual(await new PostgresMessageRepository(replayedCur).acknowledge(curInput), { ackedSequence: 4 });
  assert.equal(replayedCur.calls.some((c) => c.name === "message_ack_target_v1"), false);

  // Fresh Ink watermarks
  const fiDb = (cursorRow) => database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [OPEN_CH]
      : q.name === "message_ack_head_v1" ? [{ sequence: 12 }]
      : q.name === "message_ack_cursor_lock_v2" ? [cursorRow] : []
  ));
  const fiArgs = (s, extra) => ({ requestId: `fi-${s}`, commandId: `fic-${s}`, requestDigest: s.repeat(64), spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" }, ...extra });
  const seqAck = await new PostgresMessageRepository(fiDb({ acknowledged_sequence: 10, version: 3, updated_at: "2026-12-10T18:00:00.000Z", fresh_ink_seen_at: null, fresh_ink_seen_blocks: {} })).acknowledge(fiArgs("3", { sequence: 11 }));
  assert.deepEqual([seqAck.ackedSequence, seqAck.freshInkReadState.seenAt], [11, "2026-12-10T18:00:00.000Z"]);
  assert.ok(Date.parse(seqAck.freshInkReadState.readAt) > Date.parse("2026-12-10T18:00:00.000Z"));
  const blockFiDb = fiDb({ acknowledged_sequence: 10, version: 4, updated_at: "2026-12-10T18:00:00.000Z", fresh_ink_seen_at: "2026-12-10T18:00:00.000Z", fresh_ink_seen_blocks: { "m-3": "2026-12-10T18:05:00.000Z" } });
  const blockAck = await new PostgresMessageRepository(blockFiDb).acknowledge(fiArgs("4", { freshInkSeenBlocks: { "m-4": "2026-12-10T18:06:00.000Z" } }));
  assert.deepEqual([blockAck.ackedSequence, blockAck.advanced, blockAck.freshInkUpdated], [10, false, true]);
  assert.deepEqual(blockAck.freshInkReadState, { seenAt: "2026-12-10T18:00:00.000Z", readAt: "2026-12-10T18:00:00.000Z", seenBlocks: { "m-4": "2026-12-10T18:06:00.000Z", "m-3": "2026-12-10T18:05:00.000Z" } });
  const dismissAck = await new PostgresMessageRepository(blockFiDb).acknowledge(fiArgs("5", { freshInkSeenAt: "2026-12-10T18:06:00.000Z" }));
  assert.deepEqual(dismissAck.freshInkReadState, { seenAt: "2026-12-10T18:06:00.000Z", readAt: "2026-12-10T18:00:00.000Z" });

  // Billability matrix
  for (const [kind, msgKind, expected] of [
    ["user", "xmatrix.message.text", true], ["agent", "xmatrix.message.text", true], ["app", "xmatrix.message.text", true],
    ["user", "xmatrix.system.runtime-failure", false], ["user", "xmatrix.onboarding.v1", false], ["system", "xmatrix.message.text", false],
  ]) assert.equal(isBillableMessage(kind, msgKind), expected);
});

test("Message mutations (CAS, tombstone finalize, edit round-trip budget, redaction sentinel, document patch batch) and cross-Channel origins/replies", async () => {
  const mutRow = (o = {}) => ({ space_id: "space-1", channel_id: "channel-1", message_id: "message-1", entity_version: 2, author_kind: "user", author_id: "user-1", deleted_at: null, ...o });
  const tombReq = (o = {}) => ({ ...cmdFields(), expectedEntityVersion: 1, principal: { kind: "user", id: "user-1" }, kind: "delete", redactedContentHash: "2".repeat(64), ...o });

  // CAS conflict rejects before update
  const casDb = database((q) => placement(q) ?? (q.name?.startsWith("channel_capability_message_") ? [OPEN_CH] : q.name === "message_mutation_candidate_lock_v1" ? [mutRow()] : []));
  await assertControlError(new PostgresMessageRepository(casDb).tombstone(tombReq()), { ErrorClass: MessageAuthorityError, code: "message_version_conflict" });
  assert.equal(casDb.calls.some((c) => c.name === "message_delete_update_v1"), false);

  // Tombstone binds redaction scope and collapses finalize
  const tombDb = database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [{ ...OPEN_CH, mode: "closed" }]
      : q.name === "message_mutation_candidate_lock_v1" ? [mutRow({ timeline_sequence: 8, entity_version: 1 })]
      : q.name === "message_delete_update_v1" ? [{ message_id: "message-1" }]
      : q.name === "message_mutation_finalize_v1" ? [{ content_revision: "9" }] : []
  ));
  const tombRes = await new PostgresMessageRepository(tombDb).tombstone(tombReq({ requestId: "req-del", commandId: "cmd-del" }));
  assert.deepEqual([tombRes.spaceId, tombRes.visibilityScopeId, tombRes.contentRevision], ["space-1", "channel:channel-1", 9]);
  assert.equal(tombDb.calls.find((c) => c.name === "message_delete_update_v1").values[7], `redacted:${"2".repeat(64)}`);
  assert.match(String(tombDb.calls.find((c) => c.name === "message_mutation_finalize_v1").values[10]), /channel:channel-1/u);
  for (const old of ["message_mutation_ledger_v1", "message_mutation_outbox_v1", "message_mutation_content_revision_v2", "message_mutation_idempotency_write_v1"]) {
    assert.equal(tombDb.calls.some((c) => c.name === old), false);
  }

  // Edit collapses copy-on-first-edit + finalize + live routing within 12 RT budget
  const editReplies = {
    message_mutation_candidate_lock_v1: [mutRow({ timeline_sequence: 4, entity_version: 1, payload_kind: "prose", payload_bundle_base64: "AA", recalled_at: null, sent_at: "2026-12-07T08:00:00.000Z" })],
    message_edit_update_v1: [{ message_id: "message-1" }],
    message_mutation_finalize_v1: [{ content_revision: "12" }],
    message_live_routing_v1: [{ recipient_count: "1", recipient_user_ids: ["user-1"], instance_owner_user_ids: [], attention_summaries: [], open_questions: [] }],
  };
  const editDb = database((q) => placement(q) ?? (q.name?.startsWith("channel_capability_message_") ? [OPEN_CH] : (editReplies[q.name] ?? [])));
  const edited = await new PostgresMessageRepository(editDb).updatePrepared({
    requestId: "req-eb", commandId: "cmd-eb", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
    expectedEntityVersion: 1, requestDigest: "1".repeat(64), principal: { kind: "user", id: "user-1" },
    editedAt: "2026-12-07T09:00:00.000Z", prepared: preparedMessage(), recordBlockRevision: true, previousBody: "before", nextBody: "after", includeLiveRouting: true,
  });
  assert.deepEqual([edited.entityVersion, edited.contentRevision], [2, 12]);
  const editNames = editDb.calls.map((c) => c.name).filter(Boolean);
  assert.ok(editNames.includes("block_revision_insert_pair_v1") && !editNames.includes("block_revision_insert_v1"));
  assert.equal(editNames.filter((n) => n !== "space_placement_resolve_v1").length, 9);

  // Redaction sentinel hidden on read
  const redDb = database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [OPEN_CH]
      : q.name === "message_mutation_candidate_read_v1" ? [storedMessageRow("2026-08-30T00:00:00.000Z", { author_id: "user-1", payload_kind: "redacted", payload_ref: `redacted:${"2".repeat(64)}`, payload_bundle_base64: null })] : []
  ));
  const redMsg = await new PostgresMessageRepository(redDb).mutationCandidate({ requestId: "req-red", spaceId: "space-1", channelId: "channel-1", messageId: "message-1", principal: { kind: "user", id: "user-1" } });
  assert.deepEqual([redMsg.payloadKind, redMsg.payloadRef], ["redacted", ""]);

  // Cross-Channel origin tracking & reply relays (including app/system non-principal reply targets)
  const crossDb = ({ handling = "source-1" } = {}) => database((q) => placement(q) ?? (
    q.name === "message_append_run_proof_v3" ? [provenRun()]
      : q.name === "agent_channel_registered_run_access_v2" ? [{ owner_user_id: "owner-1", channel_id: "channel-1", status: "running", metadata_json: { executionKey: "execution-1" }, instance_channel_id: "channel-1" }]
      : q.name?.startsWith("channel_capability_") ? [{ ...OPEN_CH, channel_id: q.values?.[1] ?? "channel-2" }]
      : q.name === "message_append_run_origin_v1" ? (handling ? [{ source_message_id: handling }] : []) : agentPrepRows(q)
  ));
  const c1 = crossDb();
  const c1Prep = await new PostgresMessageRepository(c1).prepareAppend({ requestId: "p-link", spaceId: "space-1", channelId: "channel-2", principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" }, runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" } });
  assert.deepEqual(c1Prep.agentRunIdentity.origin, { channelId: "channel-1", runId: "run-1", messageId: "source-1" });
  assert.deepEqual((await new PostgresMessageRepository(crossDb({ handling: null })).prepareAppend({ requestId: "p-idle", spaceId: "space-1", channelId: "channel-2", principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" }, runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" } })).agentRunIdentity.origin, { channelId: "channel-1", runId: "run-1" });
  const cHome = crossDb();
  assert.equal((await new PostgresMessageRepository(cHome).prepareAppend({ requestId: "p-home", spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, senderPrincipal: { kind: "agent", id: "instance-1" }, runProof: { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" } })).agentRunIdentity.origin, undefined);
  assert.equal(cHome.calls.some((c) => c.name === "message_append_run_origin_v1"), false);

  const appendReplyTo = async (replyTarget, senderSnapshot = { userId: "user-1", kind: "user", label: "Ada", avatarUrl: "https://a/ada.png" }) => {
    const bh = await digestCanonicalCloneCborV1("sounds good");
    const rdb = database((q) => placement(q) ?? (
      q.name === "message_append_preflight_v5" ? [preflightRow()]
        : q.name?.startsWith("channel_capability_runtime_") ? [OPEN_CH]
        : q.name === "message_append_reply_target_v3" ? [replyTarget]
        : q.name === "message_attention_authorize_v3" ? q.values[2].map((subject_id) => ({ subject_id }))
        : (committedAppend(q, "pg:00000000000000000043") ?? [])
    ));
    const res = await new PostgresMessageRepository(rdb).append(appendReq({ requestId: "r-rep", commandId: "c-rep", messageId: "reply-1", sentAt: "2026-09-25T00:00:00.000Z", prepared: preparedMessage({ bodyHash: bh }), senderSnapshot, attentionBody: "sounds good", replyToMessageId: "link-1" }));
    return { db: rdb, result: res };
  };
  const hReply = await appendReplyTo({ author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-origin", origin_owner_user_id: "owner-1", origin_instance_id: "channel-origin:3" });
  assert.deepEqual(hReply.result.replyOrigin, { channelId: "channel-origin", messageId: "link-1", ownerUserId: "owner-1", requesterInstanceId: "channel-origin:3", replier: { kind: "user", label: "Ada", avatarUrl: "https://a/ada.png" } });
  assert.deepEqual(hReply.db.calls.find((c) => c.name === "message_append_commit_facts_v6").values.slice(21, 24), [null, null, null]);
  const reg = { ownerUserId: "owner-1", machineId: "server", harness: "claude" };
  const aReply = await appendReplyTo({ author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-origin", origin_owner_user_id: "owner-1" }, { registration: reg, kind: "agent", agentId: "agent-7", instanceId: "channel-origin:2", label: "claude:2", userId: "owner-1" });
  assert.deepEqual(aReply.result.replyOrigin.replier, { registration: reg, kind: "agent", label: "claude:2", agentId: "agent-7", instanceId: "channel-origin:2" });
  for (const t of [
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: null, origin_owner_user_id: null },
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-origin", origin_owner_user_id: null },
    { author_kind: "agent", author_id: "instance-1", origin_channel_id: "channel-1", origin_owner_user_id: "owner-1" },
  ]) assert.equal((await appendReplyTo(t)).result.replyOrigin, undefined);
  for (const ak of ["app", "system"]) {
    const r = await appendReplyTo({ author_kind: ak, author_id: ak === "app" ? "github" : "xmatrix", origin_channel_id: null, origin_owner_user_id: null, origin_instance_id: null });
    assert.equal(r.result.messageId, "reply-1");
    assert.equal(r.db.calls.some((c) => c.name === "message_attention_authorize_v3"), false);
  }

  // applyDocumentPatchBatch sorted locks, atomic conflict abort, and validation
  const lockedIds = [], updatedIds = [];
  const mkBatchDb = (versions) => database((q) => placement(q) ?? (
    q.name?.startsWith("channel_capability_message_") ? [{ authorized: true, mode: "open" }]
      : q.name === "message_mutation_candidates_lock_v1" ? (() => { lockedIds.push(...q.values[2]); return q.values[2].map((id) => storedMessageRow("2026-12-06T00:00:00.000Z", { message_id: id, timeline_sequence: id === "m-a" ? 1 : 2, entity_version: versions[id], author_id: "user-1", position: null, parent_message_id: null })); })()
      : (q.name === "message_edit_update_v1" || q.name === "message_recall_update_v1") ? (() => { updatedIds.push(q.values[2]); return [{ message_id: q.values[2] }]; })()
      : q.name === "message_document_patch_finalize_v1" ? [{ content_revision: 5 }] : []
  ));
  const batchArgs = (id, operations) => ({ requestId: `req-${id}`, commandId: `cmd-${id}`, requestDigest: "1".repeat(64), spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" }, operations });
  const dbOk = mkBatchDb({ "m-a": 1, "m-z": 1 });
  const repoOk = new PostgresMessageRepository(dbOk);
  const committed = await repoOk.applyDocumentPatchBatch(batchArgs("b1", [
    { kind: "edit", messageId: "m-z", expectedEntityVersion: 1, editedAt: "2026-12-06T01:00:00.000Z", prepared: preparedMessage() },
    { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
  ]));
  assert.deepEqual([lockedIds, updatedIds, committed.operations.length, committed.contentRevision], [["m-a", "m-z"], ["m-z", "m-a"], 2, 5]);
  assert.equal(dbOk.calls.filter((c) => c.name === "message_document_patch_finalize_v1").length, 1);

  lockedIds.length = 0; updatedIds.length = 0;
  await assertControlError(() => new PostgresMessageRepository(mkBatchDb({ "m-a": 1, "m-z": 9 })).applyDocumentPatchBatch(batchArgs("b2", [
    { kind: "edit", messageId: "m-a", expectedEntityVersion: 1, editedAt: "2026-12-06T01:00:00.000Z", prepared: preparedMessage() },
    { kind: "recall", messageId: "m-z", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
  ])), { ErrorClass: MessageAuthorityError, code: "message_version_conflict" });
  assert.deepEqual(updatedIds, []);
  await assertControlError(() => repoOk.applyDocumentPatchBatch(batchArgs("empty", [])), { ErrorClass: MessageAuthorityError, code: "invalid_command" });
  await assertControlError(() => repoOk.applyDocumentPatchBatch(batchArgs("dup", [
    { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
    { kind: "recall", messageId: "m-a", expectedEntityVersion: 1, redactedContentHash: "5".repeat(64) },
  ])), { ErrorClass: MessageAuthorityError, code: "invalid_command" });
});
