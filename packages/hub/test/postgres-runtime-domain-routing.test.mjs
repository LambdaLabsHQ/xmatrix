import assert from "node:assert/strict";
import test from "node:test";
import { registeredRunRows } from "../../db/test/registered-run.fixture.mjs";
import { recordingDatabase } from "../../db/test/recording-database.fixture.mjs";
import { refreshAgentRoutingQuota, registrationQuotaProbeTargetReader } from "../src/agent-routing-quota-refresh.ts";
import { runtimeRepository } from "../src/runtime.ts";
import { postgresMessageAttachmentAuthorityRequest } from "../src/postgres-message-attachment-authority.ts";
import { inspectPostgresMessage, parseMessageInspectionOptions } from "../scripts/postgres-message-inspect.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

function runtimeDatabase(queries) {
  return {
    cacheMode: "disabled",
    async transaction(_ctx, cb) {
      return cb({
        async query(q) {
          queries.push(q);
          const adm = registeredRunRows(q, { runId: "run-1", spaceId: "space-1", ownerUserId: "user-1" });
          if (adm) return adm;
          if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel-1", space_id: "space-1", shard_id: "shard-1", placement_epoch: 1, entity_version: 1 }];
          if (q.name === "entity_space_route_resolve_v1") return [{ entity_kind: "run", entity_id: "run-1", space_id: "space-1", shard_id: "shard-1", placement_epoch: 1, entity_version: 1, route_version: 1 }];
          if (q.name === "runtime_diagnostic_run_v3") return [{ run_id: q.values[0], owner_user_id: "user-1", target_name: "Registered Codex", channel_id: "channel-1", instance_id: "instance-1", run_status: "running", run_updated_at: "2026-09-13T00:00:00Z", run_metadata_json: { executionKey: "execution-1" } }];
          if (q.name === "runtime_diagnostic_caller_v2") return [{ owner_user_id: "user-1", instance_id: "instance-1", channel_id: "channel-1", status: "running", metadata_json: { executionKey: "execution-1" } }];
          if (q.name === "space_placement_resolve_v1") return [{ space_id: "space-1", shard_id: "shard-1", placement_epoch: 1, state: "active", target_shard_id: null, plan_class: "single" }];
          if (q.name?.startsWith("channel_capability_runtime_")) return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }];
          if (q.name === "runtime_kill_targets_v9") return [{ __runtime_authorized: true, instance_id: "instance-1", run_id: "run-1", channel_instance_id: 1, owner_user_id: "user-1", machine_owner_user_id: "user-1", agent_name: "codex", metadata_json: { machineId: "machine-1", hostId: "host-1", executionKey: "execution-1" } }];
          if (q.name === "runtime_resting_stop_v3") return [{ instance_id: "instance-1", channel_instance_id: 1, agent_name: "codex" }];
          if (q.name === "runtime_reborn_target_v6" || q.name === "runtime_reborn_target_by_id_v2") return [{ __runtime_authorized: true, instance_id: "instance-1", instance_status: "online", channel_instance_id: 1, run_id: "run-1", owner_user_id: "user-1", workspace_machine_id: "machine-1", workspace_canonical_cwd: "/srv/repo", metadata_json: {}, run_status: "running", agent_name: "codex", harness: "codex" }];
          return [];
        },
      });
    },
  };
}

