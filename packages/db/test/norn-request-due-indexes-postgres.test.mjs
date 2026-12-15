import assert from "node:assert/strict";
import { NORN_CHANNEL_DUE_SQL } from "../dist/index.js";
import { explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("Norn due checks and abandonment probes use channel and instance indexes without scanning norn_requests or executions", async () => {
  const f = await isolatedPostgres("norn_request_due_indexes");
  try {
    // Seed production-scale Norn programs, settled/unreleased/open requests,
    // and historical executions so any fallback to Seq Scan walks thousands of
    // rows across unrelated channels and instances.
    await f.client.query(`
      INSERT INTO data.norn_programs (
        space_id, program_id, channel_id, page_id, page_name,
        author_kind, author_id, authority_user_id, source, state, ledger_json, created_at, updated_at
      )
      SELECT 'sp-1', 'prog-' || g, 'ch-' || (g % 250),
        CASE WHEN g % 3 = 0 THEN 'page-' || (g % 80) ELSE NULL END,
        CASE WHEN g % 3 = 0 THEN 'patrol' ELSE NULL END,
        'user', 'u-1', 'u-1', 'run(@auto, "x")',
        CASE WHEN g % 10 = 0 THEN 'running' ELSE 'completed' END,
        jsonb_build_object(
          'requests', jsonb_build_object('req-' || g, jsonb_build_object('reply', jsonb_build_object('tag', 'Answered'))),
          'pad', repeat('x', 800)
        ),
        now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval
      FROM generate_series(1, 750) g
    `);
    await f.client.query(`
      INSERT INTO data.norn_requests (
        space_id, program_id, request_id, request_ref, channel_id, epoch, holder,
        delivery_message_id, instance_id, delivered_at, settled_at, released_at, created_at
      )
      SELECT 'sp-1', 'prog-' || ((g % 750) + 1), 'req-' || g, 'ref-' || g, 'ch-' || (g % 250), 1,
        '@auto', 'norn-msg-' || g, 'inst-' || (g % 400),
        now() - (g || ' minutes')::interval,
        CASE WHEN g % 25 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        CASE WHEN g % 25 = 0 THEN NULL WHEN g % 5 = 0 THEN NULL ELSE now() - (g || ' minutes')::interval END,
        now() - (g || ' minutes')::interval
      FROM generate_series(1, 2000) g
    `);
    await f.client.query(`
      INSERT INTO data.agent_message_executions (
        binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
        binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
        source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
        created_at, observed_at, expires_at
      )
      SELECT 'bind-' || g, 'sp-1', 'ch-' || (g % 250), 'run-' || (g % 500), 'inst-' || (g % 400), 'exec-' || g, 1,
        repeat('d', 64), repeat('e', 64),
        CASE WHEN g % 40 = 0 THEN 'norn-msg-' || ((g / 40) * 25) ELSE 'msg-' || g END,
        1, repeat('f', 64), g, 1,
        CASE WHEN g % 50 = 0 THEN 'interrupted' ELSE 'completed' END,
        1700000000000 + g * 1000, 1700000001000 + g * 1000, 1700000001000 + g * 1000,
        now(), now(), now() + interval '30 days'
      FROM generate_series(1, 12000) g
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
      const duePlan = await explainPlanNodes(f.client, dueSql, ["ch-0"], {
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
        !dueSeqTables.includes("agent_message_executions"),
        `${mode}: NORN_CHANNEL_DUE_SQL must not Seq Scan data.agent_message_executions (found ${JSON.stringify(dueSeqTables)})`,
      );
      const dueIndexes = new Set(duePlan.nodes.map((node) => node["Index Name"]).filter(Boolean));
      assert.ok(dueIndexes.has("norn_requests_channel_unreleased_idx"), `${mode}: expected norn_requests_channel_unreleased_idx`);
      assert.ok(dueIndexes.has("norn_requests_channel_delegated_away_idx"), `${mode}: expected norn_requests_channel_delegated_away_idx`);
      assert.ok(dueIndexes.has("norn_requests_channel_settled_idx"), `${mode}: expected norn_requests_channel_settled_idx`);
      assert.ok(
        dueIndexes.has("agent_message_executions_instance_started_idx"),
        `${mode}: expected agent_message_executions_instance_started_idx`,
      );
      const dueBuffers = (duePlan.root["Shared Hit Blocks"] ?? 0) + (duePlan.root["Shared Read Blocks"] ?? 0);
      assert.ok(dueBuffers <= 250, `${mode}: expected bounded buffers <= 250, got ${dueBuffers}`);

      const abandonPlan = await explainPlanNodes(f.client, abandonSql, ["ch-0", ["other-msg"], "inst-0"], {
        generic,
        statementName: generic ? "test_norn_abandon_generic" : "test_norn_abandon_auto",
      });
      const execScan = abandonPlan.nodes.find((node) => node["Relation Name"] === "agent_message_executions");
      assert.ok(execScan, `${mode}: expected execution plan node for agent_message_executions`);
      assert.equal(execScan["Node Type"], "Index Only Scan", `${mode}: expected Index Only Scan on agent_message_executions`);
      assert.equal(execScan["Index Name"], "agent_message_executions_instance_started_idx");
      const abandonBuffers = (abandonPlan.root["Shared Hit Blocks"] ?? 0) + (abandonPlan.root["Shared Read Blocks"] ?? 0);
      assert.ok(abandonBuffers <= 20, `${mode}: expected bounded buffers <= 20, got ${abandonBuffers}`);
    }
  } finally {
    await f.close();
  }
});
