import assert from "node:assert/strict";
import { NORN_CHANNEL_DUE_SQL } from "../dist/index.js";
import { explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("Norn due checks and abandonment probes use channel and instance indexes without scanning norn_requests or executions", async () => {
  const f = await isolatedPostgres("norn_request_due_indexes");
  try {
    // Seed production-scale background programs, requests, and executions across
    // unrelated channels/instances so any Seq Scan fallback walks thousands of rows.
    await f.client.query(`
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
      VALUES ('sp-1', 'u-1', 'owner', 1, now(), now()) ON CONFLICT DO NOTHING;
      INSERT INTO data.norn_programs (
        space_id, program_id, channel_id, page_id, page_name,
        author_kind, author_id, authority_user_id, source, state, waits_json, ledger_json, created_at, updated_at
      )
      SELECT 'sp-1', 'prog-' || g, 'ch-bg-' || (g % 200),
        CASE WHEN g % 3 = 0 THEN 'page-' || (g % 80) ELSE NULL END,
        CASE WHEN g % 3 = 0 THEN 'patrol' ELSE NULL END,
        'user', 'u-1', 'u-1', 'run(@auto, "x")',
        CASE WHEN g % 10 = 0 THEN 'running' ELSE 'completed' END,
        CASE WHEN g <= 10 THEN '[{"kind":"event"}]'::jsonb ELSE NULL END,
        jsonb_build_object(
          'requests', jsonb_build_object('req-' || g, jsonb_build_object('reply', jsonb_build_object('tag', 'Answered'))),
          'pad', repeat('x', 800)
        ),
        now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval
      FROM generate_series(1, 750) g
    `);
    // Add 4 tiny unrelated Spaces matching production skew (n_distinct=5, >99% in sp-1)
    // so generic plans would BitmapAnd norn_requests_space_id_request_ref_key without 0327.
    await f.client.query(`
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
      VALUES ('sp-1', 'u-1', 'owner', 1, now(), now()) ON CONFLICT DO NOTHING;
      INSERT INTO data.norn_programs (
        space_id, program_id, channel_id, author_kind, author_id, authority_user_id,
        source, state, ledger_json, created_at, updated_at
      )
      SELECT 'sp-other-' || s, 'prog-other-' || s, 'ch-other-' || s, 'user', 'u-1', 'u-1',
        'run(@auto, "x")', 'completed', '{}'::jsonb, now(), now()
      FROM generate_series(1, 4) s
    `);
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, delivered_at, settled_at, created_at
      )
      SELECT 'sp-other-' || s, 'prog-other-' || s, 'req-other-' || s, 'ref-other-' || s,
        'ch-other-' || s, 1, '@auto', 'norn-msg-other-' || s, now(), now(), now()
      FROM generate_series(1, 4) s
    `);
    await f.client.query(`
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
      VALUES ('sp-1', 'u-1', 'owner', 1, now(), now()) ON CONFLICT DO NOTHING;
      INSERT INTO data.norn_programs (
        space_id, program_id, channel_id, page_id, page_name,
        author_kind, author_id, authority_user_id, source, state, waits_json, ledger_json, created_at, updated_at
      )
      VALUES (
        'sp-1', 'prog-target', 'ch-target', 'page-target', 'patrol',
        'user', 'u-1', 'u-1', 'run(@auto, "x")', 'running', NULL,
        jsonb_build_object('requests', jsonb_build_object(
          'req-target-unreleased', jsonb_build_object('reply', jsonb_build_object('tag', 'Answered'))
        )),
        now() - interval '1 hour', now() - interval '5 minutes'
      )
    `);
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at
      )
      SELECT 'sp-1', 'prog-' || ((g % 750) + 1), 'req-' || g, 'ref-' || g, 'ch-bg-' || (g % 200), 1,
        '@auto', 'norn-msg-' || g, 'inst-bg-' || (g % 400),
        now() - (g || ' minutes')::interval,
        CASE WHEN g % 25 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        CASE WHEN g % 25 = 0 THEN NULL WHEN g % 5 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        now() - (g || ' minutes')::interval
      FROM generate_series(1, 2000) g
    `);
    // Target channel holds a realistic mix: 1 open request, 1 settled unreleased
    // agent request (triggering instanceStays), 1 settled released request, and
    // 1 delegated-away request.
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, instance_id, delegated_away_instance_id,
        delivered_at, settled_at, released_at, created_at
      )
      VALUES
        ('sp-1', 'prog-target', 'req-target-open', 'ref-target-open', 'ch-target', 1, '@auto',
         'norn-msg-target-open', 'inst-target', NULL,
         now() - interval '2 minutes', NULL, NULL, now() - interval '2 minutes'),
        ('sp-1', 'prog-target', 'req-target-unreleased', 'ref-target-unreleased', 'ch-target', 1, '@auto',
         'norn-msg-target-unreleased', 'inst-target-prev', NULL,
         now() - interval '20 minutes', now() - interval '10 minutes', NULL, now() - interval '20 minutes'),
        ('sp-1', 'prog-target', 'req-target-released', 'ref-target-released', 'ch-target', 1, '@auto',
         'norn-msg-target-released', 'inst-target-old', NULL,
         now() - interval '50 minutes', now() - interval '40 minutes', now() - interval '39 minutes', now() - interval '50 minutes'),
        ('sp-1', 'prog-target', 'req-target-delegated', 'ref-target-delegated', 'ch-target', 2, '@codex',
         'norn-msg-target-delegated', 'inst-target-delegate', 'inst-target-away',
         now() - interval '15 minutes', now() - interval '12 minutes', now() - interval '11 minutes', now() - interval '15 minutes')
    `);
    await f.client.query(`
      INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      )
      SELECT 'bind-' || g, 'sp-1', 'ch-bg-' || (g % 200), 'run-' || (g % 500), 'inst-bg-' || (g % 400), 'exec-' || g, 1,
        repeat('d', 64), repeat('e', 64), 'msg-' || g,
        1, repeat('f', 64), g, 1,
        CASE WHEN g % 50 = 0 THEN 'interrupted' ELSE 'completed' END,
        1700000000000 + g * 1000, 1700000001000 + g * 1000, 1700000001000 + g * 1000,
        now(), now(), now() + interval '30 days'
      FROM generate_series(1, 12000) g
    `);
    await f.client.query(`
      INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      )
      VALUES (
        'bind-target-cut', 'sp-1', 'ch-target', 'run-target', 'inst-target', 'exec-target-1', 1,
        repeat('d', 64), repeat('e', 64), 'norn-msg-target-open',
        1, repeat('f', 64), 1, 1, 'interrupted',
        1700099999000, 1700099999500, 1700099999500,
        now(), now(), now() + interval '30 days'
      )
    `);
    await f.client.query("VACUUM ANALYZE data.norn_programs, data.norn_requests, data.agent_message_executions");

    const dueSql = `SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`;
    const abandonSql = `SELECT 1 FROM data.norn_requests request
      WHERE request.channel_id=$1 AND request.settled_at IS NULL
        AND (request.delivery_message_id=ANY($2::text[]) OR EXISTS (
          SELECT 1 FROM data.agent_message_executions cut
          WHERE cut.instance_id=$3 AND cut.source_message_id=request.delivery_message_id
            AND cut.state='interrupted'))
      LIMIT 1`;

    for (const generic of [false, true]) {
      const mode = generic ? "force_generic_plan" : "auto";
      const duePlan = await explainPlanNodes(f.client, dueSql, ["ch-target"], {
        generic,
        statementName: generic ? "test_norn_due_generic" : "test_norn_due_auto",
      });
      const dueSeqTables = duePlan.nodes
        .filter((node) => node["Node Type"] === "Seq Scan")
        .map((node) => node["Relation Name"]);
      assert.ok(
        !dueSeqTables.includes("norn_requests"),
        `${mode}: NORN_CHANNEL_DUE_SQL must not Seq Scan data.norn_requests (found ${JSON.stringify(dueSeqTables)})`,
      );
      assert.ok(
        !dueSeqTables.includes("norn_programs"),
        `${mode}: NORN_CHANNEL_DUE_SQL must not Seq Scan data.norn_programs (found ${JSON.stringify(dueSeqTables)})`,
      );
      assert.ok(
        !dueSeqTables.includes("agent_message_executions"),
        `${mode}: NORN_CHANNEL_DUE_SQL must not Seq Scan data.agent_message_executions (found ${JSON.stringify(dueSeqTables)})`,
      );
      const dueIndexes = new Set(duePlan.nodes.map((node) => node["Index Name"]).filter(Boolean));
      assert.ok(dueIndexes.has("norn_requests_channel_unreleased_idx"), `${mode}: expected norn_requests_channel_unreleased_idx`);
      assert.ok(dueIndexes.has("norn_requests_channel_delegated_away_idx"), `${mode}: expected norn_requests_channel_delegated_away_idx`);
      assert.ok(
        dueIndexes.has("norn_requests_space_channel_settled_idx"),
        `${mode}: expected norn_requests_space_channel_settled_idx (found ${JSON.stringify([...dueIndexes])})`,
      );
      assert.ok(
        !dueIndexes.has("norn_requests_space_id_request_ref_key"),
        `${mode}: NORN_CHANNEL_DUE_SQL must not BitmapAnd norn_requests_space_id_request_ref_key`,
      );
      assert.ok(
        dueIndexes.has("agent_message_executions_instance_started_idx"),
        `${mode}: expected agent_message_executions_instance_started_idx`,
      );
      const dueBuffers = (duePlan.root["Shared Hit Blocks"] ?? 0) + (duePlan.root["Shared Read Blocks"] ?? 0);
      assert.ok(dueBuffers <= 250, `${mode}: expected bounded buffers <= 250, got ${dueBuffers}`);

      const abandonPlan = await explainPlanNodes(f.client, abandonSql, ["ch-target", ["other-msg"], "inst-target"], {
        generic,
        statementName: generic ? "test_norn_abandon_generic" : "test_norn_abandon_auto",
      });
      const abandonSeqTables = abandonPlan.nodes
        .filter((node) => node["Node Type"] === "Seq Scan")
        .map((node) => node["Relation Name"]);
      assert.ok(
        !abandonSeqTables.includes("agent_message_executions"),
        `${mode}: abandonment probe must not Seq Scan agent_message_executions`,
      );
      const abandonIndexes = new Set(abandonPlan.nodes.map((node) => node["Index Name"]).filter(Boolean));
      assert.ok(
        abandonIndexes.has("agent_message_executions_instance_started_idx"),
        `${mode}: expected agent_message_executions_instance_started_idx (found ${JSON.stringify([...abandonIndexes])})`,
      );
      const abandonBuffers = (abandonPlan.root["Shared Hit Blocks"] ?? 0) + (abandonPlan.root["Shared Read Blocks"] ?? 0);
      assert.ok(abandonBuffers <= 25, `${mode}: expected bounded buffers <= 25, got ${abandonBuffers}`);

      const waitingPlan = await explainPlanNodes(
        f.client,
        `SELECT p.space_id, p.channel_id, p.program_id
         FROM data.norn_programs p
         WHERE p.state='running' AND p.stop_reason IS NULL AND p.waits_json IS NOT NULL
           AND ($1::text IS NULL OR p.space_id=$1)
         ORDER BY p.program_id LIMIT 200`,
        ["sp-1"],
        { generic, statementName: generic ? "test_norn_waiting_generic" : "test_norn_waiting_auto" },
      );
      const waitingIndexes = new Set(waitingPlan.nodes.map((node) => node["Index Name"]).filter(Boolean));
      assert.ok(
        waitingIndexes.has("norn_programs_waiting_active_idx"),
        `${mode}: expected norn_programs_waiting_active_idx (found ${JSON.stringify([...waitingIndexes])})`,
      );
    }

    await f.client.query(`
      INSERT INTO data.messages (
        space_id, channel_id, message_id, timeline_sequence, entity_version, author_kind, author_id,
        message_kind, content_hash, payload_kind, payload_ref, sent_at, edited_at, updated_at,
        search_rank_sequence, created_at
      )
      SELECT 'sp-1', 'ch-target', 'msg-agent-' || g, g, 1,
        CASE WHEN g % 3 = 0 THEN 'user' ELSE 'agent' END,
        CASE WHEN g % 3 = 0 THEN 'u-1' WHEN g % 5 = 0 THEN 'ch-target:2' ELSE 'ch-target:1' END,
        'xmatrix.message.text', 'h', 'inline', 'inline',
        now() - ((1000 - g) || ' seconds')::interval,
        now() - ((1000 - g) || ' seconds')::interval,
        now(), 'sr-' || lpad(g::text, 8, '0'), now()
      FROM generate_series(1, 800) g
    `);
    await f.client.query("VACUUM ANALYZE data.messages");
    for (const generic of [false, true]) {
      const mode = generic ? "force_generic_plan" : "auto";
      const spanPlan = await explainPlanNodes(
        f.client,
        `SELECT sent_at, edited_at FROM data.messages
         WHERE space_id=$1 AND channel_id=$2 AND author_kind='agent' AND author_id=$3
           AND sent_at < now() AND message_kind='xmatrix.message.text' AND deleted_at IS NULL
         ORDER BY sent_at DESC LIMIT 1`,
        ["sp-1", "ch-target", "ch-target:2"],
        { generic, statementName: generic ? "test_agent_span_generic" : "test_agent_span_auto" },
      );
      const spanIndexes = new Set(spanPlan.nodes.map((node) => node["Index Name"]).filter(Boolean));
      assert.ok(
        spanIndexes.has("messages_channel_agent_text_sent_idx"),
        `${mode}: expected messages_channel_agent_text_sent_idx (found ${JSON.stringify([...spanIndexes])})`,
      );
      assert.ok(
        !spanIndexes.has("messages_channel_history_idx") && !spanIndexes.has("messages_admin_metadata_idx"),
        `${mode}: agent message span probe must not BitmapAnd history/admin indexes (found ${JSON.stringify([...spanIndexes])})`,
      );
    }
  } finally {
    await f.close();
  }
});

integration("instanceStays avoids evaluating requestInstance on superseded historical NULL-instance rows and preserves ties", async () => {
  const f = await isolatedPostgres("norn_stays_tie");
  try {
    const tieSettled = new Date(Date.now() - 60_000).toISOString();
    const olderSettled = new Date(Date.now() - 120_000).toISOString();
    // Build a ledger where all 100 historical requests plus the 2 tied newest requests ended by holder.
    const ledgerRequests = {};
    for (let g = 1; g <= 100; g++) {
      ledgerRequests[`req-hist-${g}`] = { reply: { tag: "Answered" } };
    }
    ledgerRequests["req-tie-a"] = { reply: { tag: "Answered" } };
    ledgerRequests["req-tie-b"] = { reply: { tag: "Answered" } };
    ledgerRequests["req-release-me"] = { reply: { tag: "Answered" } };

    await f.client.query(`
      INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
      VALUES ('sp-1', 'u-1', 'owner', 1, now(), now()) ON CONFLICT DO NOTHING
    `);
    await f.client.query(`
      INSERT INTO data.norn_programs (
        space_id, program_id, channel_id, page_id, page_name,
        author_kind, author_id, authority_user_id, source, state, ledger_json, created_at, updated_at
      )
      VALUES (
        'sp-1', 'prog-hist', 'ch-hist', 'page-hist', 'patrol',
        'user', 'u-1', 'u-1', 'run(@auto, "x")', 'running', $1::jsonb,
        now() - interval '2 days', now()
      )
    `, [JSON.stringify({ requests: ledgerRequests })]);

    // 100 historical settled requests with instance_id IS NULL
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at
      )
      SELECT 'sp-1', 'prog-hist', 'req-hist-' || g, 'ref-hist-' || g, 'ch-hist', 1, '@auto',
        'norn:ref-hist-' || g || ':1', NULL,
        now() - ((200 + g) || ' minutes')::interval,
        now() - ((190 + g) || ' minutes')::interval,
        now() - ((189 + g) || ' minutes')::interval,
        now() - ((200 + g) || ' minutes')::interval
      FROM generate_series(1, 100) g
    `);
    await f.client.query(`
      INSERT INTO data.agent_launches (
        launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id,
        instance_id, execution_key, control_id, machine_id, state, spawn_payload_json,
        attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at
      )
      SELECT 'launch-hist-' || g, 'sp-1', 'ch-hist', 'norn:ref-hist-' || g || ':1', 'message',
        'u-1', 'run-hist-' || g, 'inst-hist-' || g, 'exec-hist-' || g, 'ctrl-hist-' || g,
        'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()
      FROM generate_series(1, 100) g
    `);

    // Insert 2 unreleased requests tied at newest settled_at (both must stay),
    // and 1 older unreleased request whose instance must be released.
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at
      )
      VALUES
        ('sp-1', 'prog-hist', 'req-tie-a', 'ref-tie-a', 'ch-hist', 1, '@auto',
         'norn:ref-tie-a:1', NULL, $1::timestamptz - interval '10 seconds', $1::timestamptz, NULL, $1::timestamptz - interval '10 seconds'),
        ('sp-1', 'prog-hist', 'req-tie-b', 'ref-tie-b', 'ch-hist', 1, '@auto',
         'norn:ref-tie-b:1', NULL, $1::timestamptz - interval '10 seconds', $1::timestamptz, NULL, $1::timestamptz - interval '10 seconds'),
        ('sp-1', 'prog-hist', 'req-release-me', 'ref-release-me', 'ch-hist', 1, '@auto',
         'norn:ref-release-me:1', NULL, $2::timestamptz - interval '10 seconds', $2::timestamptz, NULL, $2::timestamptz - interval '10 seconds')
    `, [tieSettled, olderSettled]);
    await f.client.query(`
      INSERT INTO data.agent_launches (
        launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id,
        instance_id, execution_key, control_id, machine_id, state, spawn_payload_json,
        attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at
      )
      VALUES
        ('launch-tie-a', 'sp-1', 'ch-hist', 'norn:ref-tie-a:1', 'message', 'u-1', 'run-tie-a', 'inst-tie-a', 'exec-tie-a', 'ctrl-tie-a', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()),
        ('launch-tie-b', 'sp-1', 'ch-hist', 'norn:ref-tie-b:1', 'message', 'u-1', 'run-tie-b', 'inst-tie-b', 'exec-tie-b', 'ctrl-tie-b', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now()),
        ('launch-rel', 'sp-1', 'ch-hist', 'norn:ref-release-me:1', 'message', 'u-1', 'run-rel', 'inst-rel', 'exec-rel', 'ctrl-rel', 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now())
    `);
    await f.client.query("VACUUM ANALYZE data.norn_programs, data.norn_requests, data.agent_launches");

    // 1. With req-release-me present, NORN_CHANNEL_DUE_SQL returns olderSettled (release-me is releasable).
    const dueWithOlder = await f.client.query(`SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"]);
    assert.equal(new Date(dueWithOlder.rows[0].norn_due).toISOString(), olderSettled);

    // 2. Once req-release-me is released, BOTH tied newest requests stay (due becomes NULL).
    await f.client.query(`UPDATE data.norn_requests SET released_at = now() WHERE request_id = 'req-release-me'`);
    const dueOnlyTies = await f.client.query(`SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"]);
    assert.equal(dueOnlyTies.rows[0].norn_due, null, "both requests tied at newest settled_at must keep their instances");

    // 3. Plan check: agent_launches_channel_trigger_idx must NOT loop across all 100 historical rows.
    const plan = await explainPlanNodes(f.client, `SELECT ${NORN_CHANNEL_DUE_SQL} AS norn_due`, ["ch-hist"], {
      generic: true,
      statementName: "test_norn_stays_tie_generic",
    });
    const launchLoops = plan.nodes
      .filter((node) => node["Relation Name"] === "agent_launches")
      .reduce((sum, node) => sum + Number(node["Actual Loops"] ?? 0), 0);
    assert.ok(
      launchLoops <= 25,
      `expected bounded agent_launches loops (<=25) instead of scanning 100 historical NULL-instance rows, got ${launchLoops}`,
    );
  } finally {
    await f.close();
  }
});
