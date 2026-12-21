import assert from "node:assert/strict";
import { describe } from "node:test";
import { createAuthorityDatabase, PostgresPageRepository } from "../dist/index.js";
import { explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

function seqScanTables(plan) {
  return plan.nodes
    .filter((node) => node["Node Type"] === "Seq Scan")
    .map((node) => node["Relation Name"]);
}

function indexNames(plan) {
  return new Set(plan.nodes.map((node) => node["Index Name"]).filter(Boolean));
}

describe("patrol 2026-12-21 online indexes and query plans", { concurrency: 2 }, () => {
  integration("0341 registration_launch_actor_source_idx eliminates Seq Scans on prior intent checks including aborted rows", async () => {
    const f = await isolatedPostgres("p21_launch_idx");
    try {
      await f.client.query(`
        INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
        VALUES ('actor-hot', 'mach-1', 'claude', 1, now(), now());
        INSERT INTO data.space_agent_registrations
          (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
        VALUES ('sp-1', 'actor-hot', 'mach-1', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
        INSERT INTO data.registration_launch_intents (
          actor_user_id, command_id, space_id, channel_id, owner_user_id, machine_id, harness,
          source_message_id, selection_index, source_revision, source_body_hash,
          run_id, instance_id, launch_id, execution_key, control_id,
          request_digest, authorization_digest,
          grant_revision, grant_execution_revision, policy_revision, policy_execution_revision,
          resources_json, configuration_json, display_name,
          state, next_check_at, created_at, updated_at
        )
        SELECT
          CASE WHEN g % 100 = 0 THEN 'actor-other' ELSE 'actor-hot' END,
          'cmd-' || g,
          'sp-1',
          'ch-' || (g % 300),
          'actor-hot',
          'mach-1',
          'claude',
          CASE WHEN g % 3 = 0 THEN NULL ELSE 'msg-' || g END,
          0,
          CASE WHEN g % 3 = 0 THEN NULL ELSE 1 END,
          repeat('a', 64),
          'ch-' || (g % 300) || ':' || g || '#1',
          'ch-' || (g % 300) || ':' || g,
          'launch-' || g,
          'exec-' || g,
          'ctrl-' || g,
          repeat('b', 64),
          repeat('c', 64),
          1, 1, 1, 1,
          '{}'::jsonb, '{}'::jsonb, 'claude',
          'committed',
          now(),
          now() - (g || ' seconds')::interval,
          now() - (g || ' seconds')::interval
        FROM generate_series(1, 8000) g
      `);
      await f.client.query(`
        INSERT INTO data.registration_launch_intents (
          actor_user_id, command_id, space_id, channel_id, owner_user_id, machine_id, harness,
          source_message_id, selection_index, source_revision, source_body_hash,
          run_id, instance_id, launch_id, execution_key, control_id,
          request_digest, authorization_digest,
          grant_revision, grant_execution_revision, policy_revision, policy_execution_revision,
          resources_json, configuration_json, display_name,
          state, next_check_at, created_at, updated_at
        )
        VALUES (
          'actor-hot', 'cmd-aborted-msg', 'sp-1', 'ch-aborted', 'actor-hot', 'mach-1', 'claude',
          'msg-aborted', 0, 1, repeat('a', 64),
          'ch-aborted:1#1', 'ch-aborted:1', 'launch-aborted-msg', 'exec-aborted-msg', 'ctrl-aborted-msg',
          repeat('b', 64), repeat('c', 64),
          1, 1, 1, 1,
          '{}'::jsonb, '{}'::jsonb, 'claude',
          'aborted', now(), now(), now()
        )
      `);
      await f.client.query("VACUUM ANALYZE data.registration_launch_intents");

      const sql = `SELECT 1 FROM (
        (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY($4::text[]) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND channel_id=$2 AND source_message_id=$3 LIMIT 1)
      ) prior LIMIT 1`;

      // Exact semantic check: aborted row MUST still be detected (cannot rely on state <> 'aborted' partial index).
      const hit = await f.client.query(sql, ["actor-hot", "ch-aborted", "msg-aborted", ["other-cmd:0"]]);
      assert.equal(hit.rows.length, 1, "aborted prior intent must still match");

      const miss = await f.client.query(sql, ["actor-hot", "ch-aborted", "msg-missing", ["other-cmd:0"]]);
      assert.equal(miss.rows.length, 0, "unrelated message must not match");

      for (const generic of [false, true]) {
        const mode = generic ? "force_generic_plan" : "auto";
        const plan = await explainPlanNodes(
          f.client,
          sql,
          ["actor-hot", "ch-1", "msg-nonexistent", ["other-cmd:0"]],
          { generic, statementName: generic ? "prior_intents_generic" : "prior_intents_auto" },
        );
        assert.ok(
          !seqScanTables(plan).includes("registration_launch_intents"),
          `${mode}: registration_launch_prior_intents_v1 must not Seq Scan data.registration_launch_intents`,
        );
        assert.ok(
          indexNames(plan).has("registration_launch_actor_source_idx"),
          `${mode}: expected registration_launch_actor_source_idx, got ${[...indexNames(plan)].join(", ")}`,
        );
      }
    } finally {
      await f.close();
    }
  });

  integration("0341 instances_waiting_rest_reason_idx eliminates Seq Scans on machine_waiting_instances_v2", async () => {
    const f = await isolatedPostgres("p21_wait_idx");
    try {
      await f.client.query(`
        INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
        VALUES ('owner-1', 'mach-target', 'claude', 1, now(), now()),
               ('owner-1', 'mach-other', 'claude', 1, now(), now());
        INSERT INTO data.space_agent_registrations
          (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
        VALUES ('sp-1', 'owner-1', 'mach-target', 'claude', 'claude', '{}'::jsonb, 1, now(), now()),
               ('sp-1', 'owner-1', 'mach-other', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
        INSERT INTO data.runs (
          run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at
        )
        SELECT
          'ch-' || (g % 200) || ':' || g || '#1', 'ch-' || (g % 200), 'owner-1', 'exited', 1,
          CASE WHEN g = 1 THEN '{"wakeAwaitingMessageId":"msg-wake-1"}'::jsonb ELSE '{}'::jsonb END,
          now(), now()
        FROM generate_series(1, 6000) g;
        INSERT INTO data.instances (
          instance_id, run_id, channel_id, channel_instance_id, status, rest_state, rest_reason,
          version, created_at, updated_at
        )
        SELECT
          'ch-' || (g % 200) || ':' || g,
          'ch-' || (g % 200) || ':' || g || '#1',
          'ch-' || (g % 200),
          g,
          'offline',
          CASE WHEN g <= 2 THEN 'sleeping' WHEN g % 3 = 0 THEN 'stopped' ELSE 'sleeping' END,
          CASE WHEN g <= 2 THEN 'machine_offline' WHEN g % 500 = 0 THEN 'registration_disabled' ELSE NULL END,
          1,
          now() - (g || ' seconds')::interval,
          now() - (g || ' seconds')::interval
        FROM generate_series(1, 6000) g;
        INSERT INTO data.run_agent_registrations (
          run_id, space_id, owner_user_id, machine_id, harness,
          allocation_id, actor_user_id, authorization_digest,
          grant_revision, grant_execution_revision,
          policy_revision, policy_execution_revision, requested_json, created_at
        )
        SELECT
          'ch-' || (g % 200) || ':' || g || '#1', 'sp-1', 'owner-1',
          CASE WHEN g = 1 THEN 'mach-target' ELSE 'mach-other' END,
          'claude', 'alloc-' || g, 'owner-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, now()
        FROM generate_series(1, 6000) g;
      `);
      await f.client.query("VACUUM ANALYZE data.instances, data.run_agent_registrations, data.runs");

      const sql = `SELECT i.channel_id,i.instance_id,NULLIF(r.metadata_json->>'wakeAwaitingMessageId','') AS awaiting_message_id
        FROM data.instances i
        JOIN data.run_agent_registrations b ON b.run_id=i.run_id
        LEFT JOIN data.runs r ON r.run_id=i.run_id
        WHERE i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$3
          AND b.owner_user_id=$1 AND b.machine_id=$2 LIMIT 200`;

      const res = await f.client.query(sql, ["owner-1", "mach-target", "machine_offline"]);
      assert.deepEqual(res.rows, [{
        channel_id: "ch-1",
        instance_id: "ch-1:1",
        awaiting_message_id: "msg-wake-1",
      }]);

      for (const generic of [false, true]) {
        const mode = generic ? "force_generic_plan" : "auto";
        const plan = await explainPlanNodes(
          f.client,
          sql,
          ["owner-1", "mach-target", "machine_offline"],
          { generic, statementName: generic ? "waiting_inst_generic" : "waiting_inst_auto" },
        );
        assert.ok(
          !seqScanTables(plan).includes("instances"),
          `${mode}: machine_waiting_instances_v2 must not Seq Scan data.instances`,
        );
        assert.ok(
          indexNames(plan).has("instances_waiting_rest_reason_idx"),
          `${mode}: expected instances_waiting_rest_reason_idx, got ${[...indexNames(plan)].join(", ")}`,
        );
      }
    } finally {
      await f.close();
    }
  });

  integration("0341 page_links_open_discussions_idx and page_agents_v4 eliminate page_links/page_cursor_trail Seq Scans", async () => {
    const f = await isolatedPostgres("p21_page_agents");
    const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
    try {
      const now = new Date();
      const earlier = new Date(now.getTime() - 3600_000);
      const later = new Date(now.getTime() + 60_000);
      await f.client.query(`
        INSERT INTO control.postgres_shards (shard_id, state, capacity_class, created_at, updated_at)
        VALUES ('shard-0', 'active', 'test', now(), now()) ON CONFLICT DO NOTHING;
        INSERT INTO control.space_placement
          (space_id, shard_id, placement_epoch, state, target_shard_id, plan_class, created_at, updated_at)
        VALUES ('sp-1', 'shard-0', 1, 'active', NULL, 'test', now(), now());
        INSERT INTO data.spaces
          (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
        VALUES ('sp-1', 'u-1', 'Space 1', 'sp-1', 1, '{}', now(), now());
        INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
        VALUES ('sp-1', 'u-1', 'owner', 1, now(), now());
        INSERT INTO data.channels
          (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
        SELECT 'ch-' || g, 'sp-1', 'Channel ' || g, 'ch-' || g, 'open', 'ch-' || g, 1, '{}'::jsonb, now(), now()
        FROM generate_series(1, 400) g;
      `);

      const repo = new PostgresPageRepository(db);
      const pageIds = [];
      for (let g = 1; g <= 4; g++) {
        const created = await repo.create({
          requestId: `req-create-page-${g}`,
          spaceId: "sp-1",
          principal: { kind: "user", id: "u-1" },
          title: `Page ${g}`,
          body: `# Page ${g}\n`,
        });
        pageIds.push(created.page.pageId);
      }

      // Seed 1 live instance in ch-1 (created at `now`) and 500 offline instances elsewhere.
      await f.client.query(`
        INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
        SELECT 'ch-' || ((g % 399) + 2) || ':' || g || '#1', 'ch-' || ((g % 399) + 2), 'u-1', 'exited', 1, '{}'::jsonb, $1, $1
        FROM generate_series(1, 500) g
      `, [earlier]);
      await f.client.query(`
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, version, created_at, updated_at)
        SELECT 'ch-' || ((g % 399) + 2) || ':' || g, 'ch-' || ((g % 399) + 2) || ':' || g || '#1', 'ch-' || ((g % 399) + 2), g, 'offline', 'sleeping', 1, $1, $1
        FROM generate_series(1, 500) g
      `, [earlier]);
      await f.client.query(`
        INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
        VALUES ('u-1', 'm-1', 'codex', 1, $1, $1)
      `, [now]);
      await f.client.query(`
        INSERT INTO data.space_agent_registrations
          (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
        VALUES ('sp-1', 'u-1', 'm-1', 'codex', 'codex', '{}'::jsonb, 1, $1, $1)
      `, [now]);
      await f.client.query(`
        INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
        VALUES ('ch-1:1#1', 'ch-1', 'u-1', 'running', 1, '{}'::jsonb, $1, $1)
      `, [now]);
      await f.client.query(`
        INSERT INTO data.run_agent_registrations (
          run_id, space_id, owner_user_id, machine_id, harness,
          allocation_id, actor_user_id, authorization_digest,
          grant_revision, grant_execution_revision,
          policy_revision, policy_execution_revision, requested_json, created_at
        )
        VALUES ('ch-1:1#1', 'sp-1', 'u-1', 'm-1', 'codex', 'alloc-1', 'u-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, $1)
      `, [now]);
      await f.client.query(`
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
        VALUES ('ch-1:1', 'ch-1:1#1', 'ch-1', 1, 'busy', 1, $1, $1)
      `, [now]);

      // Seed 4,000 page_links and 4,000 page_cursor_trail rows across unrelated channels.
      await f.client.query(`
        INSERT INTO data.page_links (
          space_id, link_id, page_id, conversation_id, block_id, source,
          created_by_kind, created_by_id, created_at, anchor_json, resolved_at, last_seen_at
        )
        SELECT 'sp-1', 'link-' || g, ($2::text[])[(g % 4) + 1], 'ch-' || ((g % 399) + 2), 'blk-' || g,
          CASE WHEN g % 2 = 0 THEN 'edit' ELSE 'read' END,
          'agent', 'ch-' || ((g % 399) + 2) || ':1', $1,
          CASE WHEN g <= 2 THEN '{"quote":"q"}'::jsonb ELSE NULL END,
          NULL,
          $1
        FROM generate_series(1, 4000) g
      `, [earlier, pageIds]);
      await f.client.query(`
        INSERT INTO data.page_links (
          space_id, link_id, page_id, conversation_id, block_id, source,
          created_by_kind, created_by_id, created_at, last_seen_at
        )
        VALUES
          ('sp-1', 'link-live-stale', $4, 'ch-1', 'blk-stale', 'edit', 'agent', 'ch-1:1', $1, $1),
          ('sp-1', 'link-live-fresh', $5, 'ch-1', 'blk-fresh', 'read', 'agent', 'ch-1:1', $2, $2),
          ('sp-1', 'link-live-edit', $5, 'ch-1', 'blk-edit', 'edit', 'agent', 'ch-1:1', $3, $3)
      `, [earlier, later, now, pageIds[0], pageIds[1]]);
      await f.client.query(`
        INSERT INTO data.page_cursor_trail (
          space_id, event_id, page_id, conversation_id, block_id,
          actor_kind, actor_id, verb, scope, created_at
        )
        SELECT 'sp-1', 'ev-' || g, ($2::text[])[(g % 4) + 1], 'ch-' || ((g % 399) + 2), 'blk-' || g,
          'agent', 'ch-' || ((g % 399) + 2) || ':' || ((g % 500) + 1), 'editing', 'section', $1
        FROM generate_series(1, 4000) g
      `, [earlier, pageIds]);
      await f.client.query(`
        INSERT INTO data.page_cursor_trail (
          space_id, event_id, page_id, conversation_id, block_id,
          actor_kind, actor_id, verb, scope, created_at
        )
        VALUES
          ('sp-1', 'ev-live-unlinked', $2, 'ch-1', 'blk-3', 'agent', 'ch-1:1', 'editing', 'section', $1),
          ('sp-1', 'ev-live-active', $3, 'ch-1', 'blk-4', 'agent', 'ch-1:1', 'reading', 'section', $1)
      `, [later, pageIds[2], pageIds[3]]);
      await f.client.query(`
        INSERT INTO data.page_unlinks (space_id, conversation_id, page_id, unlinked_by_kind, unlinked_by_id, unlinked_at)
        VALUES ('sp-1', 'ch-1', $2, 'user', 'u-1', $1)
      `, [later, pageIds[2]]);
      await f.client.query("VACUUM ANALYZE data.page_links, data.page_cursor_trail, data.instances, data.runs, data.channels");

      // Functional check via repository: stale link (before live instance created_at) & unlinked page 3 excluded;
      // page 2 prefers edit over read; page 4 included via cursor trail; open discussions return links 1 & 2.
      const result = await repo.agentsOnPages({
        requestId: "req-patrol-page-agents",
        spaceId: "sp-1",
        principal: { kind: "user", id: "u-1" },
      });
      const byPage = new Map(result.pages.map((p) => [p.pageId, p]));
      assert.equal(byPage.get(pageIds[0])?.agents.length ?? 0, 0, "stale link older than live instance must be excluded");
      assert.equal(byPage.get(pageIds[2])?.agents.length ?? 0, 0, "unlinked cursor trail must be excluded");
      assert.deepEqual(byPage.get(pageIds[1])?.agents.map((a) => [a.conversationId, a.blockId, a.activity]), [
        ["ch-1", "blk-edit", "editing"],
      ]);
      assert.deepEqual(byPage.get(pageIds[3])?.agents.map((a) => [a.conversationId, a.blockId, a.activity]), [
        ["ch-1", "blk-4", "viewing"],
      ]);
      assert.equal(byPage.get(pageIds[1])?.discussions.length, 1);

      // Plan check for page_open_discussions_v1 (must use page_links_open_discussions_idx, zero Seq Scan)
      const openDiscSql = `SELECT pl.page_id, pl.conversation_id, max(pl.last_seen_at) AS seen
        FROM data.page_links pl
        JOIN data.channels c ON c.space_id=pl.space_id AND c.channel_id=pl.conversation_id
        WHERE pl.space_id=$1 AND pl.anchor_json IS NOT NULL AND pl.resolved_at IS NULL
        GROUP BY pl.page_id, pl.conversation_id
        ORDER BY seen DESC LIMIT 1000`;
      for (const generic of [false, true]) {
        const mode = generic ? "force_generic_plan" : "auto";
        const plan = await explainPlanNodes(f.client, openDiscSql, ["sp-1"], {
          generic,
          statementName: generic ? "open_disc_generic" : "open_disc_auto",
        });
        assert.ok(
          !seqScanTables(plan).includes("page_links"),
          `${mode}: page_open_discussions_v1 must not Seq Scan data.page_links`,
        );
        assert.ok(
          indexNames(plan).has("page_links_open_discussions_idx"),
          `${mode}: expected page_links_open_discussions_idx, got ${[...indexNames(plan)].join(", ")}`,
        );
      }

      // Plan check for page_agents_v4 (zero Seq Scan on page_links and page_cursor_trail)
      const pageAgentsSql = `WITH live_channels AS MATERIALIZED (
          SELECT c.channel_id, MIN(i.created_at) AS earliest_live_created_at
          FROM data.instances i
          JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
          JOIN data.channels c ON c.channel_id=i.channel_id AND c.space_id=$1
          WHERE i.status IN ('online','busy','idle') AND r.status IN ('running','stopping')
          GROUP BY c.channel_id
        )
        SELECT DISTINCT ON (src.page_id, src.conversation_id) src.page_id, src.conversation_id, src.block_id,
          src.last_seen_at, src.source
        FROM (
          SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at, pl.source
            FROM live_channels lc
            JOIN data.page_links pl ON pl.space_id=$1 AND pl.conversation_id=lc.channel_id
            WHERE pl.source IN ('read','edit') AND pl.last_seen_at>=lc.earliest_live_created_at
          UNION ALL
          SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at,
              CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source
            FROM live_channels lc
            JOIN data.page_cursor_trail t ON t.space_id=$1 AND t.conversation_id=lc.channel_id
            WHERE t.actor_kind='agent' AND t.verb IN ('reading','editing')
              AND t.created_at>=lc.earliest_live_created_at
              AND NOT EXISTS (
                SELECT 1 FROM data.page_unlinks u
                WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id
              )
        ) src
        ORDER BY src.page_id, src.conversation_id,
          CASE WHEN src.source='edit' THEN 0 ELSE 1 END,
          src.last_seen_at DESC
        LIMIT 1000`;
      const agentsPlan = await explainPlanNodes(f.client, pageAgentsSql, ["sp-1"], {
        generic: false,
        statementName: "page_agents_v4_plan",
      });
      assert.ok(
        !seqScanTables(agentsPlan).includes("page_links"),
        `page_agents_v4 must not Seq Scan data.page_links`,
      );
      assert.ok(
        !seqScanTables(agentsPlan).includes("page_cursor_trail"),
        `page_agents_v4 must not Seq Scan data.page_cursor_trail`,
      );
    } finally {
      await f.close();
    }
  });

  integration("coordinator stop_due and channels_with_work terminal queries avoid Seq Scans on instances and agent_launches", async () => {
    const f = await isolatedPostgres("p21_coord_stop");
    try {
      await f.client.query(`
        INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
        VALUES ('u-1', 'mach-1', 'claude', 1, now(), now());
        INSERT INTO data.space_agent_registrations
          (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
        VALUES ('sp-1', 'u-1', 'mach-1', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
        INSERT INTO data.channels
          (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
        SELECT 'ch-' || g, 'sp-1', 'Channel ' || g, 'ch-' || g, 'open', 'ch-' || g, 1, '{}'::jsonb, now(), now()
        FROM generate_series(1, 200) g;
        INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
        SELECT
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1',
          CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
          'u-1', 'exited', 1, '{}'::jsonb, now() - (g || ' seconds')::interval, now() - (g || ' seconds')::interval
        FROM generate_series(1, 5000) g;
        INSERT INTO data.run_agent_registrations (
          run_id, space_id, owner_user_id, machine_id, harness,
          allocation_id, actor_user_id, authorization_digest,
          grant_revision, grant_execution_revision,
          policy_revision, policy_execution_revision, requested_json, created_at
        )
        SELECT
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1',
          'sp-1', 'u-1', 'mach-1', 'claude', 'alloc-' || g, 'u-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, now()
        FROM generate_series(1, 5000) g;
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
        SELECT
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g,
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1',
          CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
          g, 'offline', 1, now(), now()
        FROM generate_series(1, 5000) g;
        INSERT INTO data.agent_launches (
          launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id,
          instance_id, execution_key, control_id, machine_id, state, spawn_payload_json,
          attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at
        )
        SELECT 'launch-' || g, 'sp-1', CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
          'trig-' || g, 'message', 'u-1',
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1',
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g,
          'exec-' || g, 'ctrl-' || g,
          'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()
        FROM generate_series(1, 5000) g;
        INSERT INTO data.registration_stop_intents (
          run_id, space_id, owner_user_id, machine_id, harness, instance_id, channel_id,
          execution_key, allocation_id, reason_code, control_id, state, created_at, completed_at
        )
        SELECT
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1',
          'sp-1', 'u-1', 'mach-1', 'claude',
          (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g,
          CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
          'exec-' || g, 'alloc-' || g, 'registration_run_terminal', 'stop-' || g, 'completed', now(), now()
        FROM generate_series(2, 5000) g;
      `);
      await f.client.query("VACUUM ANALYZE data.channels, data.runs, data.run_agent_registrations, data.instances, data.agent_launches, data.registration_stop_intents");

      const stopDueSql = `SELECT MIN(u.updated_at) AS stop_due FROM (
          SELECT run.run_id, run.channel_id, run.owner_user_id, run.updated_at
          FROM data.runs run
          WHERE run.channel_id=$1 AND run.status IN ('exited','failed','stopped','cancelled')
            AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id)
          OFFSET 0
        ) u
        JOIN data.run_agent_registrations b ON b.run_id=u.run_id AND b.owner_user_id=u.owner_user_id
        JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=b.space_id
        WHERE EXISTS (SELECT 1 FROM data.instances i WHERE i.run_id=u.run_id AND i.channel_id=$1)
          OR EXISTS (SELECT 1 FROM data.agent_launches l WHERE l.run_id=u.run_id AND l.channel_id=$1)`;

      const dueRow = await f.client.query(stopDueSql, ["ch-1"]);
      assert.ok(dueRow.rows[0]?.stop_due, "unstopped terminal run ch-1:1#1 in ch-1 must yield a stop_due timestamp");

      for (const generic of [false, true]) {
        const mode = generic ? "force_generic_plan" : "auto";
        const plan = await explainPlanNodes(f.client, stopDueSql, ["ch-1"], {
          generic,
          statementName: generic ? "stop_due_v9_generic" : "stop_due_v9_auto",
        });
        assert.ok(
          !seqScanTables(plan).includes("instances"),
          `${mode}: stop_due must not Seq Scan data.instances`,
        );
        assert.ok(
          !seqScanTables(plan).includes("agent_launches"),
          `${mode}: stop_due must not Seq Scan data.agent_launches`,
        );
      }

      const workSql = `SELECT u.channel_id FROM (
          SELECT run.run_id, run.channel_id, b.space_id
          FROM data.runs run
          JOIN data.run_agent_registrations b ON b.run_id=run.run_id AND b.owner_user_id=run.owner_user_id
          WHERE run.status IN ('exited','failed','stopped','cancelled')
            AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id)
          OFFSET 0
        ) u
        JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=u.space_id
        LEFT JOIN data.instances i ON i.run_id=u.run_id AND i.channel_id=u.channel_id
        LEFT JOIN data.agent_launches l ON l.run_id=u.run_id AND l.channel_id=u.channel_id
        WHERE i.run_id IS NOT NULL OR l.run_id IS NOT NULL`;
      const workRows = await f.client.query(workSql);
      assert.deepEqual(workRows.rows.map((r) => r.channel_id), ["ch-1"]);
      const workPlan = await explainPlanNodes(f.client, workSql, [], {
        generic: false,
        statementName: "channels_with_work_v9_plan",
      });
      assert.ok(!seqScanTables(workPlan).includes("instances"), "channels_with_work must not Seq Scan data.instances");
      assert.ok(!seqScanTables(workPlan).includes("agent_launches"), "channels_with_work must not Seq Scan data.agent_launches");
    } finally {
      await f.close();
    }
  });
});