test("runtime domain routing checks quota authorization, kill/reborn/resting targets, malformed cursors, and diagnostic proofs", async () => {
  const runtime = (qs) => runtimeRepository({}, runtimeDatabase(qs));

  // Quota refresh reads authorized registrations before machine work.
  const q1 = [];
  const db1 = runtimeDatabase(q1);
  assert.deepEqual(await refreshAgentRoutingQuota({ env: {}, directory: db1, runtime: runtimeRepository({}, db1), channelId: "channel-1", actorUserId: "user-1", registrationTargets: registrationQuotaProbeTargetReader(db1, db1) }), { issued: 0 });
  assert.ok(q1.findIndex((q) => q.name === "registration_quota_probe_registrations_v1") > q1.findIndex((q) => q.name?.startsWith("channel_capability_runtime_")));

  // Kill, reborn (by name and by ID), and resting-stop targets use registered Runs without locking.
  const q2 = [];
  assert.equal((await runtime(q2).listChannelAgentKillTargets({ requestId: "kill", channelId: "channel-1", actorUserId: "user-1", limit: 200 })).targets[0].mentionTarget, "codex:1");
  const reborn = await runtime(q2).getChannelAgentRebornTarget({ requestId: "reborn", channelId: "channel-1", agentName: "Codex", channelInstanceId: 1, actorUserId: "user-1" });
  assert.equal(reborn.target.workspace.canonicalCwd, "/srv/repo");
  const killSql = q2.find((q) => q.name === "runtime_kill_targets_v9")?.text ?? "";
  assert.match(killSql, /JOIN data\.run_agent_registrations b/u);
  assert.match(killSql, /OR target\.metadata_json \? 'stopRequest'/u);
  assert.doesNotMatch(killSql, /FOR (UPDATE|SHARE)|agent_profile/u);

  assert.deepEqual(await runtime(q2).stopRestingInstances({ requestId: "rest", channelId: "channel-1", actorUserId: "user-1", mention: "renamed:1", instanceId: "instance-1" }), { stopped: [{ instanceId: "instance-1", mentionTarget: "codex:1" }] });
  assert.equal((await runtime(q2).getChannelAgentRebornTarget({ requestId: "reborn-id", channelId: "channel-1", agentName: "alias", channelInstanceId: 1, instanceId: "instance-1", actorUserId: "user-1" })).target.instanceId, "instance-1");
  assert.ok(q2.some((q) => q.name === "runtime_reborn_target_by_id_v2"));
  await assert.rejects(runtime([]).listChannelAgentKillTargets({ requestId: "kill", channelId: "channel-1", actorUserId: "user-1", cursor: "broken" }), { code: "invalid_runtime_request", status: 400 });

  // Diagnostics: Human Channel, Agent exact proof, stale/intruder refusal, and registered Run metadata.
  const q3 = [];
  assert.equal((await runtime(q3).invocationDiagnostics({ requestId: "d", channelId: "channel-1", actorUserId: "user-1" })).schemaVersion, 1);
  assert.ok(q3.some((q) => q.name === "runtime_diagnostic_recent_messages_v1"));
  const proof = { agentId: "instance-1", runId: "run-1", instanceId: "instance-1", executionKey: "execution-1", channelId: "channel-1", spaceId: "space-1" };
  assert.equal((await runtime([]).invocationDiagnostics({ requestId: "d", runId: "run-1", actorUserId: "user-1", agentProof: proof })).run.runId, "run-1");
  for (const reader of [{ actorUserId: "user-1", agentProof: { ...proof, executionKey: "stale" } }, { actorUserId: "intruder", agentProof: proof }]) {
    await assert.rejects(runtime([]).invocationDiagnostics({ requestId: "d", runId: "run-1", ...reader }), { code: "forbidden", status: 403 });
  }
  for (const sel of [{ channelId: "channel-1" }, { runId: "run-2" }]) {
    const qs = [];
    await runtime(qs).invocationDiagnostics({ requestId: "d", ...sel, actorUserId: "user-1", agentProof: proof });
    assert.ok(qs.some((q) => q.name === "runtime_diagnostic_caller_v2") && qs.some((q) => q.name === "channel_capability_runtime_history_read_v3"));
  }
  const { run } = await runtime([]).invocationDiagnostics({ requestId: "d", runId: "run-1", actorUserId: "user-1" });
  assert.deepEqual([run.instanceId, run.name, Object.hasOwn(run, "agentProfileId")], ["instance-1", "Registered Codex", false]);
});

