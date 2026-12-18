import assert from "node:assert/strict";
import {
  createAuthorityDatabase,
  PostgresMessageRepository,
  readRecentHarnessActions,
} from "../dist/index.js";
import { captureQuery, explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("outlineCandidates filters activity, quiet, event, and system rows in SQL before limit", async () => {
  const f = await isolatedPostgres("outline_filter");
  try {
    const database = createAuthorityDatabase({
      connectionString: f.url.toString(),
      shardId: "shard-0",
      applicationName: "xmatrix-outline-filter",
    });
    const spaceId = "sp-outline";
    const channelId = "ch-outline";
    const userId = "u-outline";
    await f.client.query(
      `INSERT INTO control.postgres_shards (shard_id, state, capacity_class, created_at, updated_at)
       VALUES ('shard-0', 'active', 'test', now(), now()) ON CONFLICT DO NOTHING`,
    );
    await f.client.query(
      `INSERT INTO control.space_placement (space_id, shard_id, placement_epoch, state, plan_class, created_at, updated_at)
       VALUES ($1, 'shard-0', 1, 'active', 'standard', now(), now())`,
      [spaceId],
    );
    await f.client.query(
      `INSERT INTO data.spaces (space_id, name, owner_user_id, search_rank_sequence, version, created_at, updated_at)
       VALUES ($1, 'Outline Space', $2, '0000000000000000001', 1, now(), now())`,
      [spaceId, userId],
    );
    await f.client.query(
      `INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
       VALUES ($1, $2, 'owner', 1, now(), now())`,
      [spaceId, userId],
    );
    await f.client.query(
      `INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
       VALUES ($1, $2, 'Outline Channel', $1, 'open', '0000000000000000001', 1, '{}'::jsonb, now(), now())`,
      [channelId, spaceId],
    );
    await f.client.query(
      `INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, position, entity_version,
        author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref,
        sent_at, updated_at, search_rank_sequence, created_at, legacy_body
      )
      VALUES
        ($1, $2, 'm-act-1', 1, '0000000000000000001', 1, 'agent', 'a-1', 'xmatrix.activity', 'h1', 'inline', 'inline', now(), now(), '0001', now(), '## Ignored Activity'),
        ($1, $2, 'm-quiet-1', 2, '0000000000000000002', 1, 'user', $3, 'xmatrix.quiet', 'h2', 'inline', 'inline', now(), now(), '0002', now(), '## Ignored Quiet'),
        ($1, $2, 'm-ev-1', 3, '0000000000000000003', 1, 'app', 'gh', 'event', 'h3', 'inline', 'inline', now(), now(), '0003', now(), '## Ignored Event'),
        ($1, $2, 'm-sys-1', 4, '0000000000000000004', 1, 'system', 'sys', 'xmatrix.message.text', 'h4', 'inline', 'inline', now(), now(), '0004', now(), '## Ignored System'),
        ($1, $2, 'm-prose-1', 5, '0000000000000000005', 1, 'agent', 'a-1', 'xmatrix.message.text', 'h5', 'inline', 'inline', now(), now(), '0005', now(), '## Real Heading 1'),
        ($1, $2, 'm-prose-2', 6, '0000000000000000006', 1, 'user', $3, 'xmatrix.message.text', 'h6', 'inline', 'inline', now(), now(), '0006', now(), '## Real Heading 2')`,
      [spaceId, channelId, userId],
    );

    const repo = new PostgresMessageRepository(database);
    const candidates = await repo.outlineCandidates({
      requestId: "req-outline-1",
      spaceId,
      channelId,
      principal: { kind: "user", id: userId },
      limit: 2,
    });
    assert.deepEqual(candidates.map((row) => row.messageId), ["m-prose-1", "m-prose-2"]);
  } finally {
    await f.close();
  }
});

integration("readRecentHarnessActions uses machine_daemon_commands_harness_action_idx with bounded buffers", async () => {
  const f = await isolatedPostgres("recent_harness_action_plan");
  try {
    const database = createAuthorityDatabase({
      connectionString: f.url.toString(),
      shardId: "shard-0",
      applicationName: "xmatrix-recent-harness-plan",
    });
    const owner = "owner-ha";
    const machine = "machine-ha";
    await f.client.query(
      `INSERT INTO data.machine_daemon_commands (
        command_id, owner_user_id, machine_id, command_type, status, attempts, version,
        payload_json, available_at, expires_at, created_at, updated_at, completed_at
      )
      SELECT
        'cmd-' || g,
        $1,
        $2,
        CASE WHEN g % 40 = 0 THEN 'harness_action' ELSE 'text_task' END,
        'completed', 1, 1,
        jsonb_build_object('type', 'machine_harness_action', 'requestId', 'req-' || g, 'presetId', 'codex', 'action', CASE WHEN g % 80 = 0 THEN 'update' ELSE 'release' END, 'pad', repeat('x', 300)),
        now() - ((g + 100000) || ' seconds')::interval,
        now() + interval '1 day',
        now() - ((g + 100000) || ' seconds')::interval,
        now() - ((g + 100000) || ' seconds')::interval,
        now() - ((g + 100000) || ' seconds')::interval
      FROM generate_series(1, 6000) g`,
      [owner, machine],
    );
    await f.client.query(
      `INSERT INTO data.machine_daemon_commands (
        command_id, owner_user_id, machine_id, command_type, status, attempts, version,
        payload_json, available_at, expires_at, created_at, updated_at
      )
      VALUES
        ('harness:00000000-0000-4000-8000-000000000001', $1, $2, 'harness_action', 'pending', 0, 1,
         '{"type":"machine_harness_action","requestId":"harness:00000000-0000-4000-8000-000000000001","presetId":"codex","action":"update"}'::jsonb, now(), now() + interval '1 hour', now() - interval '5 minutes', now()),
        ('harness:00000000-0000-4000-8000-000000000002', $1, $2, 'harness_action', 'completed', 1, 1,
         '{"type":"machine_harness_action","requestId":"harness:00000000-0000-4000-8000-000000000002","presetId":"claude","action":"release"}'::jsonb, now(), now() + interval '1 hour', now() - interval '2 minutes', now())`,
      [owner, machine],
    );
    await f.client.query("VACUUM ANALYZE data.machine_daemon_commands");

    const spy = captureQuery(database, "machine_harness_action_recent_v2");
    const recent = await readRecentHarnessActions(spy.database, {
      requestId: "req-ha-1",
      ownerUserId: owner,
      machineId: machine,
    });
    assert.deepEqual(recent.map((row) => row.controlId), ["harness:00000000-0000-4000-8000-000000000001"]);
    assert.ok(spy.captured, "expected machine_harness_action_recent_v2 query");

    for (const generic of [false, true]) {
      const mode = generic ? "force_generic_plan" : "auto";
      const plan = await explainPlanNodes(f.client, spy.captured.text, spy.captured.values, {
        generic,
        statementName: generic ? "test_recent_ha_generic" : "test_recent_ha_auto",
      });
      const seqTables = plan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]);
      assert.ok(!seqTables.includes("machine_daemon_commands"), `${mode}: must not Seq Scan machine_daemon_commands`);
      const indexes = new Set(plan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      assert.ok(
        indexes.has("machine_daemon_commands_harness_action_idx"),
        `${mode}: expected machine_daemon_commands_harness_action_idx (got ${JSON.stringify([...indexes])})`,
      );
      const buffers = (plan.root["Shared Hit Blocks"] ?? 0) + (plan.root["Shared Read Blocks"] ?? 0);
      assert.ok(buffers <= 40, `${mode}: expected bounded buffers <= 40, got ${buffers}`);
    }
  } finally {
    await f.close();
  }
});

