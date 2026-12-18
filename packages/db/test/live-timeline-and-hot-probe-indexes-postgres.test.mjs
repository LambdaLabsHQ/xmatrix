import assert from "node:assert/strict";
import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import { captureQuery, explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import {
  createAuthorityDatabase,
  describePageConversations,
  PostgresRegistrationRevocationRepository,
} from "../dist/index.js";

function planBuffers(root) {
  return (root["Shared Hit Blocks"] ?? 0) + (root["Shared Read Blocks"] ?? 0);
}

integration("0326 online indexes keep live timeline heads and hot probes bounded in auto and generic plans", async () => {
  const f = await isolatedPostgres("live_timeline_hot_probes", { shard: true });
  const { client } = f;
  try {
    const spaceId = "sp-hot";
    const ownerId = "u-owner";
    const targetChannel = "ch-target";
    const targetMachine = "machine-target";

    await client.query(`
      INSERT INTO data.spaces (space_id, name, owner_user_id, search_rank_sequence, version, created_at, updated_at)
      VALUES ('sp-hot', 'Hot Space', 'u-owner', 'sp-rk-1', 1, now(), now());
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
      VALUES ('sp-hot', 'u-owner', 'owner', 1, now(), now());
      INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, activity_at, created_at, updated_at)
      SELECT 'ch-bg-' || lpad(g::text, 3, '0'), 'sp-hot', 'bg-' || g, 'bg-' || g, 'open', 'rk-' || g, 1, '{}'::jsonb,
        now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval, now()
      FROM generate_series(1, 40) g;
      INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, activity_at, created_at, updated_at)
      VALUES ('ch-target', 'sp-hot', 'target', 'target', 'open', 'rk-target', 1, '{}'::jsonb, now(), now(), now());
      INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, entity_version, author_kind, author_id,
        message_kind, content_hash, payload_kind, payload_ref, sent_at, updated_at, created_at,
        search_rank_sequence, preview_json, deleted_at
      )
      SELECT 'sp-hot',
        CASE WHEN g <= 800 THEN 'ch-target' ELSE 'ch-bg-' || lpad(((g - 801) % 40 + 1)::text, 3, '0') END,
        'msg-' || g,
        CASE WHEN g <= 800 THEN g ELSE ((g - 801) / 40) + 1 END,
        1, 'user', 'u-owner', 'xmatrix.message.text', repeat('a', 64), 'inline', 'inline',
        now() - ((2000 - g) || ' seconds')::interval, now(), now() - ((2000 - g) || ' seconds')::interval,
        'srk-' || lpad(g::text, 6, '0'),
        jsonb_build_object('bodyPreview', 'hello ' || g, 'senderSnapshot', '{}'::jsonb),
        CASE WHEN g = 800 THEN now() ELSE NULL END
      FROM generate_series(1, 1600) g;
      INSERT INTO data.content_objects (space_id, object_id, object_kind, storage_key, checksum, byte_length, direct_child_count, direct_child_bytes, direct_children_digest, created_at, gc_not_before)
      VALUES ('sp-hot', 'obj-1', 'blob', 'objects/' || repeat('b', 64), repeat('b', 64), 128, 0, 0, repeat('0', 64), now(), now());
      INSERT INTO data.content_refs (
        space_id, root_set_id, generation, ref_id, child_object_id, child_checksum, child_bytes, logical_bytes, owner_kind, owner_id, created_at
      )
      SELECT 'sp-hot', 'root-' || g, 0, 'ref-' || g, 'obj-1', repeat('b', 64), 128, 128, 'message_attachment', 'msg-' || g, now()
      FROM generate_series(1, 3000) g;
      INSERT INTO data.message_attention (
        space_id, subject_id, channel_id, message_id, kind, timeline_sequence, awaiting_response, created_at
      )
      SELECT 'sp-hot', 'user:u-' || (g % 50), 'ch-target', 'msg-' || (g % 799 + 1), 'mention', (g % 799 + 1), false, now()
      FROM generate_series(1, 2000) g
      ON CONFLICT DO NOTHING;
      INSERT INTO data.message_annotations (
        space_id, annotation_id, channel_id, message_id, namespace, payload_json, author_user_id, author_label, version, created_at, updated_at
      )
      SELECT 'sp-hot', 'ann-' || g, 'ch-target', 'msg-1',
        CASE WHEN g % 3 = 0 THEN '${COMMAND_RESULT_ANNOTATION_NAMESPACE}' ELSE 'xmatrix.other' END,
        CASE WHEN g % 3 = 0 THEN jsonb_build_object('connectorReceipt', jsonb_build_object('appId', CASE WHEN g % 6 = 0 THEN 'gmail' ELSE 'github' END), 'pad', repeat('x', 200))
             ELSE jsonb_build_object('pad', repeat('x', 200)) END,
        'xmatrix', 'xMatrix', 1,
        now() - (g || ' minutes')::interval, now()
      FROM generate_series(1, 3000) g;
      INSERT INTO data.app_connector_connections (
        connection_id, space_id, provider_id, provider_name, status, auth_mode,
        scopes_json, secret_refs_json, capabilities_json, channel_ids_json,
        created_by, search_rank_sequence, version, created_at, updated_at
      )
      VALUES ('sp-hot:gmail', 'sp-hot', 'gmail', 'Gmail', 'configured', 'oauth', '[]', '[]', '[]', '[]', 'u-owner', 'crk-1', 1, now(), now());
      INSERT INTO data.app_connector_executions (
        execution_id, space_id, connection_id, channel_id, message_id, provider_id, provider_name,
        status, requested_by, result_summary, version, created_at, updated_at
      )
      SELECT 'exec-' || g, 'sp-hot', 'sp-hot:gmail', 'ch-target', 'msg-1',
        CASE WHEN g % 5 = 0 THEN 'gmail' ELSE 'github' END, 'Gmail',
        CASE WHEN g % 10 = 0 THEN 'failed' ELSE 'completed' END,
        'u-owner',
        CASE WHEN g % 4 = 0 THEN NULL ELSE 'ok' END,
        1, now() - (g || ' minutes')::interval, now()
      FROM generate_series(1, 3000) g;
      INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
      SELECT 'ch-target:' || g || '#1', 'u-owner', 'ch-target', 'exited', 1,
        jsonb_build_object('machineId', 'machine-target', 'hostId', 'h', 'executionKey', 'k-' || g),
        now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval
      FROM generate_series(1, 1500) g;
      INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
      SELECT 'ch-target:' || g, 'ch-target:' || g || '#1', 'ch-target', g,
        CASE WHEN g = 1500 THEN 'busy' ELSE 'offline' END,
        1, now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval
      FROM generate_series(1, 1500) g;
      INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
      VALUES ('ch-target:1501#1', 'u-owner', 'ch-target', 'running', 1, '{"machineId":"machine-target","hostId":"h","executionKey":"k-1501"}'::jsonb, now(), now());
      INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
      VALUES ('ch-target:1501', 'ch-target:1501#1', 'ch-target', 1501, 'online', 1, now(), now());
      INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
      VALUES ('u-owner', 'machine-target', 'codex', 1, now(), now()), ('u-owner', 'machine-other', 'codex', 1, now(), now());
      INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
      VALUES ('sp-hot', 'u-owner', 'machine-target', 'codex', 'codex', '{}', 1, now(), now()), ('sp-hot', 'u-owner', 'machine-other', 'codex', 'codex', '{}', 1, now(), now());
      INSERT INTO data.space_agent_registration_access (
        space_id, owner_user_id, machine_id, harness, grant_state, grant_revision, grant_limits, policy_state, policy_revision, policy_limits, updated_at
      )
      VALUES ('sp-hot', 'u-owner', 'machine-target', 'codex', 'active', 1, '{}', 'enabled', 1, '{}', now()),
             ('sp-hot', 'u-owner', 'machine-other', 'codex', 'revoked', 2, '{}', 'enabled', 1, '{}', now());
      INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
      SELECT 'ch-bg-001:' || g || '#1', 'u-owner', 'ch-bg-001', 'exited', 1, '{"machineId":"machine-other"}'::jsonb, now(), now()
      FROM generate_series(1, 300) g;
      INSERT INTO data.run_agent_registrations (
        run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest,
        grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json
      )
      SELECT 'ch-bg-001:' || g || '#1', 'sp-hot', 'u-owner', 'machine-other', 'codex', 'u-owner', 'alloc-' || g, repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb
      FROM generate_series(1, 300) g;
      INSERT INTO data.registration_access_changes (
        space_id, owner_user_id, machine_id, harness, authority, revision, actor_user_id, command_id, request_digest, reconcile_state, created_at
      )
      SELECT 'sp-hot', 'u-owner', 'machine-other', 'codex', 'owner', g, 'u-owner', 'cmd-rac-' || g, repeat('d', 64),
        CASE WHEN g <= 10 THEN 'pending' ELSE 'completed' END, now() - (g || ' seconds')::interval
      FROM generate_series(1, 60) g;
    `);

    await client.query(`VACUUM ANALYZE
      data.channels, data.messages, data.content_objects, data.content_refs,
      data.message_attention, data.message_annotations, data.app_connector_executions,
      data.runs, data.instances, data.run_agent_registrations, data.registration_access_changes`);

    const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });

    // 1. Live timeline head index in page_conversations_v1 & correctness (skips deleted msg-800 -> msg-799).
    const convSpy = captureQuery(db, "page_conversations_v1");
    const convs = await convSpy.database.transaction(
      { requestId: "t-conv", operation: "test.conv" },
      (tx) => describePageConversations(tx, spaceId, ownerId, [targetChannel], { includeAgents: false }),
    );
    assert.equal(convs.length, 1);
    assert.equal(convs[0].head?.messageId, "msg-799");
    assert.ok(convSpy.captured);

    // 2. completeRegistrationAccessChanges on unrelated targetChannel short-circuits without scanning machine-other's 300 runs.
    const revSpy = captureQuery(db, "registration_revocation_changes_complete_channel_v4");
    const settledCount = await new PostgresRegistrationRevocationRepository(revSpy.database).completeChanges(targetChannel);
    assert.equal(settledCount, 0);
    assert.ok(revSpy.captured);

    const probes = [
      {
        label: "page_conversations_v1",
        sql: convSpy.captured.text,
        values: convSpy.captured.values,
        expectedIndex: "messages_channel_live_timeline_idx",
        forbiddenIndex: "messages_channel_position_idx",
        maxBuffers: 60,
      },
      {
        label: "content_ref_existing_v1",
        sql: `SELECT r.ref_id FROM data.content_refs r WHERE r.space_id = $1 AND r.generation = 0 AND r.ref_id = $2 LIMIT 2`,
        values: [spaceId, "ref-missing"],
        expectedIndex: "content_refs_space_ref_idx",
        maxBuffers: 15,
      },
      {
        label: "message_attention_witness",
        sql: `SELECT 1 FROM data.message_attention a WHERE a.space_id=$1 AND a.channel_id=$2 AND a.message_id=$3 AND a.subject_id LIKE 'user:%' AND a.kind IN ('mention','reply','broadcast') LIMIT 1`,
        values: [spaceId, targetChannel, "msg-missing"],
        expectedIndex: "message_attention_channel_message_user_idx",
        maxBuffers: 15,
      },
      {
        label: "message_annotations_min_created",
        sql: `SELECT MIN(created_at) FROM data.message_annotations WHERE space_id=$1 AND namespace=$2 AND payload_json->'connectorReceipt'->>'appId'=$3`,
        values: [spaceId, COMMAND_RESULT_ANNOTATION_NAMESPACE, "gmail"],
        expectedIndex: "message_annotations_connector_receipt_expiry_idx",
        noSeqScan: "message_annotations",
        maxBuffers: 15,
      },
      {
        label: "app_connector_executions_min_created",
        sql: `SELECT MIN(created_at) FROM data.app_connector_executions WHERE space_id=$1 AND provider_id=$2 AND status IN ('completed','failed','blocked') AND (result_summary IS NOT NULL OR reason IS NOT NULL)`,
        values: [spaceId, "gmail"],
        expectedIndex: "app_connector_executions_expiry_idx",
        maxBuffers: 15,
      },
      {
        label: "machine_lifecycle_snapshot_runs_v5",
        sql: `WITH candidate_runs AS (
            SELECT r.run_id FROM data.runs r WHERE r.owner_user_id=$1 AND r.channel_id=$2 AND r.status IN ('running','stopping') AND r.metadata_json->>'machineId'=$3
            UNION
            SELECT i.run_id FROM data.instances i WHERE i.channel_id=$2 AND i.status<>'offline'
          )
          SELECT r.run_id FROM candidate_runs cand
          JOIN data.runs r ON r.run_id=cand.run_id
          LEFT JOIN data.instances i ON i.run_id=r.run_id
          WHERE r.owner_user_id=$1 AND r.channel_id=$2
            AND (r.status IN ('running','stopping') OR (r.status IN ('exited','failed','stopped') AND i.status<>'offline'))
            AND r.metadata_json->>'machineId'=$3
          ORDER BY r.run_id LIMIT 1001 FOR UPDATE OF r`,
        values: [ownerId, targetChannel, targetMachine],
        expectedIndex: "instances_channel_non_offline_idx",
        maxBuffers: 50,
        readOnly: false,
      },
    ];

    // Verify exact candidate rows returned by machine_lifecycle_snapshot_runs_v5 (1500 exited/busy + 1501 running/online).
    const snapRows = (await client.query(probes.at(-1).sql, probes.at(-1).values)).rows.map((r) => r.run_id);
    assert.deepEqual(snapRows, [`${targetChannel}:1500#1`, `${targetChannel}:1501#1`]);

    for (const probe of probes) {
      for (const generic of [false, true]) {
        const mode = generic ? "generic" : "auto";
        const plan = await explainPlanNodes(client, probe.sql, probe.values, {
          generic,
          statementName: `t0326_${probe.label}_${mode}`,
          readOnly: probe.readOnly ?? true,
        });
        const indexes = new Set(plan.nodes.map((n) => n["Index Name"]).filter(Boolean));
        assert.ok(
          indexes.has(probe.expectedIndex),
          `${probe.label} (${mode}): expected ${probe.expectedIndex}, got ${JSON.stringify([...indexes])}`,
        );
        if (probe.forbiddenIndex) {
          assert.ok(
            !indexes.has(probe.forbiddenIndex),
            `${probe.label} (${mode}): must not use ${probe.forbiddenIndex}`,
          );
        }
        if (probe.noSeqScan) {
          const seq = plan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]);
          assert.ok(!seq.includes(probe.noSeqScan), `${probe.label} (${mode}): unexpected Seq Scan on ${probe.noSeqScan}`);
        }
        const buffers = planBuffers(plan.root);
        assert.ok(buffers <= probe.maxBuffers, `${probe.label} (${mode}): buffers ${buffers} > ${probe.maxBuffers}`);
      }
    }

    // 3. registration_revocation_changes_complete_channel_v4 starts from touched_keys (runs_channel_status_idx) and stays tiny.
    const revPlan = await explainPlanNodes(client, revSpy.captured.text, revSpy.captured.values, {
      generic: false,
      statementName: "t0326_rev_complete_auto",
      readOnly: false,
    });
    const revIndexes = new Set(revPlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
    assert.ok(
      !revIndexes.has("run_agent_registrations_scope_idx"),
      `registration_revocation_changes_complete_channel_v4 must not walk scope idx: ${JSON.stringify([...revIndexes])}`,
    );
    const revBuffers = planBuffers(revPlan.root);
    assert.ok(revBuffers <= 120, `registration_revocation_changes_complete_channel_v4 buffers ${revBuffers} > 120`);
  } finally {
    await f.close();
  }
});