test("postgresMessageAttachmentAuthorityRequest reuses one session, fails closed on moves/auth, and keeps timeouts retryable", async (t) => {
  const env = { RELAY_POSTGRES: { connectionString: "postgres://directory" }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const input = { channelId: "c", messageId: "m", attachmentId: "a", principal: { kind: "user", id: "u" } };
  const hash = "a".repeat(64);
  const makeDb = ({ state = "active", failure, authorized = true } = {}) => recordingDatabase((q) => {
    if (q.name === "space_placement_resolve_v1") throw new Error("Query read timeout");
    if (q.name === "channel_space_directory_resolve_placed_v1") {
      if (failure) throw failure;
      return [{ channel_id: "c", space_id: "s", shard_id: "shard-1", placement_epoch: 1, entity_version: 2, placement_space_id: "s", placement_shard_id: "shard-1", placement_placement_epoch: 3, placement_state: state, placement_target_shard_id: null, placement_plan_class: "shared" }];
    }
    if (q.name === "message_attachment_authority_v2") {
      return authorized
        ? [{ channel_authorized: true, channel_metadata_json: {}, source_channel_id: "c", source_mode: "closed", object_key: `objects/${hash}`, content_hash: hash, encoded_bytes: 12, mime_type: "text/plain", name: "note.txt", presentation_residual_json: null, version: 1 }]
        : [{ channel_authorized: false, channel_metadata_json: null, source_channel_id: null, source_mode: null, object_key: null, content_hash: null, encoded_bytes: null, mime_type: null, name: null, presentation_residual_json: null, version: null }];
    }
    throw new Error(`Unexpected query: ${q.name}`);
  });

  const okDb = makeDb();
  const okRes = await postgresMessageAttachmentAuthorityRequest(env, input, { database: okDb });
  assert.equal(okRes.status, 200);
  assert.equal((await okRes.json()).object.contentHash, hash);
  assert.deepEqual(okDb.calls.filter((c) => c.name).map((c) => c.name), ["channel_space_directory_resolve_placed_v1", "message_attachment_authority_v2"]);
  assert.deepEqual([okDb.sessionOpens, okDb.sessionCloses], [1, 1]);

  for (const opts of [{ state: "moving" }, { state: "blocked" }, { authorized: false }]) {
    const db = makeDb(opts);
    const res = await postgresMessageAttachmentAuthorityRequest(env, input, { database: db });
    assert.equal(res.status, opts.authorized === false ? 404 : 503);
    assert.equal(db.sessionCloses, 1);
  }

  const errors = [];
  t.mock.method(console, "error", (...args) => errors.push(args));
  const failure = new Error("Query read timeout");
  const errDb = makeDb({ failure });
  const errRes = await postgresMessageAttachmentAuthorityRequest(env, input, { database: errDb });
  assert.equal(errRes.status, 503);
  assert.equal((await errRes.json()).retryable, true);
  assert.equal(errors[0][1], failure);
});

test("inspectPostgresMessage is read-only, verifies digests, handles missing/ambiguous rows, and validates CLI selectors", async () => {
  const row = async (overrides = {}) => {
    const p = await prepareRelayV2MessageRecord({
      messageId: "message-1", channelId: "channel-1", timelineSequence: 7, senderKind: "user", senderId: "user-1",
      messageKind: "xmatrix.message.text", payloadSchemaVersion: 1, entityVersion: 1, sentAt: "2026-09-13T00:00:00.000Z",
      body: "private body", senderSnapshot: { identityId: "user:user-1", label: "Alice" }, residual: { replyToMessageId: "message-0" },
    });
    return {
      space_id: "space-1", channel_id: "channel-1", message_id: "message-1", timeline_sequence: 7, entity_version: 1,
      author_kind: "user", author_id: "user-1", message_kind: "xmatrix.message.text", sent_at: "2026-09-13T00:00:00.000Z",
      edited_at: null, recalled_at: null, deleted_at: null, codec_id: p.codecId, payload_schema_version: p.payloadSchemaVersion,
      field_presence_base64: base64UrlEncodeBytes(p.fieldPresenceBytes), payload_bundle_base64: base64UrlEncodeBytes(p.payloadBundleBytes),
      legacy_body: null, body_hash: p.bodyHash, sender_snapshot_digest: p.senderSnapshotDigest, record_digest: p.recordDigest, record_encoded_bytes: p.recordEncodedBytes, ...overrides,
    };
  };
  const client = (rows) => {
    const calls = [];
    return {
      calls,
      async query(text) {
        calls.push(text);
        if (text.includes("FROM data.messages WHERE")) return { rows };
        if (text.includes("FROM data.message_attachment_refs")) return { rows: [{ attachment_id: "a" }] };
        if (text.includes("FROM data.message_mutations")) return { rows: [{ mutation_kind: "create" }] };
        if (text.includes("FROM data.outbox")) return { rows: [{ status: "pending" }] };
        if (text.includes("FROM data.idempotency_keys")) return { rows: [{ command_kind: "message-append" }] };
        return { rows: [] };
      },
    };
  };

  const c1 = client([await row()]);
  const r1 = await inspectPostgresMessage(c1, parseMessageInspectionOptions(["--message-id=message-1", "--space-id=space-1", "--preview-repair"]));
  assert.deepEqual([r1.verification.status, r1.message.body, r1.attachments.length, r1.repairPreview.executesWrites], ["ok", undefined, 1, false]);
  assert.equal(c1.calls[0], "BEGIN TRANSACTION READ ONLY");
  assert.equal(c1.calls.some((sql) => /\b(?:UPDATE|DELETE|INSERT)\b/iu.test(sql)), false);

  const r2 = await inspectPostgresMessage(client([await row({ record_digest: "0".repeat(64) })]), parseMessageInspectionOptions(["--message-id=message-1", "--include-body"]));
  assert.deepEqual([r2.message.body, r2.verification.status, r2.verification.checks.recordDigest], ["private body", "mismatch", false]);

  const r3 = await inspectPostgresMessage(client([await row({ payload_bundle_base64: null })]), parseMessageInspectionOptions(["--message-id=message-1"]));
  assert.equal(r3.verification.status, "payload_unavailable");

  const ambig = client([await row(), await row({ space_id: "space-2" })]);
  await assert.rejects(inspectPostgresMessage(ambig, parseMessageInspectionOptions(["--message-id=message-1"])), /ambiguous/u);
  assert.equal(ambig.calls.at(-1), "ROLLBACK");

  assert.throws(() => parseMessageInspectionOptions([]), /message-id is required/u);
  assert.throws(() => parseMessageInspectionOptions(["--message-id=x", "--write"]), /Unknown/u);
  assert.throws(() => parseMessageInspectionOptions([`--message-id=${"x".repeat(301)}`]), /invalid/u);
});
