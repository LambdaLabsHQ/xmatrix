import assert from "node:assert/strict";
import { createAuthorityDatabase, resolveMessageWorkTarget } from "../dist/index.js";
import { integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";

const BODY_HASH = "a".repeat(64);
const DIGEST_B = "b".repeat(64);
const DIGEST_C = "c".repeat(64);

integration("resolveMessageWorkTarget broadcasts to Channel peers regardless of sleep while respecting bare mentions on full PostgreSQL schema", async () => {
  const f = await isolatedPostgres("message_work_target", { shard: true });
  const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 };
  const at = "2026-12-01T08:00:00Z";
  try {
    await seedMessageSpace(f.client, {
      space: "sp-1",
      channel: "ch-1",
      at,
      tables: [],
      members: [
        { id: "owner-1", role: "owner" },
        { id: "owner-2", role: "member" },
      ],
    });
    await f.run(`UPDATE data.space_members SET display_name = CASE user_id WHEN 'owner-1' THEN 'Daniel' ELSE 'Alice' END
      WHERE space_id = 'sp-1' AND user_id IN ('owner-1', 'owner-2')`);
    await f.run(`INSERT INTO control.auth_users (id, name, email, email_verified, handle, created_at, updated_at) VALUES
      ('owner-1', 'Daniel', 'daniel@example.test', true, 'daniel', $1, $1),
      ('owner-2', 'Alice', 'alice@example.test', true, 'alice', $1, $1)`, [at]);

    // Populate >2,000 Space members (2,502 total) so any unindexed UNION ALL LIMIT 2000 would truncate Agents.
    await f.run(`INSERT INTO data.space_members (space_id, user_id, role, display_name, version, created_at, updated_at)
      SELECT 'sp-1', 'member-' || g, 'member', 'Member ' || g, 1, $1, $1
      FROM generate_series(1, 2500) AS g`, [at]);
    await f.run(`INSERT INTO control.auth_users (id, name, email, email_verified, handle, created_at, updated_at)
      SELECT 'member-' || g, 'Member ' || g, 'member-' || g || '@example.test', true, 'member_' || g, $1, $1
      FROM generate_series(1, 2500) AS g`, [at]);

    await f.run(`INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES
      ('owner-1', 'm-1', 'claude', 1, $1, $1),
      ('owner-2', 'm-2', 'codex', 1, $1, $1)`, [at]);
    await f.run(`INSERT INTO data.space_agent_registrations
      (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES
      ('sp-1', 'owner-1', 'm-1', 'claude', 'reviewer', '{}', 1, $1, $1),
      ('sp-1', 'owner-2', 'm-2', 'codex', 'codex', '{}', 1, $1, $1)`, [at]);

    // Runs & Instances using real natural IDs (<channel_id>:<ordinal> and <channel_id>:<ordinal>#1).
    // 1: live idle A, 2: live idle B, 3: stopping, 4: stopRequest fenced, 5: pending stop intent,
    // 6: machine_offline presentation, 7: terminal stopped, 8: sleeping, 9: interrupted, 10: starting (offline).
    await f.run(`INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at) VALUES
      ('ch-1:1#1', 'owner-1', 'ch-1', 'running', 1, '{}', $1, '2026-12-01T10:00:00Z'),
      ('ch-1:2#1', 'owner-2', 'ch-1', 'running', 1, '{}', $1, '2026-12-01T10:01:00Z'),
      ('ch-1:3#1', 'owner-1', 'ch-1', 'stopping', 1, '{}', $1, '2026-12-01T10:09:00Z'),
      ('ch-1:4#1', 'owner-1', 'ch-1', 'running', 1, '{"stopRequest":{"sourceMessageId":"stop-1"}}', $1, '2026-12-01T10:09:00Z'),
      ('ch-1:5#1', 'owner-1', 'ch-1', 'running', 1, '{}', $1, '2026-12-01T10:09:00Z'),
      ('ch-1:6#1', 'owner-1', 'ch-1', 'running', 1, '{}', $1, '2026-12-01T10:09:00Z'),
      ('ch-1:7#1', 'owner-2', 'ch-1', 'stopped', 1, '{}', $1, '2026-12-01T10:09:00Z'),
      ('ch-1:8#1', 'owner-1', 'ch-1', 'exited', 1, '{}', $1, '2026-12-01T09:00:00Z'),
      ('ch-1:9#1', 'owner-2', 'ch-1', 'exited', 1, '{}', $1, '2026-12-01T09:30:00Z'),
      ('ch-1:10#1', 'owner-1', 'ch-1', 'starting', 1, '{}', $1, '2026-12-01T10:10:00Z')`, [at]);
    await f.run(`INSERT INTO data.registration_stop_intents
      (run_id, space_id, owner_user_id, machine_id, harness, instance_id, channel_id, hostname, execution_key, allocation_id, reason_code, control_id, state)
      VALUES ('ch-1:5#1', 'sp-1', 'owner-1', 'm-1', 'claude', 'ch-1:5', 'ch-1', 'host-1', 'ek-5', 'alloc-5', 'revoked', 'ctrl-stop-5', 'pending')`);
    await f.run(`INSERT INTO data.instances
      (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, presentation_json, version, created_at, updated_at) VALUES
      ('ch-1:1', 'ch-1:1#1', 'ch-1', 1, 'idle', NULL, NULL, 1, $1, '2026-12-01T10:00:00Z'),
      ('ch-1:2', 'ch-1:2#1', 'ch-1', 2, 'idle', NULL, NULL, 1, $1, '2026-12-01T10:01:00Z'),
      ('ch-1:3', 'ch-1:3#1', 'ch-1', 3, 'idle', NULL, NULL, 1, $1, '2026-12-01T10:09:00Z'),
      ('ch-1:4', 'ch-1:4#1', 'ch-1', 4, 'idle', NULL, NULL, 1, $1, '2026-12-01T10:09:00Z'),
      ('ch-1:5', 'ch-1:5#1', 'ch-1', 5, 'idle', NULL, NULL, 1, $1, '2026-12-01T10:09:00Z'),
      ('ch-1:6', 'ch-1:6#1', 'ch-1', 6, 'idle', NULL, '{"offlineReason":"machine_offline"}', 1, $1, '2026-12-01T10:09:00Z'),
      ('ch-1:7', 'ch-1:7#1', 'ch-1', 7, 'offline', NULL, NULL, 1, $1, '2026-12-01T10:09:00Z'),
      ('ch-1:8', 'ch-1:8#1', 'ch-1', 8, 'offline', 'sleeping', NULL, 1, $1, '2026-12-01T09:00:00Z'),
      ('ch-1:9', 'ch-1:9#1', 'ch-1', 9, 'offline', 'interrupted', NULL, 1, $1, '2026-12-01T09:30:00Z'),
      ('ch-1:10', 'ch-1:10#1', 'ch-1', 10, 'offline', NULL, NULL, 1, $1, '2026-12-01T10:10:00Z')`, [at]);

    // Populate 5,000 historical executions in the same Channel across retired runs, plus live runs' executions.
    await f.run(`INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      )
      SELECT 'hist-' || g, 'sp-1', 'ch-1', 'ch-1:' || (100 + (g % 20)) || '#1', 'ch-1:' || (100 + (g % 20)),
        'exec-' || g, 1, $1, $2, 'hist-msg-' || g, 1, $3, g, 1, 'completed',
        100, 500 + g, 500 + g, now() - interval '1 day', now() - interval '1 day', now() + interval '7 days'
      FROM generate_series(1, 5000) AS g`, [DIGEST_B, DIGEST_C, BODY_HASH]);
    await f.run(`INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      ) VALUES
      ('b-a', 'sp-1', 'ch-1', 'ch-1:1#1', 'ch-1:1', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 2000, 2000, now(), now(), now() + interval '7 days'),
      ('b-b', 'sp-1', 'ch-1', 'ch-1:2#1', 'ch-1:2', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 1000, 1000, now(), now(), now() + interval '7 days'),
      ('b-stop', 'sp-1', 'ch-1', 'ch-1:3#1', 'ch-1:3', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 9000, 9000, now(), now(), now() + interval '7 days'),
      ('b-fence', 'sp-1', 'ch-1', 'ch-1:4#1', 'ch-1:4', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 9000, 9000, now(), now(), now() + interval '7 days'),
      ('b-intent', 'sp-1', 'ch-1', 'ch-1:5#1', 'ch-1:5', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 9000, 9000, now(), now(), now() + interval '7 days'),
      ('b-moff', 'sp-1', 'ch-1', 'ch-1:6#1', 'ch-1:6', 'e-1', 1, $1, $2, 'm-1', 1, $3, 1, 1, 'completed', 100, 9500, 9500, now(), now(), now() + interval '7 days')`,
    [DIGEST_B, DIGEST_C, BODY_HASH]);
    await f.run("ANALYZE data.agent_message_executions, data.instances, data.runs");

    await f.run(`INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, entity_version, author_kind, author_id,
        message_kind, content_hash, payload_kind, payload_ref, preview_json, sent_at, updated_at, created_at,
        search_rank_sequence, body_hash
      ) VALUES
      ('sp-1', 'ch-1', 'msg-a', 1, 1, 'agent', 'ch-1:1', 'xmatrix.message.text', 'h1', 'inline', 'r1', '{"senderSnapshot":{"instanceId":"ch-1:1"}}', now(), now(), now(), 'seq-1', $1),
      ('sp-1', 'ch-1', 'msg-sleep', 2, 1, 'agent', 'ch-1:8', 'xmatrix.message.text', 'h2', 'inline', 'r2', '{"senderSnapshot":{"instanceId":"ch-1:8"}}', now(), now(), now(), 'seq-2', $1),
      ('sp-1', 'ch-1', 'msg-term', 3, 1, 'agent', 'ch-1:7', 'xmatrix.message.text', 'h3', 'inline', 'r3', '{"senderSnapshot":{"instanceId":"ch-1:7"}}', now(), now(), now(), 'seq-3', $1)`,
    [BODY_HASH]);

    const resolve = (opts) => database.transaction(
      { requestId: crypto.randomUUID(), operation: "message.work-target.test", placement },
      (tx) => resolveMessageWorkTarget(tx, { spaceId: "sp-1", channelId: "ch-1", ...opts }),
    );

    // 1. Human unmentioned: wakes all live instances when any live-eligible instance exists.
    assert.deepEqual(await resolve({ body: "please check this", senderKind: "user" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 2. Mark ch-1:1 busy via active execution: Human unmentioned still wakes all live instances.
    await f.run(`INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      ) VALUES ('b-a-run', 'sp-1', 'ch-1', 'ch-1:1#1', 'ch-1:1', 'e-2', 1, $1, $2, 'm-2', 1, $3, 2, 1, 'running', 100, 3000, NULL, now(), now(), now() + interval '7 days')`,
    [DIGEST_B, DIGEST_C, BODY_HASH]);
    assert.deepEqual(await resolve({ body: "next task", senderKind: "user" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 3. Human reply to busy ch-1:1 without @: wakes all live instances.
    assert.deepEqual(await resolve({ body: "follow up on A", senderKind: "user", replyToMessageId: "msg-a" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 4. Reply to resting ch-1:8 without @: the same audience as a reply to a live peer.
    assert.deepEqual(await resolve({ body: "resume your draft", senderKind: "user", replyToMessageId: "msg-sleep" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 5. Reply to terminal ch-1:7 without @: Human and Agent senders equally fall back to all_live when live peers exist.
    assert.deepEqual(await resolve({ body: "checking old block", senderKind: "user", replyToMessageId: "msg-term" }), {
      mode: "all_live", targetInstanceId: null,
    });
    assert.deepEqual(await resolve({ body: "checking old block", senderKind: "agent", senderInstanceId: "ch-1:2", replyToMessageId: "msg-term" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 6. All live busy: Human unmentioned still wakes all live instances.
    await f.run("UPDATE data.instances SET status = 'busy' WHERE instance_id = 'ch-1:2'");
    await f.run(`INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      ) VALUES ('b-b-run', 'sp-1', 'ch-1', 'ch-1:2#1', 'ch-1:2', 'e-2', 1, $1, $2, 'm-2', 1, $3, 2, 1, 'running', 100, 4000, NULL, now(), now(), now() + interval '7 days')`,
    [DIGEST_B, DIGEST_C, BODY_HASH]);
    assert.deepEqual(await resolve({ body: "both busy now", senderKind: "user" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 7. Only @person mentioned: zero wake (even in a >2,500 member Space).
    assert.deepEqual(await resolve({ body: "@daniel what do you think", senderKind: "user" }), {
      mode: "none", targetInstanceId: null,
    });

    // 8. Bare @agent in a >2,500 member Space STILL returns bypass (never truncated by Space membership size).
    assert.deepEqual(await resolve({ body: "@claude check this", senderKind: "user" }), {
      mode: "bypass",
    });
    assert.deepEqual(await resolve({ body: "@reviewer look at this", senderKind: "user" }), {
      mode: "bypass",
    });

    // 9. Agent unmentioned & Agent replying to live ch-1:1: both wake all live peers equally (excluding self).
    assert.deepEqual(await resolve({ body: "my status update", senderKind: "agent", senderInstanceId: "ch-1:2" }), {
      mode: "all_live", targetInstanceId: null,
    });
    assert.deepEqual(await resolve({ body: "replying to A", senderKind: "agent", senderInstanceId: "ch-1:2", replyToMessageId: "msg-a" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 9b. Solo live Agent (ch-1:1 offline, only ch-1:2 live): the sleeping peers still receive work.
    await f.run("UPDATE data.runs SET status = 'stopped' WHERE run_id = 'ch-1:1#1'");
    await f.run("UPDATE data.instances SET status = 'offline' WHERE instance_id = 'ch-1:1'");
    assert.deepEqual(await resolve({ body: "solo agent post", senderKind: "agent", senderInstanceId: "ch-1:2" }), {
      mode: "all_live", targetInstanceId: null,
    });

    // 10. Only resting instances + one offline starting Run left: all sleeping peers receive work,
    // even if its already-exited predecessor Run carries a pending stop intent (matching registration_wake_resting_candidates_v6).
    await f.run(`INSERT INTO data.registration_stop_intents
      (run_id, space_id, owner_user_id, machine_id, harness, instance_id, channel_id, hostname, execution_key, allocation_id, reason_code, control_id, state)
      VALUES ('ch-1:9#1', 'sp-1', 'owner-2', 'm-2', 'codex', 'ch-1:9', 'ch-1', 'host-2', 'ek-9', 'alloc-9', 'snapshot_cleanup', 'ctrl-stop-9', 'pending')`);
    await f.run("UPDATE data.runs SET status = 'stopped' WHERE run_id IN ('ch-1:1#1', 'ch-1:2#1')");
    await f.run("UPDATE data.instances SET status = 'offline' WHERE instance_id IN ('ch-1:1', 'ch-1:2')");
    assert.deepEqual(await resolve({ body: "Continue the interrupted work", senderKind: "user" }), {
      mode: "all_live", targetInstanceId: null,
    });
    await f.run("UPDATE data.instances SET rest_state='stopped' WHERE rest_state IN ('sleeping','interrupted')");
    assert.deepEqual(await resolve({ body: "No peers", senderKind: "user" }), { mode: "none", targetInstanceId: null });
  } finally {
    await database.close?.();
    await f.close();
  }
});