integration("content_refs holder and expiry probes use content_refs_space_child_object_idx across all generations", async () => {
  const f = await isolatedPostgres("content_refs_child_idx");
  try {
    const spaceId = "sp-cr";
    await f.client.query(
      `INSERT INTO data.content_refs (
        space_id, root_set_id, generation, ref_id, owner_kind, owner_id,
        child_object_id, child_checksum, child_bytes, logical_bytes, created_at
      )
      SELECT
        $1,
        'rs-' || (g % 500),
        0,
        'ref-' || g,
        'connector_result',
        'own-' || g,
        'obj-' || g,
        lpad(to_hex(g), 64, '0'),
        1024,
        1024,
        now() - (g || ' seconds')::interval
      FROM generate_series(1, 8000) g`,
      [spaceId],
    );
    await f.client.query("VACUUM ANALYZE data.content_refs");

    const queries = [
      {
        label: "cr_holders",
        sql: "SELECT ref_id FROM data.content_refs WHERE space_id = $1 AND child_object_id = $2 LIMIT 2",
        values: [spaceId, "obj-400"],
      },
      {
        label: "cr_expire",
        sql: "SELECT 1 FROM data.content_refs r WHERE r.space_id = $1 AND r.child_object_id = $2 AND NOT (r.generation = 0 AND r.root_set_id = $3 AND r.ref_id = $4) LIMIT 1",
        values: [spaceId, "obj-400", "rs-400", "ref-400"],
      },
    ];

    for (const q of queries) {
      for (const generic of [false, true]) {
        const mode = generic ? "force_generic_plan" : "auto";
        const plan = await explainPlanNodes(f.client, q.sql, q.values, {
          generic,
          statementName: `test_${q.label}_${mode}`,
        });
        const seqTables = plan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]);
        assert.ok(!seqTables.includes("content_refs"), `${q.label} [${mode}]: must not Seq Scan content_refs`);
        const indexes = new Set(plan.nodes.map((n) => n["Index Name"]).filter(Boolean));
        assert.ok(
          indexes.has("content_refs_space_child_object_idx"),
          `${q.label} [${mode}]: expected content_refs_space_child_object_idx (got ${JSON.stringify([...indexes])})`,
        );
        const buffers = (plan.root["Shared Hit Blocks"] ?? 0) + (plan.root["Shared Read Blocks"] ?? 0);
        assert.ok(buffers <= 20, `${q.label} [${mode}]: expected bounded buffers <= 20, got ${buffers}`);
      }
    }
  } finally {
    await f.close();
  }
});
