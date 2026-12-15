import assert from "node:assert/strict";
import { explainPlanNodes, isolatedPostgres, integration, seedTestSpacePlacement } from "./postgres-database.fixture.mjs";
import { createAuthorityDatabase } from "../dist/index.js";
import { PostgresRegistrationLaunchRepository } from "../dist/agent-registration-launch.js";
import { PostgresRegistrationAccessRepository } from "../dist/agent-registration-access.js";
import { PostgresAgentEnvironmentRepository } from "../dist/agent-registration-environment.js";

const explainNodes = (client, sql, values, generic = false) => explainPlanNodes(client, sql, values, { generic });

integration("launch candidate observations stay bounded by partial indexes as history grows", async () => {
  const isolated = await isolatedPostgres("launch_obs_plan");
  const { client } = isolated;
  try {
    const spaceId = "space-main";
    const otherSpaceId = "space-other";
    const owner = "owner-1";
    const machines = ["machine-a", "machine-b"];
    const harnesses = ["claude", "codex", "antigravity", "opencode", "grok", "cursor"];
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
    const nowAt = new Date().toISOString();
    await seedTestSpacePlacement(client, spaceId, nowAt);
    await seedTestSpacePlacement(client, otherSpaceId, nowAt);

    await client.query(
      `INSERT INTO data.spaces (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
       VALUES ($1, $3, 'Main', 'sr-main', 1, '{}'::jsonb, now(), now()),
              ($2, $3, 'Other', 'sr-other', 1, '{}'::jsonb, now(), now())`,
      [spaceId, otherSpaceId, owner],
    );
    await client.query(
      `INSERT INTO data.space_members (space_id, user_id, role, version, email, display_name, created_at, updated_at)
       VALUES ($1, $3, 'owner', 1, 'owner@example.test', 'Owner', now(), now()),
              ($2, $3, 'owner', 1, 'owner@example.test', 'Owner', now(), now())`,
      [spaceId, otherSpaceId, owner],
    );
    await client.query(
      `INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
       VALUES ('ch-main', $1, 'main', 'main', 'open', 'sr-ch-main', 1, '{}'::jsonb, now(), now()),
              ('ch-other', $2, 'other', 'other', 'open', 'sr-ch-other', 1, '{}'::jsonb, now(), now())`,
      [spaceId, otherSpaceId],
    );
    await client.query(
      `INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at)
       VALUES ($1, 0, now()), ($2, 0, now())`,
      [spaceId, otherSpaceId],
    );

    for (const machineId of machines) {
      await client.query(
        `INSERT INTO data.machines (owner_user_id, machine_id, name, created_at)
         VALUES ($1, $2, $2, now())`,
        [owner, machineId],
      );
      await client.query(
        `INSERT INTO data.machine_daemons (daemon_id, owner_user_id, owner_email, machine_id, hostname, status, capabilities_json, metadata_json, connection_epoch, version, created_at, updated_at)
         VALUES ('d-'||$2, $1, 'owner@example.test', $2, 'host-'||$2, 'online',
           '["registration_launch_v2","registration_launch_v3","registration_managed_v1","registration_optional_model_v1","registration_native_model_v1","machine_routing_parameters_v1","run_repo_checkout_v1"]'::jsonb,
           '{}'::jsonb, 1, 1, now(), now())`,
        [owner, machineId],
      );
    }

    const db = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: "shard-0" });
    const access = new PostgresRegistrationAccessRepository(db, placement);
    const envRepo = new PostgresAgentEnvironmentRepository(db);
    let envSeq = 0;
    for (const machineId of machines) {
      let machineVersion = 0;
      for (const harness of harnesses) {
        envSeq++;
        const key = { spaceId, ownerUserId: owner, machineId, harness };
        await client.query(
          `INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
           VALUES ($1, $2, $3, 1, now(), now())`,
          [owner, machineId, harness],
        );
        await client.query(
          `INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
           VALUES ($4, $1, $2, $3, $3, '{"workspaceReferences":[],"secretReferences":[],"model":"m1","routing":{"schemaVersion":1,"enabled":true,"models":["m1"],"description":"d"}}'::jsonb, 1, now(), now()),
                  ($5, $1, $2, $3, $3, '{"workspaceReferences":[],"secretReferences":[],"model":"m1","routing":{"schemaVersion":1,"enabled":true,"models":["m1"],"description":"d"}}'::jsonb, 1, now(), now())`,
          [owner, machineId, harness, spaceId, otherSpaceId],
        );
        await access.change({
          key, actorUserId: owner, commandId: `grant-${envSeq}`, expectedRevision: 1, state: "active",
          limits: { workspaces: [], models: ["m1"], secrets: [], capabilities: [] },
        });
        await envRepo.change({
          key: { ownerUserId: owner, machineId, harness },
          actorUserId: owner, commandId: `env-${envSeq}`, expectedVersion: 0,
          expectedMachineVersion: machineVersion++,
          machineMaxConcurrent: 4,
          environment: {
            schemaVersion: 1, enabled: true, models: ["m1"], description: "", availability: "unattended",
            capabilities: [],
            launch: { runtime: `/usr/bin/${harness}`, runtimeArgs: [], backend: "acp" },
          },
        });
      }
    }

    // Seed 6,000 historical runs/instances/launches older than all active windows (10..40 days ago)
    // across both Spaces so historical scans would read thousands of rows and buffers.
    await client.query(`
      WITH hist AS (
        SELECT
          n,
          CASE WHEN n % 10 = 0 THEN $2 ELSE $1 END AS sp,
          CASE WHEN n % 10 = 0 THEN 'ch-other' ELSE 'ch-main' END AS ch,
          CASE WHEN n % 2 = 0 THEN 'machine-a' ELSE 'machine-b' END AS mach,
          (ARRAY['claude','codex','antigravity','opencode','grok','cursor'])[(n % 6) + 1] AS harn,
          now() - ((10 + (n % 30)) || ' days')::interval - ((n % 1000) || ' seconds')::interval AS ts
        FROM generate_series(1, 6000) AS n
      ),
      ins_runs AS (
        INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at, finished_at)
        SELECT ch||':'||n||'#1', $3, ch, 'exited', 1,
          jsonb_build_object('padding', repeat('x', 400)),
          ts, ts, ts + interval '5 minutes'
        FROM hist
      ),
      ins_bindings AS (
        INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
        SELECT ch||':'||n||'#1', sp, $3, mach, harn, $3, 'hist-alloc-'||n, repeat('b', 64), 1, 1, 1, 1, '{}'::jsonb, ts
        FROM hist
      ),
      ins_instances AS (
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at, presentation_json)
        SELECT ch||':'||n, ch||':'||n||'#1', ch, n, 'offline', 1, ts, ts,
          jsonb_build_object('models', jsonb_build_array(jsonb_build_object('id', 'old', 'model', 'old-model')), 'modelsObservedAt', to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        FROM hist
      )
      INSERT INTO data.agent_launches (launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id, instance_id, execution_key, control_id, machine_id, state, spawn_payload_json, attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at, connected_at, first_reply_at)
      SELECT 'hist-launch-'||n, sp, ch, 'hist-msg-'||n, 'message', $3, ch||':'||n||'#1', ch||':'||n, 'hist-ek-'||n, 'hist-ctrl-'||n, mach, 'connected',
        jsonb_build_object('registration', jsonb_build_object('key', jsonb_build_object('spaceId', sp, 'ownerUserId', $3, 'machineId', mach, 'harness', harn))),
        1, ts, false, false, 1, ts, ts, ts + interval '2 seconds', ts + interval '7 seconds'
      FROM hist
    `, [spaceId, otherSpaceId, owner]);

    // Seed focused recent observations on specific registrations.
    const nowIso = new Date(Date.now() - 60_000).toISOString();
    const replyTs = new Date(Date.now() - 30_000).toISOString();
    const signedOutOlderTs = new Date(Date.now() - 3600_000).toISOString();
    const signedOutNewerTs = new Date(Date.now() - 10_000).toISOString();
    const startupFailTs = new Date(Date.now() - 5 * 60_000).toISOString();

    await client.query(
      `INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at, finished_at)
       VALUES
         ('ch-main:90001#1', $1, 'ch-main', 'exited', 1, '{}'::jsonb, now() - interval '2 minutes', now() - interval '1 minute', now() - interval '1 minute'),
         ('ch-main:90002#1', $1, 'ch-main', 'exited', 1, jsonb_build_object('turnSignedOutAt', $2::text), now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'),
         ('ch-main:90003#1', $1, 'ch-main', 'failed', 1, '{"spawnResult":{"ok":false}}'::jsonb, now() - interval '6 minutes', $4::timestamptz, $4::timestamptz),
         ('ch-main:90004#1', $1, 'ch-main', 'failed', 1, '{"spawnResult":{"ok":false},"stopRequest":{"by":"user"}}'::jsonb, now() - interval '2 minutes', now() - interval '1 minute', now() - interval '1 minute'),
         ('ch-main:90005#1', $1, 'ch-main', 'failed', 1, '{"invocationProgress":{"operationFailure":{"code":"harness_signed_out"}}}'::jsonb, now() - interval '30 seconds', $3::timestamptz, $3::timestamptz),
         ('ch-main:90006#1', $1, 'ch-main', 'exited', 1, '{}'::jsonb, now() - interval '4 hours', now() - interval '4 hours', now() - interval '4 hours'),
         ('ch-main:90007#1', $1, 'ch-main', 'exited', 1, '{}'::jsonb, now() - interval '3 hours', now() - interval '3 hours', now() - interval '3 hours'),
         ('ch-main:90008#1', $1, 'ch-main', 'exited', 1, '{}'::jsonb, now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours')`,
      [owner, signedOutOlderTs, signedOutNewerTs, startupFailTs],
    );
    await client.query(
      `INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
       VALUES
         ('ch-main:90001#1', $1, $2, 'machine-a', 'claude', $2, 'alloc-c1', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '2 minutes'),
         ('ch-main:90002#1', $1, $2, 'machine-a', 'claude', $2, 'alloc-cso', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '2 hours'),
         ('ch-main:90003#1', $1, $2, 'machine-a', 'codex', $2, 'alloc-xf', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '6 minutes'),
         ('ch-main:90004#1', $1, $2, 'machine-a', 'codex', $2, 'alloc-xs', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '2 minutes'),
         ('ch-main:90005#1', $1, $2, 'machine-a', 'grok', $2, 'alloc-gso', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '30 seconds'),
         ('ch-main:90006#1', $1, $2, 'machine-b', 'cursor', $2, 'alloc-s1', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '4 hours'),
         ('ch-main:90007#1', $1, $2, 'machine-b', 'cursor', $2, 'alloc-s2', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '3 hours'),
         ('ch-main:90008#1', $1, $2, 'machine-b', 'cursor', $2, 'alloc-s3', repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, now() - interval '2 hours')`,
      [spaceId, owner],
    );
    await client.query(
      `INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at, presentation_json)
       VALUES
         ('ch-main:90001', 'ch-main:90001#1', 'ch-main', 90001, 'offline', 1, now() - interval '2 minutes', now() - interval '1 minute',
           jsonb_build_object(
             'model', 'm1',
             'models', jsonb_build_array(jsonb_build_object('id', 'm1', 'model', 'm1', 'displayName', 'Model One')),
             'modelsObservedAt', $1::text,
             'parameters', jsonb_build_array(jsonb_build_object('id', 'fast', 'label', 'Fast', 'kind', 'boolean')),
             'parametersObservedAt', $1::text
           ))`,
      [nowIso],
    );
    await client.query(
      `INSERT INTO data.agent_launches (launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id, instance_id, execution_key, control_id, machine_id, state, spawn_payload_json, attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at, connected_at, first_reply_at)
       VALUES
         ('l-claude-1', $1::text, 'ch-main', 'msg-c1', 'message', $2::text, 'ch-main:90001#1', 'ch-main:90001', 'ek-c1', 'ctrl-c1', 'machine-a', 'connected',
           jsonb_build_object('registration', jsonb_build_object('key', jsonb_build_object('spaceId', $1::text, 'ownerUserId', $2::text, 'machineId', 'machine-a', 'harness', 'claude'))),
           1, now() - interval '2 minutes', false, false, 1, now() - interval '2 minutes', now() - interval '1 minute', now() - interval '90 seconds', $3::timestamptz),
         ('l-cur-1', $1::text, 'ch-main', 'msg-s1', 'message', $2::text, 'ch-main:90006#1', 'ch-main:90006', 'ek-s1', 'ctrl-s1', 'machine-b', 'connected',
           jsonb_build_object('registration', jsonb_build_object('key', jsonb_build_object('spaceId', $1::text, 'ownerUserId', $2::text, 'machineId', 'machine-b', 'harness', 'cursor'))),
           1, now() - interval '4 hours', false, false, 1, now() - interval '4 hours', now() - interval '4 hours', now() - interval '4 hours', NULL),
         ('l-cur-2', $1::text, 'ch-main', 'msg-s2', 'message', $2::text, 'ch-main:90007#1', 'ch-main:90007', 'ek-s2', 'ctrl-s2', 'machine-b', 'connected',
           jsonb_build_object('registration', jsonb_build_object('key', jsonb_build_object('spaceId', $1::text, 'ownerUserId', $2::text, 'machineId', 'machine-b', 'harness', 'cursor'))),
           1, now() - interval '3 hours', false, false, 1, now() - interval '3 hours', now() - interval '3 hours', now() - interval '3 hours', NULL),
         ('l-cur-3', $1::text, 'ch-main', 'msg-s3', 'message', $2::text, 'ch-main:90008#1', 'ch-main:90008', 'ek-s3', 'ctrl-s3', 'machine-b', 'connected',
           jsonb_build_object('registration', jsonb_build_object('key', jsonb_build_object('spaceId', $1::text, 'ownerUserId', $2::text, 'machineId', 'machine-b', 'harness', 'cursor'))),
           1, now() - interval '2 hours', false, false, 1, now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours', NULL)`,
      [spaceId, owner, replyTs],
    );
    await client.query(
      `INSERT INTO data.agent_message_executions (
         binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
         binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
         source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
         created_at, observed_at, expires_at
       )
       SELECT 'hist-exec-'||n, $1, 'ch-main', 'ch-main:'||n||'#1', 'ch-main:'||n, 'e-'||n, 1,
         repeat('d', 64), repeat('e', 64), 'hist-msg-'||n, 1, repeat('f', 64), n, 1,
         'completed', 1000, 2000, 2000, now() - interval '15 days', now() - interval '15 days', now() + interval '7 days'
       FROM generate_series(1, 2000) AS n`,
      [spaceId],
    );
    await client.query(
      `INSERT INTO data.agent_message_executions (
         binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision,
         binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash,
         source_sequence, source_count, state, started_at_millis, updated_at_millis, finished_at_millis,
         created_at, observed_at, expires_at
       )
       VALUES
         ('exec-s1', $1, 'ch-main', 'ch-main:90006#1', 'ch-main:90006', 'e1', 1, repeat('d', 64), repeat('e', 64), 'msg-s1', 1, repeat('f', 64), 1, 1, 'completed', 1000, 2000, 2000, now(), now(), now() + interval '7 days'),
         ('exec-s2', $1, 'ch-main', 'ch-main:90007#1', 'ch-main:90007', 'e2', 1, repeat('d', 64), repeat('e', 64), 'msg-s2', 1, repeat('f', 64), 2, 1, 'completed', 1000, 2000, 2000, now(), now(), now() + interval '7 days'),
         ('exec-s3', $1, 'ch-main', 'ch-main:90008#1', 'ch-main:90008', 'e3', 1, repeat('d', 64), repeat('e', 64), 'msg-s3', 1, repeat('f', 64), 3, 1, 'completed', 1000, 2000, 2000, now(), now(), now() + interval '7 days')`,
      [spaceId],
    );

    await client.query(`
      ANALYZE data.runs;
      ANALYZE data.instances;
      ANALYZE data.run_agent_registrations;
      ANALYZE data.agent_launches;
      ANALYZE data.agent_message_executions;
    `);

    const captured = new Map();
    const spyDb = {
      cacheMode: "disabled",
      openSession: () => ({ ...spyDb, close: async () => {} }),
      async transaction(context, callback) {
        return db.transaction(context, (tx) => callback({
          async query(q) {
            if (q.name === "registration_launch_model_catalog_v11" || q.name === "registration_launch_startup_latency_v1" ||
                q.name === "registration_launch_first_reply_latency_v1") {
              captured.set(q.name, { text: q.text, values: q.values });
            }
            return tx.query(q);
          },
        }));
      },
    };

    const launches = new PostgresRegistrationLaunchRepository(spyDb, spyDb, placement);
    const { offered } = await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true });
    assert.equal(offered.length, machines.length * harnesses.length);

    const claudeA = offered.find((c) => c.key.machineId === "machine-a" && c.key.harness === "claude");
    assert.ok(claudeA);
    assert.deepEqual(claudeA.modelCatalog?.map((m) => m.model), ["m1"]);
    assert.equal(claudeA.signedOut, undefined, "newer reply clears older turnSignedOutAt");
    assert.equal(claudeA.startupLatencyMs, 2000);

    const codexA = offered.find((c) => c.key.machineId === "machine-a" && c.key.harness === "codex");
    assert.ok(codexA?.startupFailedAt, "recent non-stopped startup failure is reported");
    assert.equal(Date.parse(codexA.startupFailedAt), Date.parse(startupFailTs), "stopped failure is excluded");

    const grokA = offered.find((c) => c.key.machineId === "machine-a" && c.key.harness === "grok");
    assert.equal(grokA?.signedOut, true, "harness_signed_out newer than historical reply marks signedOut");

    const cursorB = offered.find((c) => c.key.machineId === "machine-b" && c.key.harness === "cursor");
    assert.ok(cursorB?.unansweredAt, "3 recent completed silent summons mark unansweredAt");

    assert.equal(captured.has("registration_launch_first_reply_latency_v1"), false);
    await client.query(`UPDATE data.agent_launches SET launch_kind='registration',command_durable_at=connected_at,
      first_reply_at=connected_at + CASE launch_id WHEN 'l-cur-1' THEN interval '1 second'
        WHEN 'l-cur-2' THEN interval '20 seconds' ELSE interval '2 seconds' END,
      spawn_payload_json=spawn_payload_json || '{"context":{"preferredModel":"speed","requestedEffort":"low"}}'::jsonb
      WHERE launch_id IN ('l-cur-1','l-cur-2','l-cur-3')`);
    const fast = () => launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true, preferFastReply: true });
    const sample = async () => (await fast()).offered
      .find(c => c.key.machineId === "machine-b" && c.key.harness === "cursor")?.firstReplyLatencies;
    assert.deepEqual(await sample(), [{ model: "speed", effort: "low", ms: 2000 }]);
    await client.query(`UPDATE data.agent_launches SET spawn_payload_json =
      jsonb_set(spawn_payload_json,'{context,requestedEffort}','"high"') WHERE launch_id='l-cur-3'`);
    assert.equal(await sample(), undefined, "sparse samples of different efforts stay separate");
    const firstReplyQ = captured.get("registration_launch_first_reply_latency_v1");
    assert.ok(firstReplyQ);
    const catalogQ = captured.get("registration_launch_model_catalog_v11");
    const latencyQ = captured.get("registration_launch_startup_latency_v1");
    assert.ok(catalogQ, "captured registration_launch_model_catalog_v11");
    assert.ok(latencyQ, "captured registration_launch_startup_latency_v1");

    for (const generic of [false, true]) {
      const catPlan = await explainNodes(client, catalogQ.text, catalogQ.values, generic);
      const seqScans = catPlan.nodes
        .filter((n) => n["Node Type"] === "Seq Scan")
        .map((n) => n["Relation Name"]);
      assert.deepEqual(seqScans, [], `catalog_v9 generic=${generic} must not Seq Scan any table`);

      const usedIndexes = new Set(catPlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      const scopeRangeScans = catPlan.nodes.filter(
        (n) => n["Index Name"] === "run_agent_registrations_scope_idx"
          && (!String(n["Index Cond"] ?? "").includes("run_id =") || (n["Actual Rows"] ?? 0) > 1),
      );
      assert.deepEqual(scopeRangeScans, [],
        `catalog_v9 generic=${generic} must not range-scan historical run_agent_registrations_scope_idx`);
      for (const expectedIndex of [
        "instances_updated_at_idx",
        "runs_startup_failure_finished_at_idx",
        "runs_signed_out_signal_idx",
        "agent_launches_registration_replied_idx",
        "agent_launches_registration_connected_idx",
      ]) {
        assert.equal(usedIndexes.has(expectedIndex), true,
          `catalog_v9 generic=${generic} must use ${expectedIndex}; got ${[...usedIndexes].join(", ")}`);
      }
      const totalBlocks = (catPlan.root["Shared Hit Blocks"] ?? 0) + (catPlan.root["Shared Read Blocks"] ?? 0);
      assert.ok(totalBlocks < 1500,
        `catalog_v9 generic=${generic} buffers must stay bounded independent of 6,000-row history; got ${totalBlocks}`);

      const replyPlan = await explainNodes(client, firstReplyQ.text, firstReplyQ.values, generic);
      assert.ok(replyPlan.nodes.some(node => node["Index Name"] === "agent_launches_machine_startup_latency_idx"));
      assert.ok(!replyPlan.nodes.some(node => node["Node Type"] === "Seq Scan"));
      const latPlan = await explainNodes(client, latencyQ.text, latencyQ.values, generic);
      const latSeqScans = latPlan.nodes
        .filter((n) => n["Node Type"] === "Seq Scan")
        .map((n) => n["Relation Name"]);
      assert.deepEqual(latSeqScans, [], `startup_latency_v1 generic=${generic} must not Seq Scan agent_launches`);
      const latIndexes = new Set(latPlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      assert.equal(latIndexes.has("agent_launches_machine_startup_latency_idx"), true,
        `startup_latency_v1 generic=${generic} must use agent_launches_machine_startup_latency_idx`);
    }
  } finally {
    await isolated.close();
  }
});
